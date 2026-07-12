import { useRef, useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { Camera, Zap, Play, Pause, ChevronRight, Brain, Target } from 'lucide-react';

const API_BASE_URL = 'http://localhost:8000/api';
const FILES = 'abcdefgh';

// ─── Geometry helpers ────────────────────────────────────────────────────────

/**
 * Bilinear interpolation of a point on the detected board quad.
 * corners = [[tlX, tlY], [trX, trY], [brX, brY], [blX, blY]] as fractions 0-1
 * sx = horizontal fraction (0=left, 1=right), sy = vertical fraction (0=top, 1=bottom)
 */
function bilinear(corners: number[][], sx: number, sy: number): [number, number] {
  const [tl, tr, br, bl] = corners;
  const x =
    tl[0] * (1 - sx) * (1 - sy) +
    tr[0] * sx * (1 - sy) +
    br[0] * sx * sy +
    bl[0] * (1 - sx) * sy;
  const y =
    tl[1] * (1 - sx) * (1 - sy) +
    tr[1] * sx * (1 - sy) +
    br[1] * sx * sy +
    bl[1] * (1 - sx) * sy;
  return [x, y];
}

/**
 * Converts a UCI square name (e.g. "e4") to canvas pixel coords,
 * using the four detected board corners.
 */
function squareToPx(
  square: string,
  corners: number[][],
  canvasW: number,
  canvasH: number,
  flipped = false
): [number, number] {
  const file = FILES.indexOf(square[0]);
  const rank = parseInt(square[1]) - 1;

  const col = flipped ? 7 - file : file;
  const row = flipped ? rank : 7 - rank;

  // Center of square (fraction of board)
  const sx = (col + 0.5) / 8;
  const sy = (row + 0.5) / 8;

  const [fx, fy] = bilinear(corners, sx, sy);
  return [fx * canvasW, fy * canvasH];
}

// ─── Canvas drawing ──────────────────────────────────────────────────────────

function drawArrowOnCanvas(
  ctx: CanvasRenderingContext2D,
  x1: number, y1: number,
  x2: number, y2: number,
  color: string,
  alpha: number,
  headSize: number = 18
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 5) return;

  const ux = dx / len;
  const uy = dy / len;

  // Shorten shaft to not overlap square centers
  const shrink = headSize * 0.8;
  const ax1 = x1 + ux * shrink;
  const ay1 = y1 + uy * shrink;
  const ax2 = x2 - ux * shrink;
  const ay2 = y2 - uy * shrink;

  ctx.save();
  ctx.globalAlpha = alpha;

  // Glow effect
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;

  // Shaft
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ax1, ay1);
  ctx.lineTo(ax2, ay2);
  ctx.stroke();

  // Arrowhead
  const angle = Math.atan2(ay2 - ay1, ax2 - ax1);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(ax2, ay2);
  ctx.lineTo(
    ax2 - headSize * Math.cos(angle - Math.PI / 6),
    ay2 - headSize * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    ax2 - headSize * Math.cos(angle + Math.PI / 6),
    ay2 - headSize * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawSquareHighlight(
  ctx: CanvasRenderingContext2D,
  corners: number[][],
  square: string,
  canvasW: number,
  canvasH: number,
  color: string,
  alpha: number,
  flipped = false
) {
  const file = FILES.indexOf(square[0]);
  const rank = parseInt(square[1]) - 1;
  const col = flipped ? 7 - file : file;
  const row = flipped ? rank : 7 - rank;

  // Four corners of this square
  const tl = bilinear(corners, col / 8, row / 8);
  const tr = bilinear(corners, (col + 1) / 8, row / 8);
  const br = bilinear(corners, (col + 1) / 8, (row + 1) / 8);
  const bl = bilinear(corners, col / 8, (row + 1) / 8);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(tl[0] * canvasW, tl[1] * canvasH);
  ctx.lineTo(tr[0] * canvasW, tr[1] * canvasH);
  ctx.lineTo(br[0] * canvasW, br[1] * canvasH);
  ctx.lineTo(bl[0] * canvasW, bl[1] * canvasH);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBoardOutline(
  ctx: CanvasRenderingContext2D,
  corners: number[][],
  canvasW: number,
  canvasH: number
) {
  const [tl, tr, br, bl] = corners;
  ctx.save();
  ctx.strokeStyle = 'rgba(99, 102, 241, 0.7)';
  ctx.lineWidth = 3;
  ctx.shadowColor = '#6366f1';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(tl[0] * canvasW, tl[1] * canvasH);
  ctx.lineTo(tr[0] * canvasW, tr[1] * canvasH);
  ctx.lineTo(br[0] * canvasW, br[1] * canvasH);
  ctx.lineTo(bl[0] * canvasW, bl[1] * canvasH);
  ctx.closePath();
  ctx.stroke();
  // Corner dots
  [[tl, '#818cf8'], [tr, '#818cf8'], [br, '#818cf8'], [bl, '#818cf8']].forEach(([c, color]) => {
    const [cx, cy] = c as number[];
    ctx.fillStyle = color as string;
    ctx.shadowColor = color as string;
    ctx.shadowBlur = 15;
    ctx.beginPath();
    ctx.arc(cx * canvasW, cy * canvasH, 6, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface LiveAnalysis {
  fen: string;
  best_move: string | null;
  best_move_san: string | null;
  evaluation: number;
  top_moves: { move: string; move_san?: string; score: number }[];
  principal_variation: string[];
  corners: number[][];
  board_found: boolean;
  explanation: string;
  coach_mode: string;
  depth: number;
  mate_in: number | null;
  win_probability_white: number;
}

// ─── Main Component ──────────────────────────────────────────────────────────

interface LiveCameraAnalyzerProps {
  onAnalysis?: (fen: string, bestMove: string) => void;
}

export default function LiveCameraAnalyzer({ onAnalysis }: LiveCameraAnalyzerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const scanTimerRef = useRef<any>(null);
  const arrowAlphaRef = useRef(0);
  const arrowDirectionRef = useRef(1); // 1 = fading in, -1 = fading out

  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [autoScan, setAutoScan] = useState(true);
  const [scanInterval, setScanInterval] = useState(1); // seconds
  const [analysis, setAnalysis] = useState<LiveAnalysis | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [scanCount, setScanCount] = useState(0);
  const [resolution, setResolution] = useState<'hd' | 'fhd' | 'sd'>('hd');
  const [pvStep, setPvStep] = useState(0); // which PV move to highlight

  const RESOLUTIONS = { sd: [640, 480], hd: [1280, 720], fhd: [1920, 1080] };

  // ── Camera start/stop ────────────────────────────────────────────────────
  const startCamera = useCallback(async () => {
    setCameraError('');

    // Check if camera API is available (requires secure context or localhost)
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera API not available. Please use Chrome or Firefox on localhost or HTTPS.');
      return;
    }

    const [idealW, idealH] = RESOLUTIONS[resolution];

    // Try progressively simpler constraints until one works.
    // NotReadableError = camera hardware busy (another app is using it).
    // We try different resolutions in case the requested res fails.
    const constraints: MediaStreamConstraints[] = [
      { video: { facingMode: 'environment', width: { ideal: idealW }, height: { ideal: idealH } } },
      { video: { facingMode: 'user',        width: { ideal: idealW }, height: { ideal: idealH } } },
      { video: { width: { ideal: idealW },  height: { ideal: idealH } } },
      { video: { width: { ideal: 1280 },    height: { ideal: 720 } } },
      { video: { width: { ideal: 640 },     height: { ideal: 480 } } },
      { video: true },
    ];

    let stream: MediaStream | null = null;
    let lastError: any = null;
    for (const c of constraints) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(c);
        break;
      } catch (e: any) {
        lastError = e;
        // If permission denied, no point trying more constraints
        if (e?.name === 'NotAllowedError' || e?.name === 'PermissionDeniedError') break;
      }
    }

    if (!stream) {
      const e = lastError;
      if (e?.name === 'NotAllowedError' || e?.name === 'PermissionDeniedError') {
        setCameraError('Camera permission denied. Please click the camera icon in your browser address bar and allow access.');
      } else if (e?.name === 'NotReadableError' || e?.name === 'TrackStartError') {
        setCameraError('Camera is in use by another app (Zoom, Teams, etc). Close those apps and try again.');
      } else if (e?.name === 'NotFoundError' || e?.name === 'DevicesNotFoundError') {
        setCameraError('No camera found on this device.');
      } else if (e?.name === 'OverconstrainedError') {
        setCameraError('Camera does not support the requested resolution. Try switching to SD.');
      } else {
        setCameraError(`Camera error: ${e?.message || e?.name || 'Unknown error'}`);
      }
      return;
    }

    streamRef.current = stream;
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      try { await videoRef.current.play(); } catch { /* autoplay already running */ }
    }
    setCameraOn(true);
  }, [resolution]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    clearInterval(scanTimerRef.current);
    clearTimeout(scanTimerRef.current);
    cancelAnimationFrame(rafRef.current);
    setCameraOn(false);
    setIsScanning(false);
    setAnalysis(null);
  }, []);

  // ── Frame capture ─────────────────────────────────────────────────────────
  const captureFrame = useCallback((): Promise<File | null> => new Promise(resolve => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return resolve(null);
    const c = document.createElement('canvas');
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    c.getContext('2d')?.drawImage(video, 0, 0);
    c.toBlob(blob => resolve(blob ? new File([blob], `scan_${Date.now()}.jpg`, { type: 'image/jpeg' }) : null), 'image/jpeg', 0.9);
  }), []);

  // ── Analyze frame ─────────────────────────────────────────────────────────
  const analyzeFrame = useCallback(async () => {
    if (isScanning || !cameraOn) return;
    setIsScanning(true);
    try {
      const file = await captureFrame();
      if (!file) return;

      const fd = new FormData();
      fd.append('file', file);
      fd.append('mode', 'camera');
      const res = await axios.post(`${API_BASE_URL}/vision/analyze`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 15000
      });

      const data = res.data;
      const a = data.analysis;
      const newAnalysis: LiveAnalysis = {
        fen: data.fen,
        best_move: a?.best_move ?? null,
        best_move_san: a?.best_move_san ?? null,
        evaluation: a?.evaluation ?? 0,
        top_moves: a?.top_moves ?? [],
        principal_variation: a?.principal_variation ?? [],
        corners: data.corners ?? [],
        board_found: data.board_found ?? false,
        explanation: a?.explanation ?? '',
        coach_mode: a?.coach_mode ?? 'rule_based',
        depth: a?.depth ?? 0,
        mate_in: a?.mate_in ?? null,
        win_probability_white: a?.win_probability_white ?? 0.5,
      };
      setAnalysis(newAnalysis);
      setPvStep(0);
      arrowAlphaRef.current = 0;
      arrowDirectionRef.current = 1;
      setScanCount(s => s + 1);

      if (a?.best_move && data.fen) {
        onAnalysis?.(data.fen, a.best_move);
      }
    } catch { /* silently continue */ } finally {
      setIsScanning(false);
    }
  }, [isScanning, cameraOn, captureFrame, onAnalysis]);

  // ── Auto-scan timer ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!cameraOn || !autoScan) { clearInterval(scanTimerRef.current); return; }
    let cd = scanInterval;
    setCountdown(cd);
    const tick = setInterval(() => {
      cd -= 1;
      setCountdown(cd);
      if (cd <= 0) {
        cd = scanInterval;
        setCountdown(cd);
        analyzeFrame();
      }
    }, 1000);
    scanTimerRef.current = tick;
    return () => clearInterval(tick);
  }, [cameraOn, autoScan, scanInterval, analyzeFrame]);

  // ── Canvas: mirror video + draw arrows ────────────────────────────────────
  useEffect(() => {
    if (!cameraOn) return;

    const draw = () => {
      const video = videoRef.current;
      const canvas = overlayCanvasRef.current;
      if (!video || !canvas || !video.videoWidth) { rafRef.current = requestAnimationFrame(draw); return; }

      const W = video.videoWidth;
      const H = video.videoHeight;
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }

      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, W, H);

      // Only draw if we have valid analysis with corners
      if (analysis && analysis.board_found && analysis.corners.length === 4) {
        const corners = analysis.corners;

        // Draw board outline
        drawBoardOutline(ctx, corners, W, H);

        // Animated alpha for arrow
        arrowAlphaRef.current = Math.max(0, Math.min(1, arrowAlphaRef.current + arrowDirectionRef.current * 0.025));
        if (arrowAlphaRef.current >= 1) arrowDirectionRef.current = -1;
        if (arrowAlphaRef.current <= 0.4) arrowDirectionRef.current = 1;

        // Best move arrow
        const bm = analysis.best_move;
        if (bm && bm.length >= 4) {
          const from = bm.slice(0, 2);
          const to = bm.slice(2, 4);

          // Highlight from/to squares
          drawSquareHighlight(ctx, corners, from, W, H, 'rgba(16, 185, 129, 1)', 0.28);
          drawSquareHighlight(ctx, corners, to, W, H, 'rgba(99, 102, 241, 1)', 0.32);

          const [fx, fy] = squareToPx(from, corners, W, H);
          const [tx, ty] = squareToPx(to, corners, W, H);
          const sqSize = Math.min(W, H) / 10;
          drawArrowOnCanvas(ctx, fx, fy, tx, ty, '#818cf8', arrowAlphaRef.current, sqSize * 0.55);
        }

        // PV move 2 (dimmer, dashed)
        const pv = analysis.principal_variation;
        if (pv.length >= 2) {
          // We can't easily draw PV moves 2+ without tracking FEN,
          // but show a secondary dimmer hint if move detection is available
        }
      } else if (analysis && !analysis.board_found) {
        // No board – show scan indicator
        ctx.save();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.5)';
        ctx.lineWidth = 2;
        ctx.setLineDash([12, 6]);
        const m = 30;
        ctx.strokeRect(m, m, W - m * 2, H - m * 2);
        ctx.restore();
      }

      rafRef.current = requestAnimationFrame(draw);
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafRef.current);
  }, [cameraOn, analysis]);

  // ── PV step cycler ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!analysis?.principal_variation.length) return;
    const t = setInterval(() => {
      setPvStep(s => (s + 1) % Math.min(analysis.principal_variation.length, 8));
    }, 1800);
    return () => clearInterval(t);
  }, [analysis?.principal_variation]);

  // ── Eval color ────────────────────────────────────────────────────────────
  const evalColor = (e: number) => e >= 1 ? '#10b981' : e <= -1 ? '#ef4444' : '#e4e4e7';
  const evalStr = (e: number, mate: number | null) =>
    mate != null ? `M${Math.abs(mate)}` : e >= 0 ? `+${e.toFixed(2)}` : e.toFixed(2);

  return (
    <div className="flex flex-col gap-4">
      {/* ── Camera feed area ─────────────────────────────────────────────── */}
      <div className="relative w-full aspect-video bg-zinc-950 rounded-2xl overflow-hidden border border-zinc-900 shadow-2xl">

        {/* Hidden video */}
        <video
          ref={videoRef}
          autoPlay playsInline muted
          className="absolute inset-0 w-full h-full object-cover"
        />

        {/* Overlay canvas (arrows etc.) */}
        <canvas
          ref={overlayCanvasRef}
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          style={{ zIndex: 10 }}
        />

        {!cameraOn && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-zinc-950/95 z-20">
            {cameraError ? (
              <div className="flex flex-col items-center gap-3 max-w-xs text-center px-4">
                <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                  <Camera size={28} className="text-red-400" />
                </div>
                <p className="text-sm font-bold text-red-300">{cameraError}</p>
                <button
                  onClick={startCamera}
                  className="px-5 py-2 bg-indigo-600/20 border border-indigo-500/30 text-indigo-400 rounded-xl text-xs font-bold hover:bg-indigo-600/30 transition"
                >
                  Try Again
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-4">
                <div className="w-20 h-20 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center animate-pulse">
                  <Camera size={36} className="text-indigo-400" />
                </div>
                <p className="text-sm font-bold text-zinc-300">Camera Ready</p>
                <p className="text-xs text-zinc-500 max-w-xs text-center">Point at a chessboard and BoardMind AI will detect pieces and show the best move arrow live.</p>
                <button
                  id="start-camera-btn"
                  onClick={startCamera}
                  className="px-6 py-3 btn-primary rounded-xl text-sm font-bold flex items-center gap-2"
                >
                  <Camera size={15} />Start Live Analysis
                </button>
              </div>
            )}
          </div>
        )}

        {/* ── HUD overlays ──────────────────────────────────────────────── */}
        {cameraOn && (
          <>
            {/* Top-left: LIVE badge + scan counter */}
            <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
              <div className="flex items-center gap-1.5 bg-red-600/90 text-white text-[9px] font-black px-2.5 py-1 rounded-full shadow-lg">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                LIVE
              </div>
              <div className="bg-zinc-950/70 backdrop-blur-md text-zinc-400 text-[9px] font-bold px-2.5 py-1 rounded-full border border-zinc-800">
                #{scanCount} scan{scanCount !== 1 ? 's' : ''}
              </div>
            </div>

            {/* Top-right: eval badge */}
            {analysis && (
              <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-2">
                <div
                  className="bg-zinc-950/80 backdrop-blur-md border border-zinc-800 px-3 py-1.5 rounded-xl text-center shadow"
                  style={{ borderColor: analysis.evaluation >= 0.5 ? 'rgba(16,185,129,0.3)' : analysis.evaluation <= -0.5 ? 'rgba(239,68,68,0.3)' : 'rgba(63,63,70,0.6)' }}
                >
                  <div className="text-[8px] text-zinc-500 font-bold uppercase tracking-wider">Eval</div>
                  <div className="text-base font-black leading-none" style={{ color: evalColor(analysis.evaluation) }}>
                    {evalStr(analysis.evaluation, analysis.mate_in)}
                  </div>
                </div>
                <div className="bg-zinc-950/80 backdrop-blur-md border border-zinc-800 px-3 py-1.5 rounded-xl text-center shadow">
                  <div className="text-[8px] text-zinc-500 font-bold uppercase tracking-wider">W%</div>
                  <div className="text-xs font-black text-white">{Math.round(analysis.win_probability_white * 100)}%</div>
                </div>
              </div>
            )}

            {/* Center: board not found warning */}
            {analysis && !analysis.board_found && (
              <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex justify-center z-20 pointer-events-none">
                <div className="bg-amber-500/20 backdrop-blur-md border border-amber-500/30 text-amber-400 text-xs font-bold px-4 py-2 rounded-xl flex items-center gap-2 shadow">
                  <Target size={13} />
                  Move closer – aligning board…
                </div>
              </div>
            )}

            {/* Bottom-left: best move label */}
            {analysis?.best_move && analysis.board_found && (
              <div className="absolute bottom-3 left-3 z-20">
                <div className="bg-zinc-950/85 backdrop-blur-md border border-indigo-500/30 rounded-xl px-3 py-2 shadow-xl">
                  <div className="text-[8px] text-zinc-500 font-bold uppercase tracking-wider">Best Move</div>
                  <div className="text-xl font-black text-indigo-300 leading-none mt-0.5">
                    {analysis.best_move_san || analysis.best_move}
                  </div>
                  <div className="text-[9px] text-zinc-600 font-mono mt-0.5">{analysis.best_move}</div>
                </div>
              </div>
            )}

            {/* Bottom-right: scanning indicator or countdown */}
            <div className="absolute bottom-3 right-3 z-20">
              {isScanning ? (
                <div className="bg-indigo-600/90 backdrop-blur-md text-white text-[9px] font-black px-3 py-2 rounded-xl flex items-center gap-1.5 shadow animate-pulse">
                  <div className="w-2.5 h-2.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                  Analyzing…
                </div>
              ) : autoScan ? (
                <div className="bg-zinc-950/80 backdrop-blur-md border border-zinc-800 text-zinc-400 text-[9px] font-bold px-3 py-2 rounded-xl flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  Next scan: {countdown}s
                </div>
              ) : null}
            </div>

            {/* Scan grid overlay */}
            {!analysis?.board_found && (
              <div className="absolute inset-0 camera-overlay-grid pointer-events-none z-[5]" />
            )}

            {/* Alignment guide */}
            {!analysis?.board_found && (
              <div className="absolute inset-x-8 inset-y-8 border-2 border-dashed border-indigo-500/30 rounded-2xl pointer-events-none z-[5] flex items-center justify-center">
                <span className="text-[8px] uppercase font-black text-indigo-400/70 tracking-widest">Center Board in Frame</span>
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Controls bar ──────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex gap-2">
          {!cameraOn ? (
            <button id="live-start-btn" onClick={startCamera}
              className="btn-primary flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold">
              <Play size={13} />Start Camera
            </button>
          ) : (
            <button id="live-stop-btn" onClick={stopCamera}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-800 transition">
              <Pause size={13} />Stop
            </button>
          )}
          <button id="live-scan-btn" onClick={analyzeFrame} disabled={!cameraOn || isScanning}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-indigo-600/20 border border-indigo-500/30 text-indigo-400 hover:bg-indigo-600/30 transition disabled:opacity-40">
            <Zap size={13} />Scan Now
          </button>
        </div>

        <div className="flex items-center gap-3">
          {/* Auto-scan toggle */}
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-zinc-500 uppercase">Auto</span>
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" className="sr-only peer" checked={autoScan}
                onChange={e => setAutoScan(e.target.checked)} />
              <div className="w-8 h-4 bg-zinc-800 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-zinc-400 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-indigo-600 peer-checked:after:bg-white" />
            </label>
          </div>

          {/* Interval selector */}
          <select value={scanInterval} onChange={e => setScanInterval(Number(e.target.value))}
            className="bg-zinc-950 border border-zinc-900 text-zinc-400 text-[10px] px-2 py-1.5 rounded-lg outline-none">
            {[1, 2, 3, 5, 8].map(s => <option key={s} value={s}>{s}s</option>)}
          </select>

          {/* Resolution */}
          <select value={resolution} onChange={e => { setResolution(e.target.value as any); if (cameraOn) { stopCamera(); setTimeout(startCamera, 300); } }}
            className="bg-zinc-950 border border-zinc-900 text-zinc-400 text-[10px] px-2 py-1.5 rounded-lg outline-none">
            <option value="sd">SD 640×480</option>
            <option value="hd">HD 1280×720</option>
            <option value="fhd">FHD 1920×1080</option>
          </select>
        </div>
      </div>

      {/* ── Principal Variation Strip ─────────────────────────────────────── */}
      {analysis && (analysis.principal_variation?.length > 0 || analysis.best_move) && (
        <div className="glass-card p-4 flex flex-col gap-3 animate-slide-up">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg gradient-brand flex items-center justify-center">
                <Brain size={12} className="text-white" />
              </div>
              <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">
                Live Analysis · Depth {analysis.depth || '—'} · <span className="text-indigo-400">Engine best line</span>
              </span>
            </div>
            <span className="text-[9px] text-zinc-600 font-bold">{analysis.board_found ? '✓ Board detected' : '⚠ Estimating'}</span>
          </div>

          {/* Move strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 select-none">
            {/* Best move chip */}
            {analysis.best_move && (
              <div className="flex items-center gap-1.5 shrink-0">
                <div className="bg-indigo-600/20 border border-indigo-500/30 rounded-xl px-3 py-2 flex flex-col items-center min-w-[52px]"
                  style={{ boxShadow: '0 0 12px rgba(99,102,241,0.2)' }}>
                  <span className="text-[7px] text-indigo-400 font-bold uppercase tracking-widest">Best</span>
                  <span className="text-sm font-extrabold text-white leading-none mt-0.5">
                    {analysis.best_move_san || analysis.best_move}
                  </span>
                  <span className="text-[7px] font-bold mt-0.5" style={{ color: evalColor(analysis.evaluation) }}>
                    {evalStr(analysis.evaluation, analysis.mate_in)}
                  </span>
                </div>
                {analysis.principal_variation.length > 1 && (
                  <ChevronRight size={12} className="text-zinc-700 shrink-0" />
                )}
              </div>
            )}

            {/* PV continuation */}
            {analysis.principal_variation.slice(1).map((move, i) => {
              const isActive = i === pvStep - 1;
              const isPast = i < pvStep - 1;
              return (
                <div key={i} className="flex items-center gap-1.5 shrink-0">
                  <div className={`rounded-xl px-2.5 py-2 flex flex-col items-center min-w-[44px] border transition-all duration-300 ${
                    isActive
                      ? 'bg-emerald-500/10 border-emerald-500/30 scale-105'
                      : isPast
                        ? 'bg-zinc-950/40 border-zinc-900 opacity-40'
                        : 'bg-zinc-950/60 border-zinc-900/60'
                  }`}>
                    <span className="text-[7px] font-bold uppercase tracking-widest" style={{ color: isActive ? '#10b981' : '#52525b' }}>
                      #{i + 2}
                    </span>
                    <span className={`text-xs font-extrabold leading-none mt-0.5 ${isActive ? 'text-emerald-300' : 'text-zinc-400'}`}>
                      {move}
                    </span>
                  </div>
                  {i < analysis.principal_variation.length - 2 && (
                    <ChevronRight size={10} className="text-zinc-800 shrink-0" />
                  )}
                </div>
              );
            })}
          </div>

          {/* Coach explanation */}
          {analysis.explanation && (
            <div className="bg-zinc-950/60 border border-zinc-900 rounded-xl px-3.5 py-2.5 flex gap-2.5 items-start">
              <Brain size={13} className="text-indigo-400 shrink-0 mt-0.5" />
              <p className="text-[11px] text-zinc-400 leading-relaxed">{analysis.explanation}</p>
              <span className={`shrink-0 text-[8px] px-1.5 py-0.5 rounded-full border font-bold uppercase ${
                analysis.coach_mode.startsWith('premium') ? 'text-amber-400 border-amber-500/20 bg-amber-500/8' : 'text-zinc-600 border-zinc-800'
              }`}>
                {analysis.coach_mode === 'premium_openai' ? '✦ GPT' : analysis.coach_mode === 'premium_gemini' ? '✦ Gemini' : 'AI'}
              </span>
            </div>
          )}

          {/* Top moves mini bar */}
          {analysis.top_moves.length > 0 && (
            <div className="flex gap-2 flex-wrap">
              {analysis.top_moves.slice(0, 5).map((m, i) => (
                <div key={i} className={`flex items-center gap-1.5 bg-zinc-950/80 border rounded-lg px-2.5 py-1.5 text-[9px] font-bold transition ${
                  i === 0 ? 'border-indigo-500/20 text-indigo-300' : 'border-zinc-900 text-zinc-500'
                }`}>
                  <span className="text-zinc-600">#{i + 1}</span>
                  <span className="font-mono text-xs font-black">{m.move_san || m.move}</span>
                  <span style={{ color: m.score >= 0 ? '#10b981' : '#ef4444' }}>
                    {m.score >= 0 ? `+${m.score.toFixed(2)}` : m.score.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
