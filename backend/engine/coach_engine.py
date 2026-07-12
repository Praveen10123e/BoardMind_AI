"""
BoardMind AI – Hybrid AI Coach Engine
======================================
Default Mode : Rule-based explanations that work 100% offline.
Premium Mode : Richer LLM explanations via OpenAI or Gemini API keys.
              Falls back to rule-based silently if no key is configured.
"""

import os
import chess
from typing import Optional


# ─── Piece helpers ────────────────────────────────────────────────────────────

PIECE_NAMES = {
    chess.PAWN: "pawn",
    chess.KNIGHT: "knight",
    chess.BISHOP: "bishop",
    chess.ROOK: "rook",
    chess.QUEEN: "queen",
    chess.KING: "king",
}

CENTER_SQUARES = {chess.E4, chess.D4, chess.E5, chess.D5}
EXTENDED_CENTER = {chess.C3, chess.D3, chess.E3, chess.F3,
                   chess.C4, chess.D4, chess.E4, chess.F4,
                   chess.C5, chess.D5, chess.E5, chess.F5,
                   chess.C6, chess.D6, chess.E6, chess.F6}

KINGSIDE_SQUARES = {chess.F1, chess.G1, chess.H1, chess.F8, chess.G8, chess.H8,
                    chess.F2, chess.G2, chess.H2, chess.F7, chess.G7, chess.H7}


def _piece_value(piece_type: int) -> int:
    return {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3,
            chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 0}.get(piece_type, 0)


def _square_file_letter(sq: int) -> str:
    return chess.square_name(sq)[0]


# ─── Rule-based explanation engine ───────────────────────────────────────────

def _rule_based_explanation(move: chess.Move, board: chess.Board) -> str:
    """
    Generates a concise, accurate tactical explanation for a chess move.
    Uses pattern recognition: captures, checks, center control, development, etc.
    """
    reasons: list[str] = []
    piece = board.piece_at(move.from_square)
    if not piece:
        return f"The move {move.uci()} is played."

    piece_name = PIECE_NAMES[piece.piece_type]
    to_name = chess.square_name(move.to_square)
    from_name = chess.square_name(move.from_square)

    # ── Check / checkmate ──────────────────────────────────────────────────
    if board.gives_check(move):
        board_copy = board.copy()
        board_copy.push(move)
        if board_copy.is_checkmate():
            return f"Checkmate! The {piece_name} on {to_name} delivers the final blow."
        legal_after = list(board_copy.legal_moves)
        if len(legal_after) <= 3:
            reasons.append("delivers check while severly limiting the king's escape routes")
        else:
            reasons.append("puts the opponent's king in check")

    # ── Capture ───────────────────────────────────────────────────────────
    if board.is_capture(move):
        target = board.piece_at(move.to_square)
        if target:
            target_name = PIECE_NAMES[target.piece_type]
            target_val = _piece_value(target.piece_type)
            mover_val = _piece_value(piece.piece_type)
            if target_val > mover_val:
                reasons.append(f"wins material by capturing the {target_name} on {to_name}")
            elif target_val == mover_val:
                reasons.append(f"exchanges pieces, capturing the {target_name} on {to_name}")
            else:
                reasons.append(f"captures the {target_name} on {to_name}")

    # ── Promotion ─────────────────────────────────────────────────────────
    if move.promotion:
        promo_name = PIECE_NAMES.get(move.promotion, "piece")
        reasons.append(f"promotes the pawn to a {promo_name}, gaining a powerful piece")

    # ── Center control ────────────────────────────────────────────────────
    if move.to_square in CENTER_SQUARES:
        reasons.append("directly occupies and controls the center")
    elif move.to_square in EXTENDED_CENTER:
        reasons.append("controls key central squares from a distance")

    # ── Development ───────────────────────────────────────────────────────
    rank = chess.square_rank(move.from_square)
    home_rank = 0 if piece.color == chess.WHITE else 7
    if rank == home_rank and piece.piece_type in (chess.KNIGHT, chess.BISHOP):
        reasons.append(f"develops the {piece_name}, improving piece activity")

    # ── Castling ──────────────────────────────────────────────────────────
    if board.is_castling(move):
        side = "kingside" if chess.square_file(move.to_square) > chess.square_file(move.from_square) else "queenside"
        reasons.append(f"castles {side}, connecting the rooks and improving king safety")

    # ── King safety (pawn shield, moving king away from open file) ────────
    if piece.piece_type == chess.KING and not board.is_castling(move):
        reasons.append("moves the king to a safer square")

    # ── Open file for rook ────────────────────────────────────────────────
    if piece.piece_type == chess.ROOK:
        file_sq = chess.square_file(move.to_square)
        open_file = all(
            board.piece_at(chess.square(file_sq, r)) is None or
            board.piece_at(chess.square(file_sq, r)) == piece
            for r in range(8)
        )
        if open_file:
            reasons.append(f"places the rook on the open {_square_file_letter(move.to_square)}-file")

    # ── Discovered attack ─────────────────────────────────────────────────
    board_copy = board.copy()
    board_copy.push(move)
    for sq in chess.SQUARES:
        attacker = board_copy.piece_at(sq)
        if attacker and attacker.color == piece.color and sq != move.to_square:
            attacks = board_copy.attacks(sq)
            for target_sq in attacks:
                t = board_copy.piece_at(target_sq)
                if t and t.color != piece.color and t.piece_type != chess.KING:
                    if not board.is_attacked_by(piece.color, target_sq):
                        reasons.append("creates a discovered attack")
                        break

    # ── Pawn structure ────────────────────────────────────────────────────
    if piece.piece_type == chess.PAWN:
        if not reasons:
            rank_to = chess.square_rank(move.to_square)
            promo_rank = 6 if piece.color == chess.WHITE else 1
            if rank_to >= promo_rank:
                reasons.append("advances the pawn toward promotion")
            else:
                reasons.append("advances the pawn, gaining space")

    # ── Fallback ──────────────────────────────────────────────────────────
    if not reasons:
        reasons.append(f"repositions the {piece_name} to a more active square on {to_name}")

    # Build final sentence
    base = f"Moving the {piece_name} from {from_name} to {to_name}"
    joined = "; ".join(reasons)
    return f"{base} — {joined}."


