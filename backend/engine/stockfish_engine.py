import os
import math
import chess
import chess.engine

from engine.opening_db import lookup_opening
from engine.coach_engine import generate_move_explanation


def _sigmoid_win_probability(centipawns: float) -> float:
    """Converts centipawn evaluation to win probability for white (0.0-1.0)."""
    return 1 / (1 + math.exp(-0.00368208 * centipawns))


class ChessAnalyzer:
    def __init__(self):
        stockfish_path = os.environ.get(
            "STOCKFISH_PATH",
            os.path.join(os.path.dirname(__file__), '..', 'stockfish', 'stockfish-windows-x86-64.exe')
        )
        # Normalise path
        self.stockfish_path = os.path.normpath(stockfish_path)
        self.engine_available = os.path.exists(self.stockfish_path)
        self.engine_version: str = "Unknown"

        if self.engine_available:
            try:
                with chess.engine.SimpleEngine.popen_uci(self.stockfish_path) as eng:
                    self.engine_version = eng.id.get("name", "Stockfish")
                print(f"\n[OK] Stockfish Loaded")
                print(f"  Version   : {self.engine_version}")
                print(f"  Path      : {self.stockfish_path}\n")
            except Exception as e:
                import traceback
                print(f"\n[WARN] Stockfish found at path but failed to open during version check: {e}")
                traceback.print_exc()
                # Do not set self.engine_available = False here, it might be a temporary reload lock.
        else:
            print(f"\n[WARN] Stockfish not found at: {self.stockfish_path}")
            print("   Run: python download_stockfish.py  to download the engine.\n")

    # ── Board Validation ─────────────────────────────────────────────────────

    def validate_fen(self, fen: str) -> tuple[bool, str, chess.Board | None]:
        try:
            board = chess.Board(fen)
            is_valid = board.is_valid()
            msg = "Valid position." if is_valid else (
                "Invalid position: " + board.status().name.replace('_', ' ').capitalize()
            )
            return is_valid, msg, board
        except ValueError:
            return False, "Malformed FEN string.", None

    # ── Board Metrics ────────────────────────────────────────────────────────

    def _get_board_metrics(self, board: chess.Board) -> dict:
        piece_values = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3,
                        chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 0}
        white_material = sum(
            piece_values.get(p.piece_type, 0)
            for sq in chess.SQUARES
            if (p := board.piece_at(sq)) and p.color == chess.WHITE
        )
        black_material = sum(
            piece_values.get(p.piece_type, 0)
            for sq in chess.SQUARES
            if (p := board.piece_at(sq)) and p.color == chess.BLACK
        )

        if white_material == black_material:
            material_state = "Equal"
        elif white_material > black_material:
            material_state = f"White +{white_material - black_material}"
        else:
            material_state = f"Black +{black_material - white_material}"

        if board.is_checkmate():
            king_condition, active_threats = "Checkmate", "Mate in 0"
        elif board.is_stalemate():
            king_condition, active_threats = "Stalemate", "Draw by Stalemate"
        elif board.is_check():
            king_condition, active_threats = "In Check", "King threatened"
        else:
            king_condition, active_threats = "Safe", "None"

        # Attack heatmap (row-major, rank 8 → rank 1)
        heatmap = []
        for row in range(8):
            for col in range(8):
                sq = (7 - row) * 8 + col
                wa = len(board.attackers(chess.WHITE, sq))
                ba = len(board.attackers(chess.BLACK, sq))
                heatmap.append({
                    "square": chess.square_name(sq),
                    "white_attacks": wa,
                    "black_attacks": ba,
                    "total_attacks": wa + ba
                })

        # Opening name (from game history if available)
        history_san = [board.san(m) for m in board.move_stack] if board.move_stack else []
        opening = lookup_opening(history_san)

        return {
            "material_state": material_state,
            "white_material": white_material,
            "black_material": black_material,
            "king_condition": king_condition,
            "active_threats": active_threats,
            "heatmap": heatmap,
            "opening": opening,
        }

    # ── Main Analysis ─────────────────────────────────────────────────────────

    def analyze_position(self, fen: str, time_limit: float = 0.5, depth: int = 22) -> dict:
        """
        Analyzes a FEN position using Stockfish.
        Returns best move, top 5 lines, evaluation, win probability, PV, depth, nodes, time.
        """
        is_valid, msg, board = self.validate_fen(fen)
        if not is_valid:
            return {"error": msg, "valid": False}

        metrics = self._get_board_metrics(board)

        # ── Fallback: no Stockfish available ─────────────────────────────
        if not self.engine_available:
            legal_moves = list(board.legal_moves)
            best_move_uci = legal_moves[0].uci() if legal_moves else "None"
            best_move_obj = legal_moves[0] if legal_moves else None
            coach = {}
            if best_move_obj:
                coach = generate_move_explanation(best_move_obj, board, fen)
            return {
                "valid": True,
                "best_move": best_move_uci,
                "evaluation": 0.0,
                "win_probability_white": 0.5,
                "win_probability_black": 0.5,
                "mate_in": None,
                "explanation": coach.get("explanation", f"Fallback move: {best_move_uci} (Stockfish engine not available)."),
                "coach_mode": coach.get("mode", "rule_based"),
                "premium_coach_available": coach.get("premium_available", False),
                "top_moves": [{"move": best_move_uci, "score": 0.0}] if legal_moves else [],
                "principal_variation": [],
                "depth": 0,
                "nodes": 0,
                "time_ms": 0,
                "engine_version": "N/A (not installed)",
                **metrics
            }

        # ── Full Stockfish Analysis ───────────────────────────────────────
        try:
            with chess.engine.SimpleEngine.popen_uci(self.stockfish_path) as engine:
                limit = chess.engine.Limit(time=time_limit, depth=depth)
                info_list = engine.analyse(board, limit, multipv=5)

                top_moves: list[dict] = []
                best_move_obj: chess.Move | None = None
                best_score_cp: float = 0.0
                mate_in: int | None = None
                principal_variation: list[str] = []
                actual_depth = 0
                actual_nodes = 0
                actual_time_ms = 0

                for i, info in enumerate(info_list):
                    pv = info.get("pv", [])
                    if not pv:
                        continue

                    move = pv[0]
                    score_obj = info.get("score")
                    score_cp = 0.0
                    m_in = None

                    if score_obj:
                        score_white = score_obj.white()
                        if score_white.is_mate():
                            m_in = score_white.mate()
                            # Assign large ± cp equivalent for mate
                            score_cp = (10000 - abs(m_in) * 10) * (1 if m_in > 0 else -1)
                        else:
                            score_cp = (score_white.score() or 0) / 100.0

                    if i == 0:
                        best_move_obj = move
                        best_score_cp = score_cp
                        mate_in = m_in
                        actual_depth = info.get("depth", 0)
                        actual_nodes = info.get("nodes", 0)
                        actual_time_ms = info.get("time", 0)
                        if actual_time_ms and isinstance(actual_time_ms, float):
                            actual_time_ms = int(actual_time_ms * 1000)
                        # Principal variation (SAN notation)
                        board_copy = board.copy()
                        for pv_move in pv[:8]:
                            try:
                                principal_variation.append(board_copy.san(pv_move))
                                board_copy.push(pv_move)
                            except Exception:
                                break

                    top_moves.append({
                        "move": move.uci(),
                        "move_san": board.san(move),
                        "score": round(score_cp, 2),
                        "mate_in": m_in,
                    })

                # Win probability
                win_prob_white = _sigmoid_win_probability(best_score_cp * 100)
                win_prob_black = 1 - win_prob_white

                # Coach explanation
                coach = {}
                if best_move_obj:
                    coach = generate_move_explanation(best_move_obj, board, fen)

                return {
                    "valid": True,
                    "best_move": best_move_obj.uci() if best_move_obj else None,
                    "best_move_san": board.san(best_move_obj) if best_move_obj else None,
                    "evaluation": round(best_score_cp, 2),
                    "win_probability_white": round(win_prob_white, 3),
                    "win_probability_black": round(win_prob_black, 3),
                    "mate_in": mate_in,
                    "explanation": coach.get("explanation", ""),
                    "coach_mode": coach.get("mode", "rule_based"),
                    "premium_coach_available": coach.get("premium_available", False),
                    "top_moves": top_moves,
                    "principal_variation": principal_variation,
                    "depth": actual_depth,
                    "nodes": actual_nodes,
                    "time_ms": actual_time_ms,
                    "engine_version": self.engine_version,
                    **metrics
                }

        except Exception as e:
            return {"error": str(e), "valid": False}

    def get_status(self) -> dict:
        return {
            "available": self.engine_available,
            "version": self.engine_version,
            "path": self.stockfish_path,
            "exists": os.path.exists(self.stockfish_path)
        }
