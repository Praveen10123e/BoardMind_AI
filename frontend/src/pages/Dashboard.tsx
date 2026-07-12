import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess } from 'chess.js';
import axios from 'axios';
import {
  Camera, Upload, History, Bookmark, Settings,
  Copy, Play, Check, AlertTriangle,
  RotateCcw, Download, Share2,
  Trash2, Edit2, PlayCircle, PauseCircle,
  Cpu, BookOpen, Layers, Maximize2, RotateCw, Undo2, Redo2, User, FileText,
  SkipBack, SkipForward, Brain, Zap, TrendingUp, Shield, Target,
  BarChart2, MessageSquare, LogOut
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BoardOverlay from '../components/BoardOverlay';
import EvaluationGraph from '../components/EvaluationGraph';
import FrameQualityBadge from '../components/FrameQualityBadge';
import LiveCameraAnalyzer from '../components/LiveCameraAnalyzer';
import type { AnalysisResult, ScanHistoryItem, SavedPosition, FrameQuality, ActiveMenu } from '../types/chess.types';
import { useNavigate } from 'react-router-dom';

const API_BASE_URL = 'http://localhost:8000/api';

// ── Opening lookup (frontend fallback) ────────────────────────────────────────
const getOpeningName = (moves: string[]) => {
  const s = moves.slice(0, 5).join(' ');
  if (s.startsWith('e4 c5')) return 'Sicilian Defense';
  if (s.startsWith('e4 e5 Nf3 Nc6 Bb5')) return 'Ruy López';
  if (s.startsWith('e4 e5 Nf3 Nc6 Bc4')) return 'Italian Game';
  if (s.startsWith('e4 e6')) return 'French Defense';
  if (s.startsWith('e4 c6')) return 'Caro-Kann Defense';
  if (s.startsWith('d4 d5 c4')) return "Queen's Gambit";
  if (s.startsWith('d4 Nf6 c4 g6')) return "King's Indian Defense";
  if (s.startsWith('d4 d5')) return "Queen's Pawn Game";
  if (s.startsWith('e4 e5')) return "King's Pawn Game";
  if (s.startsWith('Nf3')) return 'Réti Opening';
  return 'Custom Position';
};

const detectThreats = (chess: Chess) => {
  const threats: { type: string; description: string; severity: 'high' | 'medium' | 'low' }[] = [];
  const squares = Array.from({ length: 64 }, (_, i) => {
    const files = 'abcdefgh';
    return `${files[i % 8]}${Math.floor(i / 8) + 1}`;
  });
  if (chess.isCheck()) threats.push({ type: 'King in Check', description: 'The active king is under attack.', severity: 'high' });
  if (chess.isCheckmate()) threats.push({ type: 'Checkmate', description: 'The game has ended in checkmate.', severity: 'high' });
  if (chess.isDraw()) threats.push({ type: 'Draw', description: 'The game is drawn.', severity: 'medium' });
  const hanging: string[] = [];
  for (const sq of squares) {
    const piece = chess.get(sq as any);
    if (!piece) continue;
    const turn = chess.turn();
    const isAttacked = chess.isAttacked(sq as any, turn === 'w' ? 'b' : 'w');
    if (isAttacked && !chess.isAttacked(sq as any, turn) && piece.type !== 'k')
      hanging.push(`${piece.type.toUpperCase()}(${sq})`);
  }
  if (hanging.length) threats.push({ type: 'Hanging Pieces', description: `Undefended: ${hanging.join(', ')}`, severity: 'medium' });
  if (!threats.length) threats.push({ type: 'Stable Position', description: 'No immediate tactical issues.', severity: 'low' });
  return threats;
};

// ── Default analysis state ────────────────────────────────────────────────────
const DEFAULT_ANALYSIS: AnalysisResult = {
  fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1',
  analysis: {
    valid: true,
    best_move: 'e7e5',
    best_move_san: 'e5',
    evaluation: 0.18,
    win_probability_white: 0.51,
    win_probability_black: 0.49,
    mate_in: null,
    explanation: "e5 is the classical response to 1.e4, immediately contesting the center, opening lines for the bishop and queen, and preparing rapid development.",
    coach_mode: 'rule_based',
    premium_coach_available: false,
    top_moves: [
      { move: 'e7e5', move_san: 'e5', score: 0.18 },
      { move: 'c7c5', move_san: 'c5', score: 0.25 },
      { move: 'e7e6', move_san: 'e6', score: 0.28 },
      { move: 'c7c6', move_san: 'c6', score: 0.30 },
      { move: 'd7d5', move_san: 'd5', score: 0.22 },
    ],
    principal_variation: ['e5', 'Nf3', 'Nc6', 'Bb5', 'a6'],
    depth: 22,
    nodes: 1400000,
    time_ms: 450,
    engine_version: 'Stockfish 18',
    material_state: 'Equal',
    king_condition: 'Safe',
    active_threats: 'None',
    heatmap: [],
    opening: { name: "King's Pawn Opening", eco: 'C20', description: '', moves_matched: 1, move_sequence: 'e4' }
  }
};

export default function Dashboard({ defaultTab = 'camera' }: { defaultTab?: 'upload' | 'camera' }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // ── Navigation ──────────────────────────────────────────────────────────────
  const [activeMenu, setActiveMenu] = useState<ActiveMenu>('Scan');
  const [activeTab, setActiveTab] = useState<'upload' | 'camera'>(defaultTab);

  useEffect(() => { setActiveTab(defaultTab); }, [defaultTab]);

  // ── Camera ──────────────────────────────────────────────────────────────────
  const videoRef = useRef<HTMLVideoElement>(null);
  const boardContainerRef = useRef<HTMLDivElement>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraPermission, setCameraPermission] = useState<boolean | null>(null);
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [rawImageFile, setRawImageFile] = useState<File | null>(null);
  const [cameraResolution, setCameraResolution] = useState('1280x720');
  const [isAutoScan, setIsAutoScan] = useState(false);
  const autoScanRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Chess state ─────────────────────────────────────────────────────────────
  const [game, setGame] = useState(() => new Chess());
  const [boardOrientation, setBoardOrientation] = useState<'white' | 'black'>('white');
  const [showCoordinates, setShowCoordinates] = useState(true);
  const [isEditMode, setIsEditMode] = useState(false);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const [stepperIndex, setStepperIndex] = useState(-1);
  const [isPlayingLine, setIsPlayingLine] = useState(false);
  const playRef = useRef<any>(null);
  const [boardSize, setBoardSize] = useState(400);
  const [evalHistory, setEvalHistory] = useState<number[]>([0.18]);
  const [moveHistory, setMoveHistory] = useState<string[]>(['e4']);
  // FEN history for the prev/next step stepper (survives FEN-load resets)
  const [fenHistory, setFenHistory] = useState<string[]>([new Chess().fen()]);
  const [fenCursor, setFenCursor] = useState(0); // index into fenHistory
  // Win probability local state (animates smoothly)
  const [winProbWhite, setWinProbWhite] = useState(0.51);

  // ── Analysis state ──────────────────────────────────────────────────────────
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult>(DEFAULT_ANALYSIS);
  const [showBestMove, setShowBestMove] = useState(true);
  const [copiedFen, setCopiedFen] = useState(false);

  // ── UI state ────────────────────────────────────────────────────────────────
  const [bottomTab, setBottomTab] = useState<'position' | 'fen' | 'pgn' | 'threats' | 'opening' | 'history' | 'eval-graph' | 'debug'>('position');
  const [scanHistory, setScanHistory] = useState<ScanHistoryItem[]>([]);
  const [savedPositions, setSavedPositions] = useState<SavedPosition[]>(() => {
    try { return JSON.parse(localStorage.getItem('bm_saved') || '[]'); } catch { return []; }
  });
  const [pieceCount, setPieceCount] = useState({ white: { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 }, black: { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 } });

  // ── Settings ────────────────────────────────────────────────────────────────
  const [engineDepth, setEngineDepth] = useState('Balanced (Depth 22)');
  const [inferenceDevice, setInferenceDevice] = useState('GPU (CUDA)');
  const [appLanguage, setAppLanguage] = useState('English');

  // ── Board size tracking ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!boardContainerRef.current) return;
    const ro = new ResizeObserver(entries => {
      const w = entries[0]?.contentRect.width;
      if (w) setBoardSize(Math.floor(w));
    });
    ro.observe(boardContainerRef.current);
    return () => ro.disconnect();
  }, []);

  // ── FEN → game sync ─────────────────────────────────────────────────────────
  // Only triggered by explicit image scans (not every analysis update or camera frame)
  const syncBoardToFenRef = useRef<string | null>(null);
  const lastCameraFenRef = useRef<string | null>(null); // Tracks the last physical camera state

  useEffect(() => {
    const fen = syncBoardToFenRef.current;
    if (!fen) return;
    try {
      setGame(new Chess(fen));
      setUndoStack([]); setRedoStack([]); setStepperIndex(-1);
    } catch { /* invalid fen */ }
    syncBoardToFenRef.current = null;
  }, [analysisResult?.fen]);

  // ── Piece count sync ─────────────────────────────────────────────────────────
  useEffect(() => {
    const counts = { white: { p:0,n:0,b:0,r:0,q:0,k:0 }, black: { p:0,n:0,b:0,r:0,q:0,k:0 } };
    for (const ch of game.fen().split(' ')[0]) {
      if (ch === '/') continue;
      if (/\d/.test(ch)) continue;
      const lower = ch.toLowerCase() as keyof typeof counts.white;
      if (lower in counts.white) {
        const side = ch === ch.toUpperCase() ? 'white' : 'black';
        counts[side][lower]++;
      }
    }
    setPieceCount(counts);
  }, [game]);

  // ── Camera lifecycle ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (activeTab === 'camera' && activeMenu === 'Scan') startCamera();
    else stopCamera();
    return () => stopCamera();
  }, [activeTab, activeMenu, cameraResolution]);

  const startCamera = async () => {
    stopCamera();
    const [w, h] = cameraResolution.split('x').map(Number);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: w, height: h } });
      setCameraStream(stream);
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCameraPermission(true);
    } catch { setCameraPermission(false); }
  };

  const stopCamera = () => {
    cameraStream?.getTracks().forEach(t => t.stop());
    setCameraStream(null);
    clearInterval(autoScanRef.current);
    setIsAutoScan(false);
  };

  useEffect(() => {
    if (isAutoScan && cameraStream) {
      autoScanRef.current = setInterval(() => captureAndAnalyze(), 5000);
    } else clearInterval(autoScanRef.current);
    return () => clearInterval(autoScanRef.current);
  }, [isAutoScan, cameraStream]);

  // ── Data fetching ─────────────────────────────────────────────────────────────
  const fetchHistory = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE_URL}/vision/history`);
      setScanHistory(res.data.map((item: any) => {
        const d = item.created_at ? new Date(item.created_at) : new Date();
        return {
          ...item,
          date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
          time: d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
          eval: item.evaluation != null ? (item.evaluation >= 0 ? `+${item.evaluation.toFixed(2)}` : item.evaluation.toFixed(2)) : '0.00',
        };
      }));
    } catch { /* silently ignore */ }
  }, []);

  useEffect(() => { fetchHistory(); }, [fetchHistory]);

  // ── Analysis API ─────────────────────────────────────────────────────────────
  const runAnalysis = async (fileObj: File, mode: string) => {
    setIsAnalyzing(true);
    const fd = new FormData();
    fd.append('file', fileObj);
    fd.append('mode', mode);
    try {
      const res = await axios.post(`${API_BASE_URL}/vision/analyze`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      // Flag that the board should sync to the new FEN (explicit image scan)
      if (res.data.fen) syncBoardToFenRef.current = res.data.fen;
      setAnalysisResult(res.data);
      const ev = res.data.analysis?.evaluation;
      if (typeof ev === 'number') {
        setEvalHistory(prev => [...prev.slice(-29), ev]);
        const san = res.data.analysis?.best_move_san;
        if (san) setMoveHistory(prev => [...prev.slice(-29), san]);
      }
      if (res.data.analysis?.best_move) setShowBestMove(true);
      await fetchHistory();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Analysis failed. Check image quality.');
    } finally { setIsAnalyzing(false); }
  };

  const runFenAnalysis = async (fen: string) => {
    setIsAnalyzing(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/vision/analyze_fen`, { fen, mode: 'edit' });
      // Do NOT set syncBoardToFenRef here — board position is already correct
      // (user dragged a piece or we are analyzing the current board FEN)
      setAnalysisResult(res.data);
      const ev = res.data.analysis?.evaluation;
      if (typeof ev === 'number') setEvalHistory(prev => [...prev.slice(-29), ev]);
      if (res.data.analysis?.best_move) setShowBestMove(true);
      await fetchHistory();
    } catch { /* silently */ } finally { setIsAnalyzing(false); }
  };

  const captureFrameToFile = (): Promise<File | null> => new Promise(resolve => {
    if (!videoRef.current) return resolve(null);
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0);
    canvas.toBlob(blob => {
      resolve(blob ? new File([blob], `frame_${Date.now()}.png`, { type: 'image/png' }) : null);
    }, 'image/png');
  });

  const captureAndAnalyze = async () => {
    const file = await captureFrameToFile();
    if (file) await runAnalysis(file, 'camera');
  };

  // ── Board interactions ────────────────────────────────────────────────────────
  const onPieceDrop = (from: string, to: string) => {
    if (isEditMode) return false;
    try {
      const copy = new Chess(game.fen());
      const move = copy.move({ from, to, promotion: 'q' });
      if (!move) return false;
      setUndoStack(p => [...p, game.fen()]);
      setRedoStack([]);
      setShowBestMove(false);
      setGame(copy);
      // Push new FEN into history, truncating any "future" if we were browsing back
      setFenHistory(prev => {
        const trimmed = prev.slice(0, fenCursor + 1);
        return [...trimmed, copy.fen()];
      });
      setFenCursor(prev => prev + 1);
      runFenAnalysis(copy.fen());
      return true;
    } catch { return false; }
  };

  const handleUndo = () => {
    if (!undoStack.length) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack(p => [game.fen(), ...p]);
    setUndoStack(p => p.slice(0, -1));
    const g = new Chess(prev); setGame(g); runFenAnalysis(prev);
  };

  const handleRedo = () => {
    if (!redoStack.length) return;
    const next = redoStack[0];
    setUndoStack(p => [...p, game.fen()]);
    setRedoStack(p => p.slice(1));
    const g = new Chess(next); setGame(g); runFenAnalysis(next);
  };

  const handleReset = () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    setUndoStack(p => [...p, game.fen()]);
    setRedoStack([]);
    setGame(new Chess(fen));
    runFenAnalysis(fen);
  };

  const handlePlayBestMove = () => {
    const bm = analysisResult.analysis?.best_move;
    if (!bm || bm === 'None') return;
    try {
      const copy = new Chess(game.fen());
      copy.move({ from: bm.slice(0,2), to: bm.slice(2,4), promotion: 'q' });
      setUndoStack(p => [...p, game.fen()]);
      setRedoStack([]);
      setShowBestMove(false);
      setGame(copy);
      runFenAnalysis(copy.fen());
    } catch { /* invalid move */ }
  };

  const historyMoves = game.history({ verbose: true });

  const handlePrevStep = () => {
    if (fenCursor <= 0) return;
    const newCursor = fenCursor - 1;
    setFenCursor(newCursor);
    setStepperIndex(newCursor);
    const g = new Chess(fenHistory[newCursor]);
    setGame(g);
    // Don't trigger full API analysis on step-back, just update arrow
    setShowBestMove(false);
  };

  const handleNextStep = () => {
    if (fenCursor >= fenHistory.length - 1) return;
    const newCursor = fenCursor + 1;
    setFenCursor(newCursor);
    setStepperIndex(newCursor);
    const g = new Chess(fenHistory[newCursor]);
    setGame(g);
    setShowBestMove(false);
  };

  const customSquareStyles = useMemo(() => {
    const s: Record<string, any> = {};
    if (selectedSquare) s[selectedSquare] = { backgroundColor: 'rgba(239,68,68,0.3)', border: '2px solid rgb(239,68,68)' };
    return s;
  }, [selectedSquare]);

  const activeThreatList = useMemo(() => detectThreats(game), [game]);

  // ── Save / load ────────────────────────────────────────────────────────────────
  const savePosition = () => {
    const fen = game.fen();
    if (savedPositions.some(p => p.fen === fen)) { alert('Already saved.'); return; }
    const name = prompt('Name this position:', `Position #${savedPositions.length + 1}`);
    if (!name) return;
    const pos: SavedPosition = { id: Date.now(), name, fen, evaluation: analysisResult.analysis?.evaluation ?? 0, best_move: analysisResult.analysis?.best_move ?? 'N/A', date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) };
    const updated = [pos, ...savedPositions];
    setSavedPositions(updated);
    localStorage.setItem('bm_saved', JSON.stringify(updated));
  };

  const deletePosition = (id: number) => {
    const updated = savedPositions.filter(p => p.id !== id);
    setSavedPositions(updated);
    localStorage.setItem('bm_saved', JSON.stringify(updated));
  };

  const copyFen = () => {
    navigator.clipboard.writeText(game.fen());
    setCopiedFen(true);
    setTimeout(() => setCopiedFen(false), 2000);
  };

  const handleImportFen = (fen: string) => {
    try {
      const g = new Chess(fen);
      setUndoStack(p => [...p, game.fen()]);
      setRedoStack([]);
      setGame(g);
      runFenAnalysis(fen);
    } catch { alert('Invalid FEN string.'); }
  };

  const handleImportPgn = (pgn: string) => {
    try {
      const g = new Chess();
      g.loadPgn(pgn);
      setUndoStack(p => [...p, game.fen()]);
      setRedoStack([]);
      setGame(g);
      runFenAnalysis(g.fen());
    } catch { alert('Invalid PGN.'); }
  };

  const loadFromHistory = (item: ScanHistoryItem) => {
    setAnalysisResult({
      fen: item.fen,
      analysis: { valid: true, best_move: item.best_move, evaluation: parseFloat(item.eval ?? '0'), win_probability_white: 0.5, win_probability_black: 0.5, mate_in: null, explanation: 'Restored from scan history.', coach_mode: 'rule_based', premium_coach_available: false, top_moves: [], principal_variation: [], depth: 0, nodes: 0, time_ms: 0, engine_version: 'N/A', material_state: 'Unknown', king_condition: 'Unknown', active_threats: 'Unknown', heatmap: [] }
    });
    setEvaluation(parseFloat(item.eval ?? '0'));
    setActiveMenu('Scan');
  };

  const [evaluation, setEvaluation] = useState(0.18);
  useEffect(() => {
    const ev = analysisResult.analysis?.evaluation;
    if (typeof ev === 'number') {
      setEvaluation(ev);
      // Use API win probability if available and not default 0.5, otherwise derive from eval
      const apiProb = analysisResult.analysis?.win_probability_white;
      if (typeof apiProb === 'number' && apiProb !== 0.5) {
        setWinProbWhite(apiProb);
      } else {
        // Sigmoid: converts centipawn eval to win probability (standard formula)
        const prob = 1 / (1 + Math.exp(-ev * 0.4));
        setWinProbWhite(Math.min(0.97, Math.max(0.03, prob)));
      }
    }
  }, [analysisResult.analysis?.evaluation, analysisResult.analysis?.win_probability_white]);

  // ── Render helpers ────────────────────────────────────────────────────────────
  const PIECE_SYMBOLS = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };
  const PIECE_SYMBOLS_W = { p: '♙', n: '♘', b: '♗', r: '♖', q: '♕', k: '♔' };

  const renderPieceStats = (side: 'white' | 'black') => {
    const list = pieceCount[side];
    const syms = side === 'white' ? PIECE_SYMBOLS_W : PIECE_SYMBOLS;
    return (
      <div className="flex gap-2 flex-wrap items-center bg-zinc-950/50 p-2 border border-zinc-900 rounded-xl">
        {Object.entries(list).map(([key, val]) => (
          <div key={key} className="flex items-center gap-1">
            <span className="text-base leading-none">{syms[key as keyof typeof syms]}</span>
            <span className="text-[10px] font-black text-white">{val}</span>
          </div>
        ))}
      </div>
    );
  };

  // ── Live camera callback ──────────────────────────────────────────────────────
  const handleLiveAnalysis = useCallback((fen: string, bestMove: string) => {
    if (bestMove && bestMove.length >= 4) setShowBestMove(true);
    
    // Only snap the digital board to the camera if the CAMERA's physical board has actually changed.
    // This allows the user to manually play moves on the digital board without the camera instantly reverting them.
    const newPieces = fen.split(' ')[0];
    if (lastCameraFenRef.current !== newPieces) {
      lastCameraFenRef.current = newPieces;
      setGame(prevGame => {
        const currentPieces = prevGame.fen().split(' ')[0];
        if (currentPieces !== newPieces) {
          try {
            return new Chess(fen);
          } catch {
            return prevGame;
          }
        }
        return prevGame;
      });
    }

    // Trigger Stockfish re-analysis for the sidebar panels
    runFenAnalysis(fen);
  }, []);

  // ── SCAN DASHBOARD ────────────────────────────────────────────────────────────
  const renderScan = () => (
    <main className="p-4 xl:p-6 flex flex-col gap-4 max-w-[1900px] mx-auto w-full">

      {/* ── SOURCE SWITCHER ─────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex p-1 rounded-xl bg-zinc-950/80 border border-zinc-900 w-fit">
          {[{ id: 'camera', label: 'Live Camera', icon: Camera }, { id: 'upload', label: 'Upload Image', icon: Upload }].map(t => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button key={t.id} id={`tab-${t.id}`} onClick={() => setActiveTab(t.id as any)}
                className={`flex items-center gap-2 px-5 py-2 rounded-lg text-xs font-bold tracking-wide transition-all ${
                  active ? 'bg-zinc-900 text-white border border-zinc-800 shadow' : 'text-zinc-500 hover:text-white hover:bg-zinc-900/40'
                }`}>
                <Icon size={13} />{t.label}
              </button>
            );
          })}
        </div>
        {analysisResult.detector_warning && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/8 border border-amber-500/15 text-amber-400 text-[10px] font-bold">
            ⚠ {analysisResult.detector_warning}
          </div>
        )}
      </div>

      {/* ── MAIN CONTENT GRID ────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 xl:gap-6">

      {/* ── LEFT / TOP PANEL ────────────────────────────────────────────────── */}
      <div className={`flex flex-col gap-4 ${
        activeTab === 'camera' ? 'xl:col-span-7' : 'xl:col-span-3'
      }`}>

        {activeTab === 'camera' ? (
          /* ── LIVE CAMERA ANALYZER ──────────────────────────────────────────── */
          <div className="glass-card p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                <h3 className="text-xs font-bold text-zinc-200 uppercase tracking-wider">Live Board Analysis</h3>
              </div>
              <span className="text-[9px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/15 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">
                Camera · AI Detection
              </span>
            </div>
            <LiveCameraAnalyzer onAnalysis={handleLiveAnalysis} />
          </div>
        ) : (
          /* ── UPLOAD PANEL ──────────────────────────────────────────────────── */
          <div className="glass-card p-5 flex flex-col gap-4">
            <div className="flex justify-between items-center">
              <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Upload Image</h3>
              <span className="text-[9px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/15 px-2 py-0.5 rounded-full font-bold">SOURCE</span>
            </div>

            {/* Upload viewport */}
            <div className="aspect-[4/3] rounded-2xl bg-zinc-950/90 border border-zinc-900 overflow-hidden relative flex items-center justify-center">
              {uploadedImage ? (
                <div className="w-full h-full relative group">
                  <img src={uploadedImage} alt="Board" className="w-full h-full object-contain p-2" />
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition flex items-center justify-center backdrop-blur-sm">
                    <button onClick={() => fileInputRef.current?.click()} className="bg-white text-zinc-900 text-xs font-bold px-4 py-2 rounded-xl hover:bg-zinc-100 transition">Change Image</button>
                  </div>
                </div>
              ) : (
                <div onClick={() => fileInputRef.current?.click()} className="flex flex-col items-center gap-3 cursor-pointer p-8 hover:bg-zinc-900/20 w-full h-full transition group items-center justify-center">
                  <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
                    <Upload size={28} className="text-indigo-400" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-bold text-zinc-300">Drop image here</p>
                    <p className="text-xs text-zinc-500 mt-1">or click to browse · JPG, PNG, WEBP</p>
                  </div>
                </div>
              )}
              {isAnalyzing && (
                <div className="absolute inset-0 bg-zinc-950/85 backdrop-blur-md flex flex-col items-center justify-center gap-3">
                  <div className="w-8 h-8 rounded-full border-2 border-t-indigo-500 border-zinc-800 animate-spin" />
                  <span className="text-[11px] font-bold text-zinc-400">Analyzing Position…</span>
                </div>
              )}
            </div>

            <input ref={fileInputRef} type="file"
              onChange={e => { const f = e.target.files?.[0]; if (f) { setRawImageFile(f); setUploadedImage(URL.createObjectURL(f)); setActiveTab('upload'); } }}
              accept="image/*" className="hidden" />

            <button id="analyze-btn"
              onClick={() => rawImageFile && runAnalysis(rawImageFile, 'upload')}
              disabled={isAnalyzing || !rawImageFile}
              className="w-full btn-primary py-3 rounded-xl text-xs uppercase tracking-wider disabled:opacity-40 active:scale-[0.99] flex items-center justify-center gap-2">
              <Zap size={13} />Analyze Image
            </button>

            {/* Recent scans */}
            {scanHistory.length > 0 && (
              <div>
                <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider block mb-2">Recent Scans</span>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {scanHistory.slice(0, 5).map(item => (
                    <div key={item.id} onClick={() => loadFromHistory(item)}
                      className="min-w-[72px] bg-zinc-950/70 border border-zinc-900 rounded-xl p-1.5 text-center cursor-pointer hover:border-zinc-700 transition active:scale-[0.97]">
                      <div className="w-full aspect-square rounded-lg bg-zinc-900 mb-1 flex items-center justify-center text-xl">♟</div>
                      <p className="text-[9px] text-zinc-400 font-bold truncate">{item.best_move || 'N/A'}</p>
                      <p className="text-[8px] text-zinc-600 truncate">{item.date}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── CENTER PANEL ─────────────────────────────────────────────────── */}
      <div className={`flex flex-col gap-4 ${
        activeTab === 'camera' ? 'xl:col-span-5' : 'xl:col-span-6'
      }`}>
        <div className="glass-card p-5 flex flex-col gap-4 relative overflow-hidden">
          {/* Header */}
          <div className="flex justify-between items-center border-b border-zinc-900 pb-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-zinc-200">Interactive Analyzer</h3>
              {isEditMode && <span className="bg-red-500/10 text-red-400 border border-red-500/20 text-[9px] font-bold px-2 py-0.5 rounded-full uppercase">Edit Mode</span>}
              {isAnalyzing && <span className="bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 text-[9px] font-bold px-2 py-0.5 rounded-full uppercase animate-pulse">Analyzing…</span>}
            </div>
            <div className="flex gap-2">
              <button onClick={() => setIsEditMode(!isEditMode)}
                className={`px-3 py-1 rounded-lg text-[10px] font-extrabold uppercase tracking-wide border transition ${isEditMode ? 'bg-red-600 border-red-500 text-white' : 'bg-zinc-950 border-zinc-900 text-zinc-400 hover:text-white'}`}>
                <Edit2 size={10} className="inline mr-1" />Edit
              </button>
              <button onClick={savePosition} className="p-1.5 rounded-lg bg-zinc-950 border border-zinc-900 text-zinc-400 hover:text-amber-400 transition" title="Save position">
                <Bookmark size={13} />
              </button>
            </div>
          </div>

          {/* Board + Eval bar */}
          <div className="flex gap-3 items-stretch justify-center w-full">
            {/* Eval bar */}
            <div className="w-4 bg-zinc-950 border border-zinc-900 rounded-lg overflow-hidden relative flex flex-col shrink-0">
              <div className="bg-zinc-700 eval-bar-black" style={{ height: `${Math.min(Math.max(50 - (evaluation * 8), 2), 98)}%` }} />
              <div className="bg-white eval-bar-white flex-1" />
              <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-indigo-400/40 z-10" />
              <span className="absolute inset-x-0 bottom-0.5 text-[7px] font-black text-center text-zinc-900 leading-none select-none">
                {evaluation >= 0 ? `+${evaluation.toFixed(1)}` : evaluation.toFixed(1)}
              </span>
            </div>

            {/* Board */}
            <div className="flex-1 max-w-[500px] relative" ref={boardContainerRef}>
              <div className="aspect-square rounded-xl overflow-hidden shadow-2xl ring-1 ring-zinc-800/50 relative">
                <Chessboard
                  options={{
                    position: game.fen(),
                    onPieceDrop: ({ sourceSquare, targetSquare }) =>
                      sourceSquare && targetSquare ? onPieceDrop(sourceSquare, targetSquare) : false,
                    boardOrientation,
                    showNotation: showCoordinates,
                    darkSquareStyle: { backgroundColor: '#312e81' },
                    lightSquareStyle: { backgroundColor: '#c7d2fe' },
                    squareStyles: customSquareStyles,
                    onSquareClick: ({ square }) => { if (square && isEditMode) setSelectedSquare(sq => sq === square ? null : square); },
                    allowDragging: !isEditMode,
                  }}
                />
                {/* Best move arrow & Validation */}
                {showBestMove && (() => {
                  // Step 1: If backend explicitly rejected the FEN, show error overlay
                  if (analysisResult.fen_valid === false) {
                    return (
                      <div className="absolute inset-0 bg-red-950/40 pointer-events-none flex items-center justify-center z-20">
                        <span className="text-red-400 font-bold px-4 py-2 text-center text-xs border border-red-900 bg-zinc-950/90 rounded-lg shadow-2xl">
                          Analysis unavailable.<br/>Invalid board reconstruction.<br/>
                          <span className="text-red-500/80 text-[10px]">{analysisResult.fen_error}</span>
                        </span>
                      </div>
                    );
                  }

                  // Step 2: No best move available
                  const bm = analysisResult.analysis?.best_move;
                  if (!bm || bm === 'None' || bm.length < 4) return null;

                  // Step 3: Validate the move against the analysis FEN (what Stockfish saw),
                  // NOT game.fen() — these can be out of sync by one render cycle causing
                  // arrows to intermittently disappear.
                  const from = bm.slice(0, 2);
                  const to = bm.slice(2, 4);
                  let isLegal = false;
                  try {
                    // Primary: check against the FEN Stockfish actually analyzed
                    const analysisFen = analysisResult.fen;
                    if (analysisFen) {
                      const analysisChess = new Chess(analysisFen);
                      isLegal = (analysisChess.moves({ verbose: true }) as any[]).some(
                        (m: any) => m.from === from && m.to === to
                      );
                    }
                    // Fallback: check against current game state
                    if (!isLegal) {
                      isLegal = (game.moves({ verbose: true }) as any[]).some(
                        (m: any) => m.from === from && m.to === to
                      );
                    }
                  } catch {}

                  if (!isLegal) return null; // Truly invalid move — hide arrow silently

                  // Step 4: Draw the arrow
                  return (
                    <BoardOverlay
                      bestMove={bm}
                      flipped={boardOrientation === 'black'}
                      boardSize={boardSize}
                      animate
                    />
                  );
                })()}

                {/* Edit mode piece picker */}
                {isEditMode && selectedSquare && (
                  <div className="absolute inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-50">
                    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-col gap-3 shadow-2xl max-w-xs w-full mx-4">
                      <h4 className="text-[10px] font-extrabold text-zinc-400 uppercase tracking-widest border-b border-zinc-800 pb-2">Place on {selectedSquare}</h4>
                      <div className="grid grid-cols-6 gap-1.5">
                        {['P','N','B','R','Q','K'].map(p => (
                          <button key={p} onClick={() => {
                            const copy = new Chess(game.fen());
                            copy.put({ type: p.toLowerCase() as any, color: 'w' }, selectedSquare as any);
                            setGame(copy); runFenAnalysis(copy.fen()); setSelectedSquare(null);
                          }} className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-lg font-bold border border-white/10 transition active:scale-95">{p}</button>
                        ))}
                      </div>
                      <div className="grid grid-cols-6 gap-1.5">
                        {['p','n','b','r','q','k'].map(p => (
                          <button key={p} onClick={() => {
                            const copy = new Chess(game.fen());
                            copy.put({ type: p as any, color: 'b' }, selectedSquare as any);
                            setGame(copy); runFenAnalysis(copy.fen()); setSelectedSquare(null);
                          }} className="w-8 h-8 rounded-lg bg-black/30 hover:bg-black/50 text-lg font-bold border border-zinc-700 transition active:scale-95">{p}</button>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => {
                          const copy = new Chess(game.fen());
                          copy.remove(selectedSquare as any);
                          setGame(copy); runFenAnalysis(copy.fen()); setSelectedSquare(null);
                        }} className="flex-1 py-1.5 border border-red-900 text-red-400 hover:bg-red-900/20 font-bold rounded-lg text-[10px] uppercase tracking-wider flex items-center justify-center gap-1 transition">
                          <Trash2 size={11} />Clear
                        </button>
                        <button onClick={() => setSelectedSquare(null)} className="py-1.5 px-3 border border-zinc-800 text-zinc-400 hover:text-white font-bold rounded-lg text-[10px] uppercase transition">
                          Cancel
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Win probability bar */}
            <div className="w-4 bg-zinc-950 border border-zinc-900 rounded-lg overflow-hidden relative flex flex-col shrink-0" title="Win Probability">
              <div className="bg-white/80 transition-all duration-700" style={{ height: `${Math.round(winProbWhite * 100)}%` }} />
              <div className="bg-zinc-700 flex-1" />
              <span className="absolute inset-x-0 top-0.5 text-[7px] font-black text-center text-zinc-900 leading-none">W</span>
              <span className="absolute inset-x-0 bottom-0.5 text-[7px] font-black text-center text-white/70 leading-none">B</span>
            </div>
          </div>

          {/* Board controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-900 pt-3">
            <div className="flex gap-1.5">
              {[
                { icon: Undo2, action: handleUndo, disabled: !undoStack.length, title: 'Undo' },
                { icon: Redo2, action: handleRedo, disabled: !redoStack.length, title: 'Redo' },
                { icon: RotateCcw, action: () => setBoardOrientation(o => o === 'white' ? 'black' : 'white'), disabled: false, title: 'Flip' },
                { icon: Layers, action: () => setShowCoordinates(s => !s), disabled: false, title: 'Coords' },
                { icon: RotateCw, action: handleReset, disabled: false, title: 'Reset', danger: true },
              ].map(({ icon: Icon, action, disabled, title, danger }) => (
                <button key={title} onClick={action} disabled={disabled} title={title}
                  className={`p-2 rounded-xl border text-xs transition cursor-pointer disabled:opacity-30 ${danger ? 'bg-zinc-950 border-zinc-900 text-red-500 hover:bg-red-500/10 hover:border-red-900' : 'bg-zinc-950 border-zinc-900 text-zinc-400 hover:text-white'}`}>
                  <Icon size={13} />
                </button>
              ))}
            </div>

            {/* Stepper */}
            <div className="flex items-center gap-1 bg-zinc-950/80 border border-zinc-900 p-1 rounded-2xl">
              <button onClick={handlePrevStep} className="p-1.5 text-zinc-400 hover:text-white rounded-lg transition cursor-pointer"><SkipBack size={13} /></button>
              <button onClick={handlePlayBestMove} className="px-2.5 py-1 text-[10px] font-extrabold uppercase bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition cursor-pointer">Play Best</button>
              <button onClick={() => setShowBestMove(s => !s)}
                className={`px-2.5 py-1 text-[10px] font-extrabold uppercase rounded-lg transition cursor-pointer flex items-center gap-1 ${showBestMove ? 'bg-emerald-600 text-white' : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'}`}>
                {showBestMove ? '→ Hide' : '→ Arrow'}
              </button>
              <button onClick={handleNextStep} className="p-1.5 text-zinc-400 hover:text-white rounded-lg transition cursor-pointer"><SkipForward size={13} /></button>
            </div>
          </div>
        </div>

        {/* ── BOTTOM TABS PANEL ────────────────────────────────────────────── */}
        <div className="glass-card p-5 flex flex-col gap-4">
          {/* Tab nav */}
          <div className="flex overflow-x-auto gap-1.5 border-b border-zinc-900 pb-2.5 select-none">
            {[
              { id: 'position', label: 'Position', icon: Layers },
              { id: 'fen', label: 'FEN', icon: Copy },
              { id: 'pgn', label: 'PGN', icon: FileText },
              { id: 'threats', label: 'Threats', icon: AlertTriangle },
              { id: 'opening', label: 'Opening', icon: BookOpen },
              { id: 'history', label: 'Moves', icon: History },
              { id: 'eval-graph', label: 'Graph', icon: BarChart2 },
              { id: 'debug', label: 'Debug (Dev)', icon: Settings },
            ].map(t => {
              const Icon = t.icon;
              const active = bottomTab === t.id;
              return (
                <button key={t.id} onClick={() => setBottomTab(t.id as any)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] uppercase font-bold tracking-wide transition shrink-0 ${active ? 'bg-zinc-900 text-indigo-400 border border-zinc-800' : 'text-zinc-500 hover:text-zinc-300'}`}>
                  <Icon size={11} />{t.label}
                </button>
              );
            })}
          </div>

          {/* Tab content */}
          <div className="min-h-[120px] text-xs">
            {bottomTab === 'position' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 p-1">
                <div>
                  <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-wider block">Side to Move</span>
                  <span className="font-bold text-white mt-1 block">{game.turn() === 'w' ? '⬜ White' : '⬛ Black'}</span>
                </div>
                <div>
                  <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-wider block">Castling</span>
                  <span className="font-bold text-white mt-1 block font-mono">{game.fen().split(' ')[2] || '-'}</span>
                </div>
                <div>
                  <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-wider block">En Passant</span>
                  <span className="font-bold text-white mt-1 block font-mono">{game.fen().split(' ')[3] || '-'}</span>
                </div>
                <div>
                  <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-wider block">Half-move</span>
                  <span className="font-bold text-white mt-1 block font-mono">{game.fen().split(' ')[4] || '0'}</span>
                </div>
                <div>
                  <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-wider block">Full Move</span>
                  <span className="font-bold text-white mt-1 block font-mono">{game.fen().split(' ')[5] || '1'}</span>
                </div>
                <div>
                  <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-wider block">Validity</span>
                  <span className="font-bold text-emerald-400 mt-1 flex items-center gap-1"><Check size={10} />Legal</span>
                </div>
                <div className="col-span-2 sm:col-span-3 h-px bg-zinc-900" />
                <div className="col-span-1 sm:col-span-2">
                  <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-wider block mb-1.5">White Pieces</span>
                  {renderPieceStats('white')}
                </div>
                <div className="col-span-1 sm:col-span-2">
                  <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-wider block mb-1.5">Black Pieces</span>
                  {renderPieceStats('black')}
                </div>
              </div>
            )}

            {bottomTab === 'fen' && (
              <div className="flex flex-col gap-3 p-1">
                <div className="flex gap-2">
                  <input type="text" value={game.fen()} onChange={e => handleImportFen(e.target.value)}
                    className="flex-1 bg-zinc-950 border border-zinc-900 rounded-xl px-3.5 py-2.5 text-xs text-zinc-400 outline-none focus:border-indigo-500 font-mono shadow-inner" />
                  <button onClick={copyFen} className="w-10 rounded-xl bg-zinc-950 border border-zinc-900 flex items-center justify-center hover:bg-zinc-800 transition cursor-pointer text-zinc-400">
                    {copiedFen ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                  </button>
                </div>
                <div className="flex justify-end">
                  <button onClick={() => { const v = prompt('Paste FEN:'); if (v) handleImportFen(v); }}
                    className="px-3 py-1.5 bg-indigo-600/20 border border-indigo-500/20 text-indigo-400 rounded-lg text-[9px] font-bold uppercase tracking-wider transition hover:bg-indigo-600/30">
                    Load FEN
                  </button>
                </div>
              </div>
            )}

            {bottomTab === 'pgn' && (
              <div className="flex flex-col gap-3 p-1">
                <div className="bg-zinc-950 border border-zinc-900 p-3 rounded-xl max-h-[80px] overflow-y-auto font-mono text-[10px] text-zinc-400 leading-relaxed">
                  {game.pgn() || 'No moves recorded yet.'}
                </div>
                <div className="flex justify-end gap-2">
                  <button onClick={() => { navigator.clipboard.writeText(game.pgn()); }} className="px-3 py-1.5 bg-zinc-950 border border-zinc-900 text-zinc-400 rounded-lg text-[9px] font-bold uppercase hover:text-white transition">Copy PGN</button>
                  <button onClick={() => { const v = prompt('Paste PGN:'); if (v) handleImportPgn(v); }} className="px-3 py-1.5 bg-indigo-600/20 border border-indigo-500/20 text-indigo-400 rounded-lg text-[9px] font-bold uppercase hover:bg-indigo-600/30 transition">Import PGN</button>
                </div>
              </div>
            )}

            {bottomTab === 'threats' && (
              <div className="flex flex-col gap-2 p-1 max-h-[140px] overflow-y-auto">
                {activeThreatList.map((t, i) => (
                  <div key={i} className="flex gap-2.5 items-start bg-zinc-950/40 border border-zinc-900 p-2.5 rounded-xl">
                    <AlertTriangle size={13} className={`shrink-0 mt-0.5 ${t.severity === 'high' ? 'text-red-500 animate-pulse' : t.severity === 'medium' ? 'text-amber-500' : 'text-zinc-500'}`} />
                    <div>
                      <span className="font-bold text-zinc-200 block text-[10px] uppercase tracking-wider">{t.type}</span>
                      <p className="text-[10px] text-zinc-500 mt-0.5 leading-relaxed">{t.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {bottomTab === 'opening' && (
              <div className="flex gap-4 items-center bg-zinc-950/60 border border-zinc-900/60 p-4 rounded-2xl">
                <div className="w-10 h-10 rounded-xl bg-indigo-600/10 border border-indigo-500/10 flex items-center justify-center text-indigo-400">
                  <BookOpen size={20} />
                </div>
                <div>
                  <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-wider block">
                    {analysisResult.analysis?.opening?.eco ? `ECO ${analysisResult.analysis.opening.eco}` : 'Book Opening'}
                  </span>
                  <span className="text-sm font-extrabold text-zinc-200 mt-0.5 block">
                    {analysisResult.analysis?.opening?.name || getOpeningName(game.history())}
                  </span>
                  {analysisResult.analysis?.opening?.description && (
                    <p className="text-[10px] text-zinc-500 mt-1 leading-snug">{analysisResult.analysis.opening.description}</p>
                  )}
                </div>
              </div>
            )}

            {bottomTab === 'history' && (
              <div className="max-h-[140px] overflow-y-auto p-1">
                {game.history({ verbose: true }).length === 0 ? (
                  <div className="text-center py-4 text-zinc-600">No moves yet. Drag pieces to play.</div>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5">
                    {game.history({ verbose: true }).map((m, i) => (
                      <div key={i} className="bg-zinc-950/80 border border-zinc-900/80 px-2.5 py-1.5 rounded-lg font-mono text-[10px] flex justify-between text-zinc-400">
                        <span className="text-zinc-600 font-bold">{Math.floor(i / 2) + 1}{i % 2 === 0 ? '.' : '…'}</span>
                        <span className="font-black text-white">{m.san}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {bottomTab === 'eval-graph' && (
              <div className="p-1">
                <EvaluationGraph evaluations={evalHistory} moves={moveHistory} height={110} />
              </div>
            )}

            {/* ── DEBUG PANEL ──────────────────────────────────────────────── */}
            {bottomTab === 'debug' && (
              <div className="flex flex-col gap-3 text-[11px] font-mono text-zinc-400">
                {/* FEN Validation Status */}
                <div className={`rounded-lg p-3 border ${analysisResult.fen_valid === false ? 'bg-red-950/40 border-red-900' : 'bg-emerald-950/30 border-emerald-900/50'}`}>
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`w-2 h-2 rounded-full ${analysisResult.fen_valid === false ? 'bg-red-500 animate-pulse' : 'bg-emerald-500'}`} />
                    <span className={`font-bold uppercase text-[10px] tracking-wider ${analysisResult.fen_valid === false ? 'text-red-400' : 'text-emerald-400'}`}>
                      FEN {analysisResult.fen_valid === false ? 'INVALID' : 'VALID'}
                    </span>
                  </div>
                  {analysisResult.fen_error && <p className="text-red-400 text-[10px]">⚠ {analysisResult.fen_error}</p>}
                  <div className="mt-1 break-all text-indigo-300 bg-zinc-950/50 p-1.5 rounded text-[10px]">{analysisResult.fen || 'N/A'}</div>
                </div>

                {/* Two-column: Backend state + Stockfish output */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-zinc-950 border border-zinc-900 rounded-lg p-3 flex flex-col gap-1">
                    <h4 className="text-white font-bold mb-1 uppercase tracking-wider text-[10px]">Board Detection</h4>
                    <p>Orientation: <span className="text-indigo-400">{analysisResult.debug?.board_orientation || 'N/A'}</span></p>
                    <p>Board Found: <span className={analysisResult.board_found ? 'text-emerald-400' : 'text-amber-400'}>{String(analysisResult.board_found ?? 'N/A')}</span></p>
                    <p>Quality: <span className="text-white">{analysisResult.quality?.quality_level || 'N/A'}</span></p>
                    <p>Blur Score: <span className="text-white">{analysisResult.quality?.blur_score ?? 'N/A'}</span></p>
                  </div>
                  <div className="bg-zinc-950 border border-zinc-900 rounded-lg p-3 flex flex-col gap-1">
                    <h4 className="text-white font-bold mb-1 uppercase tracking-wider text-[10px]">Stockfish Engine</h4>
                    <p>Bestmove (UCI): <span className="text-emerald-400 font-bold">{analysisResult.analysis?.best_move || 'N/A'}</span></p>
                    <p>Bestmove (SAN): <span className="text-emerald-400 font-bold">{analysisResult.analysis?.best_move_san || 'N/A'}</span></p>
                    <p>Evaluation: <span className="text-white">{analysisResult.analysis?.evaluation ?? 'N/A'}</span></p>
                    <p>Depth: <span className="text-white">{analysisResult.analysis?.depth ?? 'N/A'}</span></p>
                    <p>Mate In: <span className="text-white">{analysisResult.analysis?.mate_in ?? 'None'}</span></p>
                    {(() => {
                      const bm = analysisResult.analysis?.best_move;
                      if (!bm || bm.length < 4) return null;
                      const from = bm.slice(0, 2);
                      const to = bm.slice(2, 4);
                      let legal = false;
                      try { legal = (game.moves({ verbose: true }) as any[]).some((m: any) => m.from === from && m.to === to); } catch {}
                      return (
                        <>
                          <p>Arrow From: <span className="text-white">{from}</span></p>
                          <p>Arrow To: <span className="text-white">{to}</span></p>
                          <p>Move Legal: <span className={legal ? 'text-emerald-400' : 'text-red-400'}>{legal ? 'Yes ✓' : 'No ✗'}</span></p>
                        </>
                      );
                    })()}
                  </div>
                </div>

                {/* Principal Variation */}
                <div className="bg-zinc-950 border border-zinc-900 rounded-lg p-3">
                  <h4 className="text-white font-bold mb-2 uppercase tracking-wider text-[10px]">Principal Variation</h4>
                  {(analysisResult.analysis?.principal_variation?.length ?? 0) > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {analysisResult.analysis.principal_variation.map((m: string, i: number) => (
                        <span key={i} className="bg-indigo-950/50 border border-indigo-900/50 px-2 py-0.5 rounded text-indigo-300">
                          {i + 1}. {m}
                        </span>
                      ))}
                    </div>
                  ) : <span className="text-zinc-600">No PV available</span>}
                </div>

                {/* Reconstructed Board Grid */}
                <div className="bg-zinc-950 border border-zinc-900 rounded-lg p-3">
                  <h4 className="text-white font-bold mb-2 uppercase tracking-wider text-[10px]">Reconstructed Board (Row 0 = Rank 8)</h4>
                  {analysisResult.debug?.raw_grid ? (
                    <div className="overflow-x-auto">
                      <div className="grid grid-cols-9 gap-0 w-fit text-[10px]">
                        {/* Header row */}
                        <div className="w-4" />
                        {['a','b','c','d','e','f','g','h'].map(f => (
                          <div key={f} className="w-7 h-5 flex items-center justify-center text-zinc-600 font-bold">{f}</div>
                        ))}
                        {analysisResult.debug.raw_grid.map((row: string[], rIdx: number) => (
                          <>
                            <div key={`rank-${rIdx}`} className="w-4 h-7 flex items-center justify-center text-zinc-600 font-bold">{8 - rIdx}</div>
                            {row.map((cell: string, cIdx: number) => (
                              <div key={`${rIdx}-${cIdx}`} title={`${['a','b','c','d','e','f','g','h'][cIdx]}${8-rIdx} = ${cell || 'empty'}`}
                                className={`w-7 h-7 flex items-center justify-center font-bold border ${
                                  (rIdx + cIdx) % 2 === 0 ? 'bg-zinc-700 border-zinc-600' : 'bg-zinc-800 border-zinc-700'
                                } ${cell ? (cell === cell.toUpperCase() ? 'text-white' : 'text-zinc-400') : 'text-zinc-700'}`}>
                                {cell || '·'}
                              </div>
                            ))}
                          </>
                        ))}
                      </div>
                    </div>
                  ) : <span className="text-zinc-600">No grid data — analyze an image first</span>}
                </div>

                {/* Top 5 Piece Confidences */}
                {(analysisResult.square_confidence?.length ?? 0) > 0 && (
                  <div className="bg-zinc-950 border border-zinc-900 rounded-lg p-3">
                    <h4 className="text-white font-bold mb-2 uppercase tracking-wider text-[10px]">Piece Confidences (Top Detections)</h4>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[...(analysisResult.square_confidence || [])]
                        .filter(s => s.piece)
                        .sort((a, b) => a.confidence - b.confidence)
                        .slice(0, 12)
                        .map(s => (
                          <div key={s.square} className={`flex justify-between items-center px-2 py-1 rounded ${s.confidence < 0.4 ? 'bg-red-950/30 border border-red-900/30' : 'bg-zinc-900/60'}`}>
                            <span className="text-zinc-400">{s.square}: <span className="text-white font-bold">{s.piece}</span></span>
                            <span className={`${s.confidence < 0.4 ? 'text-amber-400' : 'text-zinc-500'}`}>{(s.confidence * 100).toFixed(0)}%</span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── RIGHT PANEL ─────────────────────────────────────────────────────── */}
      <div className="xl:col-span-3 flex flex-col gap-4">
        {/* Engine Assessment */}
        <div className="glass-card p-5 flex flex-col gap-4">
          <div className="flex justify-between items-center">
            <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Engine Assessment</h4>
            <span className="bg-indigo-600/10 text-indigo-400 text-[9px] font-bold px-2 py-0.5 rounded border border-indigo-500/10">
              {analysisResult.analysis?.engine_version || 'STOCKFISH'}
            </span>
          </div>

          {/* Best move + eval */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-zinc-950 border border-zinc-900/80 rounded-xl p-3">
              <span className="text-[9px] text-zinc-500 uppercase font-semibold block">Best Move</span>
              <span className="text-xl font-extrabold text-indigo-400 mt-0.5 block font-mono">
                {analysisResult.analysis?.best_move_san || analysisResult.analysis?.best_move || 'N/A'}
              </span>
            </div>
            <div className="bg-zinc-950 border border-zinc-900/80 rounded-xl p-3">
              <span className="text-[9px] text-zinc-500 uppercase font-semibold block">Evaluation</span>
              <span className={`text-xl font-extrabold mt-0.5 block ${evaluation >= 0.5 ? 'text-emerald-400' : evaluation <= -0.5 ? 'text-red-400' : 'text-white'}`}>
                {analysisResult.analysis?.mate_in != null
                  ? `M${Math.abs(analysisResult.analysis.mate_in)}`
                  : (evaluation >= 0 ? `+${evaluation.toFixed(2)}` : evaluation.toFixed(2))}
              </span>
            </div>
          </div>

          {/* Win probability */}
          <div>
            <div className="flex justify-between text-[9px] font-bold text-zinc-500 mb-1 uppercase tracking-wider">
              <span>⬜ White {Math.round(winProbWhite * 100)}%</span>
              <span>Black {Math.round((1 - winProbWhite) * 100)}% ⬛</span>
            </div>
            <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-white to-indigo-400 transition-all duration-700 rounded-full"
                style={{ width: `${Math.round(winProbWhite * 100)}%` }} />
            </div>
          </div>

          {/* Engine metrics */}
          <div className="grid grid-cols-3 gap-2 bg-zinc-950/60 p-2.5 border border-zinc-900 rounded-xl text-[9px] text-zinc-500 font-mono">
            <div><span className="block text-zinc-600">Depth</span><span className="font-bold text-zinc-300">{analysisResult.analysis?.depth || '—'}</span></div>
            <div><span className="block text-zinc-600">Nodes</span><span className="font-bold text-zinc-300">{analysisResult.analysis?.nodes ? `${(analysisResult.analysis.nodes / 1000).toFixed(0)}k` : '—'}</span></div>
            <div><span className="block text-zinc-600">Time</span><span className="font-bold text-zinc-300">{analysisResult.analysis?.time_ms ? `${analysisResult.analysis.time_ms}ms` : '—'}</span></div>
          </div>

          {/* PV */}
          {(analysisResult.analysis?.principal_variation?.length ?? 0) > 0 && (
            <div>
              <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-wider block mb-1">Principal Variation</span>
              <div className="bg-zinc-950 border border-zinc-900 rounded-xl p-2.5 font-mono text-[10px] text-zinc-400 overflow-x-auto whitespace-nowrap">
                {analysisResult.analysis?.principal_variation?.join(' ')}
              </div>
            </div>
          )}
        </div>

        {/* Top Candidate Lines */}
        <div className="glass-card p-5 flex flex-col gap-3">
          <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Candidate Lines</h4>
          <div className="flex flex-col gap-1.5 max-h-[200px] overflow-y-auto">
            {(analysisResult.analysis?.top_moves ?? []).length > 0 ? (
              analysisResult.analysis.top_moves.map((m, i) => (
                <div key={i} className="flex justify-between items-center bg-zinc-950/80 hover:bg-zinc-900 border border-zinc-900 px-3.5 py-2.5 rounded-xl transition group">
                  <div className="flex items-center gap-3">
                    <span className="text-zinc-600 font-mono font-bold text-[10px]">#{i + 1}</span>
                    <span className="font-bold font-mono text-xs text-white">{m.move_san || m.move}</span>
                  </div>
                  <span className={`text-[10px] font-bold ${m.score >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                    {m.mate_in != null ? `M${Math.abs(m.mate_in)}` : (m.score >= 0 ? `+${m.score.toFixed(2)}` : m.score.toFixed(2))}
                  </span>
                </div>
              ))
            ) : (
              <div className="text-center py-4 text-zinc-600">No candidate lines available.</div>
            )}
          </div>
        </div>

        {/* AI Coach Explanation */}
        <div className="glass-card p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
              <Brain size={13} className="text-indigo-400" />AI Coach
            </h4>
            <span className={`text-[9px] px-2 py-0.5 rounded-full border font-bold uppercase ${analysisResult.analysis?.coach_mode?.startsWith('premium') ? 'text-amber-400 border-amber-500/20 bg-amber-500/8' : 'text-zinc-500 border-zinc-800 bg-zinc-900'}`}>
              {analysisResult.analysis?.coach_mode === 'premium_openai' ? '✦ GPT' : analysisResult.analysis?.coach_mode === 'premium_gemini' ? '✦ Gemini' : 'Rule-based'}
            </span>
          </div>
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            {analysisResult.analysis?.explanation || 'Scan or move a piece to receive tactical coaching.'}
          </p>
        </div>

        {/* Export */}
        <div className="glass-card p-4 flex flex-col gap-3">
          <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Export</h4>
          <div className="grid grid-cols-3 gap-2">
            <button onClick={() => { navigator.clipboard.writeText(game.fen()); alert('FEN copied!'); }}
              className="py-2.5 rounded-xl bg-zinc-950 border border-zinc-900 text-[10px] font-bold text-zinc-400 hover:text-white transition flex flex-col items-center gap-1 cursor-pointer">
              <Download size={13} />FEN
            </button>
            <button onClick={() => { navigator.clipboard.writeText(game.pgn()); alert('PGN copied!'); }}
              className="py-2.5 rounded-xl bg-zinc-950 border border-zinc-900 text-[10px] font-bold text-zinc-400 hover:text-white transition flex flex-col items-center gap-1 cursor-pointer">
              <Layers size={13} />PGN
            </button>
            <button onClick={() => alert('Image export coming soon.')}
              className="py-2.5 rounded-xl bg-zinc-950 border border-zinc-900 text-[10px] font-bold text-zinc-400 hover:text-white transition flex flex-col items-center gap-1 cursor-pointer">
              <Share2 size={13} />Share
            </button>
          </div>
        </div>
      </div>
    </div>{/* end main grid */}
    </main>
  );

  // ── HISTORY VIEW ───────────────────────────────────────────────────────────
  const renderHistory = () => (
    <main className="p-6 max-w-7xl mx-auto w-full flex flex-col gap-6">
      <div className="glass-card p-6">
        <h2 className="text-lg font-bold text-white mb-5 flex items-center gap-2"><History className="text-indigo-400" size={20} />Scan Registry</h2>
        {scanHistory.length === 0 ? (
          <p className="text-zinc-500 text-sm">No scans yet. Go to Scan Dashboard to analyze a board.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-zinc-900 bg-zinc-950/40">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-zinc-900 text-zinc-500 uppercase tracking-wider font-semibold">
                  {['Date / Time', 'Mode', 'FEN', 'Best Move', 'Evaluation', 'Action'].map(h => (
                    <th key={h} className="py-4 px-5">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-900/60 text-zinc-300">
                {scanHistory.map(scan => (
                  <tr key={scan.id} className="hover:bg-zinc-900/10 transition">
                    <td className="py-4 px-5 font-semibold text-zinc-400">{scan.date}<span className="text-[9px] text-zinc-600 block">{scan.time}</span></td>
                    <td className="py-4 px-5">
                      <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase border ${scan.mode === 'camera' ? 'bg-red-500/5 text-red-400 border-red-500/10' : 'bg-indigo-500/5 text-indigo-400 border-indigo-500/10'}`}>{scan.mode}</span>
                    </td>
                    <td className="py-4 px-5 font-mono text-zinc-550 max-w-[200px] truncate select-all">{scan.fen}</td>
                    <td className="py-4 px-5 font-bold text-indigo-400 font-mono">{scan.best_move || 'N/A'}</td>
                    <td className="py-4 px-5"><span className={parseFloat(scan.eval ?? '0') >= 0 ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>{scan.eval}</span></td>
                    <td className="py-4 px-5">
                      <button onClick={() => { loadFromHistory(scan); }}
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] uppercase rounded-xl transition active:scale-95 cursor-pointer">
                        Load
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );

  // ── LIBRARY VIEW ───────────────────────────────────────────────────────────
  const renderLibrary = () => (
    <main className="p-6 max-w-7xl mx-auto w-full flex flex-col gap-6">
      <div className="glass-card p-6">
        <h2 className="text-lg font-bold text-white mb-5 flex items-center gap-2"><Bookmark className="text-indigo-400" size={20} />Saved Library</h2>
        {savedPositions.length === 0 ? (
          <p className="text-zinc-500 text-sm">No saved positions. Click the bookmark icon on the board to save one.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {savedPositions.map(pos => (
              <div key={pos.id} className="bg-zinc-950/60 border border-zinc-900 rounded-3xl p-5 flex flex-col gap-4 hover:border-zinc-800 transition">
                <div className="flex justify-between items-start">
                  <div><h4 className="font-extrabold text-sm text-white">{pos.name}</h4>
                    <span className="text-[9px] text-zinc-600 font-mono truncate max-w-[160px] block mt-0.5">{pos.fen}</span>
                  </div>
                  <button onClick={() => deletePosition(pos.id)} className="text-red-500 hover:text-red-400 text-[10px] font-bold px-2 py-1 rounded bg-red-500/5 border border-red-500/10 transition cursor-pointer">Del</button>
                </div>
                <div className="aspect-square rounded-xl overflow-hidden bg-zinc-900 shadow">
                  <Chessboard options={{ position: pos.fen, darkSquareStyle: { backgroundColor: '#312e81' }, lightSquareStyle: { backgroundColor: '#c7d2fe' }, allowDragging: false }} />
                </div>
                <div className="flex justify-between text-xs border-t border-zinc-900/60 pt-3">
                  <div><span className="text-zinc-600 text-[9px] font-bold uppercase block">Best Move</span><span className="font-extrabold text-indigo-400">{pos.best_move}</span></div>
                  <div className="text-right"><span className="text-zinc-600 text-[9px] font-bold uppercase block">Eval</span>
                    <span className={`font-extrabold ${pos.evaluation >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{pos.evaluation >= 0 ? `+${pos.evaluation.toFixed(2)}` : pos.evaluation.toFixed(2)}</span>
                  </div>
                </div>
                <button onClick={() => { setAnalysisResult({ fen: pos.fen, analysis: { valid: true, best_move: pos.best_move, evaluation: pos.evaluation, win_probability_white: 0.5, win_probability_black: 0.5, mate_in: null, explanation: `Loaded from library: ${pos.name}`, coach_mode: 'rule_based', premium_coach_available: false, top_moves: [], principal_variation: [], depth: 0, nodes: 0, time_ms: 0, engine_version: 'N/A', material_state: 'Unknown', king_condition: 'Unknown', active_threats: 'Unknown', heatmap: [] } }); setActiveMenu('Scan'); }}
                  className="w-full py-2.5 btn-primary rounded-xl text-xs font-bold cursor-pointer">Load in Analyzer</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );

  // ── SETTINGS VIEW ─────────────────────────────────────────────────────────
  const renderSettings = () => (
    <main className="p-8 max-w-2xl mx-auto w-full">
      <div className="glass-card p-6 flex flex-col gap-6">
        <h2 className="text-lg font-bold text-white flex items-center gap-2"><Settings className="text-zinc-400" size={20} />Preferences</h2>
        {[
          { label: 'Engine Search Depth', desc: 'Stockfish analysis depth.', value: engineDepth, set: setEngineDepth, options: ['Fast (Depth 15)', 'Balanced (Depth 22)', 'Deep (Depth 30)'] },
          { label: 'AI Inference Device', desc: 'Hardware for YOLO inference.', value: inferenceDevice, set: setInferenceDevice, options: ['CPU (Fallback)', 'GPU (CUDA)'] },
          { label: 'Language', desc: 'Interface and coaching language.', value: appLanguage, set: setAppLanguage, options: ['English', 'Español', 'Deutsch', 'Français'] },
        ].map((s, i) => (
          <div key={i}>
            <div className="flex justify-between items-center">
              <div><h4 className="text-xs font-bold text-white uppercase tracking-wider">{s.label}</h4><p className="text-[11px] text-zinc-500 mt-0.5">{s.desc}</p></div>
              <select value={s.value} onChange={e => s.set(e.target.value)} className="bg-zinc-950 border border-zinc-900 text-zinc-300 rounded-xl px-3 py-2 text-xs outline-none cursor-pointer">
                {s.options.map(o => <option key={o}>{o}</option>)}
              </select>
            </div>
            {i < 2 && <div className="h-px bg-zinc-900 mt-4" />}
          </div>
        ))}
        <div className="h-px bg-zinc-900" />
        <div>
          <label className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider block mb-1.5">API Endpoint</label>
          <input type="text" defaultValue={API_BASE_URL} disabled className="w-full bg-zinc-950 border border-zinc-900 rounded-xl p-3 text-xs text-zinc-500 cursor-not-allowed outline-none font-mono" />
        </div>
      </div>
    </main>
  );

  // ── PROFILE VIEW ──────────────────────────────────────────────────────────
  const renderProfile = () => (
    <main className="p-8 max-w-2xl mx-auto w-full">
      <div className="glass-card p-6 flex flex-col gap-6">
        <div className="flex gap-4 items-center">
          <div className="w-16 h-16 rounded-2xl gradient-brand glow-primary flex items-center justify-center text-white font-extrabold text-2xl">
            {user?.full_name?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || '?'}
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">{user?.full_name || 'BoardMind User'}</h2>
            <p className="text-xs text-zinc-500 mt-0.5">{user?.email}</p>
          </div>
        </div>
        <div className="h-px bg-zinc-900" />
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Total Scans', value: scanHistory.length },
            { label: 'Saved Boards', value: savedPositions.length },
            { label: 'Engine', value: 'SF 18', isText: true }
          ].map(stat => (
            <div key={stat.label} className="bg-zinc-950/60 border border-zinc-900 rounded-xl p-3 text-center">
              <span className="text-[9px] text-zinc-500 uppercase font-bold block mb-1">{stat.label}</span>
              <span className={stat.isText ? 'text-sm font-bold text-indigo-400' : 'text-lg font-black text-white'}>{stat.value}</span>
            </div>
          ))}
        </div>
        <button onClick={() => { logout(); navigate('/login'); }}
          className="flex items-center gap-2 text-red-400 hover:text-red-300 text-sm font-bold transition w-fit">
          <LogOut size={15} />Sign Out
        </button>
      </div>
    </main>
  );

  // ── AI COACH VIEW ─────────────────────────────────────────────────────────
  const renderCoach = () => (
    <main className="p-6 max-w-4xl mx-auto w-full flex flex-col gap-6">
      <div className="glass-card p-6">
        <h2 className="text-lg font-bold text-white mb-2 flex items-center gap-2"><Brain className="text-indigo-400" size={20} />AI Chess Coach</h2>
        <p className="text-sm text-zinc-500 mb-6">Load a position from the Scan Dashboard to receive position-specific coaching tips.</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Current recommendation */}
          <div className="bg-zinc-950/60 border border-zinc-900 rounded-2xl p-5 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl gradient-brand flex items-center justify-center"><Zap size={16} className="text-white" /></div>
              <h3 className="font-bold text-white text-sm">Best Move Explanation</h3>
            </div>
            <p className="text-zinc-400 text-[12px] leading-relaxed">
              {analysisResult.analysis?.explanation || 'No position loaded yet. Scan a chessboard or drag pieces on the board.'}
            </p>
            <div className="flex items-center gap-2 pt-1">
              <span className={`text-[9px] px-2 py-1 rounded-full border font-bold uppercase ${analysisResult.analysis?.coach_mode?.startsWith('premium') ? 'text-amber-400 border-amber-500/20 bg-amber-500/8' : 'text-zinc-500 border-zinc-800'}`}>
                {analysisResult.analysis?.coach_mode === 'premium_openai' ? '✦ GPT-4o Coach' : analysisResult.analysis?.coach_mode === 'premium_gemini' ? '✦ Gemini Coach' : 'Rule-based Engine'}
              </span>
            </div>
          </div>

          {/* Tactical patterns */}
          <div className="bg-zinc-950/60 border border-zinc-900 rounded-2xl p-5 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center"><Target size={16} className="text-emerald-400" /></div>
              <h3 className="font-bold text-white text-sm">Position Assessment</h3>
            </div>
            {activeThreatList.map((t, i) => (
              <div key={i} className={`flex gap-2.5 items-start p-2.5 rounded-xl border ${t.severity === 'high' ? 'bg-red-500/5 border-red-500/15' : t.severity === 'medium' ? 'bg-amber-500/5 border-amber-500/15' : 'bg-zinc-900/50 border-zinc-800'}`}>
                <AlertTriangle size={13} className={`shrink-0 mt-0.5 ${t.severity === 'high' ? 'text-red-400' : t.severity === 'medium' ? 'text-amber-400' : 'text-zinc-500'}`} />
                <div>
                  <span className="font-bold text-zinc-200 block text-[10px] uppercase tracking-wider">{t.type}</span>
                  <p className="text-[10px] text-zinc-500 mt-0.5 leading-relaxed">{t.description}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Opening guide */}
          <div className="bg-zinc-950/60 border border-zinc-900 rounded-2xl p-5 flex flex-col gap-3 md:col-span-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center"><BookOpen size={16} className="text-indigo-400" /></div>
              <h3 className="font-bold text-white text-sm">Opening Theory</h3>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-wider block mb-1">Current Opening</span>
                <span className="text-sm font-extrabold text-zinc-200">{analysisResult.analysis?.opening?.name || getOpeningName(game.history())}</span>
                {analysisResult.analysis?.opening?.eco && (
                  <span className="text-[9px] font-bold text-indigo-400 block mt-0.5">ECO: {analysisResult.analysis.opening.eco}</span>
                )}
              </div>
              <div>
                <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-wider block mb-1">Description</span>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  {analysisResult.analysis?.opening?.description || 'Plays a typical pawn game in the center.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );

  // ── MAIN LAYOUT ────────────────────────────────────────────────────────────
  const NAV_ITEMS = [
    { id: 'Scan' as ActiveMenu, label: 'Scan', icon: Play },
    { id: 'Library' as ActiveMenu, label: 'Library', icon: Bookmark },
    { id: 'History' as ActiveMenu, label: 'History', icon: History },
    { id: 'Coach' as ActiveMenu, label: 'AI Coach', icon: Brain },
    { id: 'Settings' as ActiveMenu, label: 'Settings', icon: Settings },
    { id: 'Profile' as ActiveMenu, label: 'Profile', icon: User },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-white flex flex-col select-none font-sans antialiased">
      {/* Header */}
      <header className="border-b border-zinc-900 bg-zinc-950/85 backdrop-blur-md sticky top-0 z-50 px-5 py-3 flex justify-between items-center shadow-lg">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl gradient-brand glow-primary flex items-center justify-center">
            <Brain size={20} className="text-white" />
          </div>
          <div>
            <h1 className="text-base font-black tracking-tight text-white leading-none" style={{ fontFamily: 'Outfit, sans-serif' }}>
              BoardMind <span className="gradient-text">AI</span>
            </h1>
            <span className="text-[9px] text-zinc-600 font-bold uppercase tracking-wider block">Chess Analysis Platform</span>
          </div>
        </div>

        {/* Nav */}
        <nav className="hidden md:flex items-center gap-1">
          {NAV_ITEMS.map(item => {
            const Icon = item.icon;
            const active = activeMenu === item.id;
            return (
              <button key={item.id} id={`nav-${item.id.toLowerCase()}`} onClick={() => setActiveMenu(item.id)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${active ? 'nav-active' : 'text-zinc-400 hover:text-white hover:bg-zinc-900/40'}`}>
                <Icon size={13} />{item.label}
              </button>
            );
          })}
        </nav>

        {/* User */}
        <div className="flex items-center gap-3">
          <div className="h-6 w-px bg-zinc-900" />
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg gradient-brand flex items-center justify-center text-white font-bold text-xs">
              {user?.full_name?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || 'G'}
            </div>
            <div className="text-left hidden sm:block">
              <p className="text-xs font-bold text-white leading-none">{user?.full_name || user?.email?.split('@')[0] || 'Guest'}</p>
              <span className="text-[9px] text-zinc-600 font-bold uppercase tracking-wider block mt-0.5">
                {user?.email === 'guest@boardmind.ai' ? 'Guest Mode' : 'Pro Member'}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Content */}
      <div className="flex-1 bg-zinc-950 overflow-y-auto">
        <div className="absolute inset-0 bg-mesh pointer-events-none" style={{ position: 'fixed', zIndex: 0 }} />
        <div className="relative z-10">
          {activeMenu === 'Scan' && renderScan()}
          {activeMenu === 'Library' && renderLibrary()}
          {activeMenu === 'History' && renderHistory()}
          {activeMenu === 'Coach' && renderCoach()}
          {activeMenu === 'Settings' && renderSettings()}
          {activeMenu === 'Profile' && renderProfile()}
        </div>
      </div>
    </div>
  );
}