# ─── LLM-based explanation (optional premium mode) ────────────────────────────

def _llm_explanation_openai(move: chess.Move, board: chess.Board, fen: str) -> Optional[str]:
    """Calls OpenAI API for a rich natural language explanation."""
    try:
        import openai
        client = openai.OpenAI(api_key=os.environ["OPENAI_API_KEY"])
        move_san = board.san(move)
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are BoardMind AI, a world-class chess coach. "
                        "Explain the given chess move in 2-3 sentences. "
                        "Focus on tactical and strategic reasoning: center control, piece activity, king safety, material, threats. "
                        "Be precise and educational."
                    )
                },
                {
                    "role": "user",
                    "content": f"FEN: {fen}\nBest move: {move_san} ({move.uci()})\nExplain why this is the best move."
                }
            ],
            max_tokens=150,
            temperature=0.4
        )
        return response.choices[0].message.content.strip()
    except Exception:
        return None


def _llm_explanation_gemini(move: chess.Move, board: chess.Board, fen: str) -> Optional[str]:
    """Calls Google Gemini API for a rich natural language explanation."""
    try:
        import google.generativeai as genai
        genai.configure(api_key=os.environ["GEMINI_API_KEY"])
        model = genai.GenerativeModel("gemini-1.5-flash")
        move_san = board.san(move)
        prompt = (
            f"You are BoardMind AI, a world-class chess coach. "
            f"The current position FEN is: {fen}\n"
            f"The best move is: {move_san} ({move.uci()})\n"
            f"Explain in 2-3 clear sentences why this is the best move, covering tactical and strategic reasons."
        )
        response = model.generate_content(prompt)
        return response.text.strip()
    except Exception:
        return None


# ─── Public API ──────────────────────────────────────────────────────────────

def generate_move_explanation(move: chess.Move, board: chess.Board, fen: str) -> dict:
    """
    Main entry point for the AI Coach.
    Returns:
      - explanation: str – natural language explanation
      - mode: str – 'premium_openai' | 'premium_gemini' | 'rule_based'
      - premium_available: bool
    """
    rule_explanation = _rule_based_explanation(move, board)

    # Try premium LLM modes if API keys are present
    premium_explanation: Optional[str] = None
    mode = "rule_based"

    openai_key = os.environ.get("OPENAI_API_KEY", "").strip()
    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()

    if openai_key:
        premium_explanation = _llm_explanation_openai(move, board, fen)
        if premium_explanation:
            mode = "premium_openai"

    if not premium_explanation and gemini_key:
        premium_explanation = _llm_explanation_gemini(move, board, fen)
        if premium_explanation:
            mode = "premium_gemini"

    final_explanation = premium_explanation or rule_explanation

    return {
        "explanation": final_explanation,
        "mode": mode,
        "premium_available": bool(openai_key or gemini_key),
        "rule_based_explanation": rule_explanation
    }


def get_position_coaching(board: chess.Board) -> list[dict]:
    """
    Returns a list of coaching tips for the current position.
    Identifies: hanging pieces, uncastled kings, open files, etc.
    """
    tips: list[dict] = []
    color = board.turn

    # ── Hanging pieces ────────────────────────────────────────────────────
    for sq in chess.SQUARES:
        piece = board.piece_at(sq)
        if piece and piece.color == color and piece.piece_type != chess.KING:
            if board.is_attacked_by(not color, sq) and not board.is_attacked_by(color, sq):
                tips.append({
                    "type": "warning",
                    "title": "Hanging Piece",
                    "text": f"Your {PIECE_NAMES[piece.piece_type]} on {chess.square_name(sq)} is undefended and under attack!"
                })

    # ── King safety ───────────────────────────────────────────────────────
    king_sq = board.king(color)
    if king_sq is not None:
        if not board.has_castling_rights(color) and not board.is_castling_legal(color if color else color):
            pass  # Already castled or rights gone
        if board.is_check():
            tips.append({
                "type": "urgent",
                "title": "King in Check!",
                "text": "Your king is currently in check. You must resolve this immediately."
            })

    # ── Development ───────────────────────────────────────────────────────
    home_rank = 0 if color == chess.WHITE else 7
    undeveloped = 0
    for sq in chess.SQUARES:
        piece = board.piece_at(sq)
        if piece and piece.color == color and piece.piece_type in (chess.KNIGHT, chess.BISHOP):
            if chess.square_rank(sq) == home_rank:
                undeveloped += 1

    if undeveloped >= 2:
        tips.append({
            "type": "info",
            "title": "Develop Your Pieces",
            "text": f"You have {undeveloped} minor piece(s) still on their starting squares. Develop them to control the center!"
        })

    # ── Center control ────────────────────────────────────────────────────
    center_controlled = sum(1 for sq in CENTER_SQUARES if board.is_attacked_by(color, sq))
    if center_controlled < 2:
        tips.append({
            "type": "info",
            "title": "Control the Center",
            "text": "You control fewer than 2 central squares. Try to place pawns or pieces in the center."
        })

    if not tips:
        tips.append({
            "type": "success",
            "title": "Solid Position",
            "text": "No immediate tactical issues detected. Focus on improving piece coordination and long-term plans."
        })

    return tips
