// Shared TypeScript interfaces for BoardMind AI

export interface TopMove {
  move: string;
  move_san?: string;
  score: number;
  mate_in?: number | null;
}

export interface OpeningInfo {
  name: string;
  eco: string;
  description: string;
  moves_matched: number;
  move_sequence: string;
}

export interface HeatmapCell {
  square: string;
  white_attacks: number;
  black_attacks: number;
  total_attacks: number;
}

export interface SquareConfidence {
  square: string;
  piece: string | null;
  confidence: number;
}

export interface FrameQuality {
  blur_score: number;
  brightness: number;
  contrast: number;
  is_sharp: boolean;
  is_bright: boolean;
  quality_level: 'excellent' | 'acceptable' | 'blurry' | 'dark' | 'overexposed' | 'low_contrast';
  guidance: string;
}

export interface EngineAnalysis {
  valid: boolean;
  best_move: string | null;
  best_move_san?: string | null;
  evaluation: number;
  win_probability_white: number;
  win_probability_black: number;
  mate_in: number | null;
  explanation: string;
  coach_mode: 'rule_based' | 'premium_openai' | 'premium_gemini';
  premium_coach_available: boolean;
  top_moves: TopMove[];
  principal_variation: string[];
  depth: number;
  nodes: number;
  time_ms: number;
  engine_version: string;
  material_state: string;
  white_material?: number;
  black_material?: number;
  king_condition: string;
  active_threats: string;
  heatmap: HeatmapCell[];
  opening?: OpeningInfo;
  error?: string;
}

export interface MoveDetection {
  move_detected: boolean;
  detected_move: string | null;
  detected_move_san: string | null;
  is_legal: boolean;
  error: string | null;
  is_capture?: boolean;
  is_castling?: boolean;
  is_promotion?: boolean;
}

export interface AnalysisResult {
  fen: string;
  board_found?: boolean;
  corners?: number[][];
  quality?: FrameQuality;
  square_confidence?: SquareConfidence[];
  analysis: EngineAnalysis;
  move_detection?: MoveDetection;
  detector_warning?: string | null;
  scan_id?: number | null;
  // FEN validation results from backend
  fen_valid?: boolean;
  fen_error?: string | null;
  debug?: {
    board_orientation?: string;
    raw_grid?: string[][];
  };
}

export interface ScanHistoryItem {
  id: number;
  fen: string;
  best_move: string | null;
  evaluation: number | null;
  mode: string;
  created_at: string | null;
  // Formatted by frontend
  date?: string;
  time?: string;
  eval?: string;
}

export interface SavedPosition {
  id: number;
  name: string;
  fen: string;
  evaluation: number;
  best_move: string;
  date: string;
  notes?: string;
}

export type ActiveMenu = 'Scan' | 'Library' | 'History' | 'Coach' | 'Games' | 'Settings' | 'Profile';
export type ActiveTab = 'upload' | 'camera';
export type BottomTab = 'position' | 'fen' | 'pgn' | 'threats' | 'opening' | 'history' | 'eval-graph' | 'debug';

export interface CoachTip {
  type: 'warning' | 'urgent' | 'info' | 'success';
  title: string;
  text: string;
}
