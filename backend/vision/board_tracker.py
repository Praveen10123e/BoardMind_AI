"""
BoardMind AI – Stateful Board Tracker
Detects physical piece movements by comparing consecutive FEN states.
"""

import chess
from typing import Optional


class BoardTracker:
    """
    Tracks chessboard state across multiple scans to detect player moves.
    """

    def __init__(self):
        self._previous_fen: Optional[str] = None
        self._current_fen: Optional[str] = None
        self._move_history: list[str] = []
        self._pending_fen: Optional[str] = None
        self._pending_count: int = 0

    def update(self, new_fen: str) -> dict:
        """
        Updates tracker with a new FEN scan.
        Returns move detection result.
        """
        result = {
            "move_detected": False,
            "detected_move": None,
            "detected_move_san": None,
            "is_legal": False,
            "error": None,
            "previous_fen": self._current_fen,
            "new_fen": new_fen,
            "true_fen": self._current_fen or new_fen,
        }

        if self._current_fen is None:
            self._current_fen = new_fen
            result["true_fen"] = new_fen
            return result

        # Check if the piece placements are identical
        try:
            curr_board = chess.Board(self._current_fen).board_fen()
            new_board = chess.Board(new_fen).board_fen()
        except ValueError:
            curr_board = self._current_fen.split()[0]
            new_board = new_fen.split()[0]

        if curr_board == new_board:
            # No change in piece placement
            result["true_fen"] = self._current_fen
            return result

        # Detect what changed between the two positions
        detected = self._detect_move(self._current_fen, new_fen)
        result.update(detected)

        if detected.get("is_legal"):
            self._previous_fen = self._current_fen
            self._current_fen = detected["true_fen"]
            result["true_fen"] = self._current_fen
            if detected.get("detected_move"):
                self._move_history.append(detected["detected_move"])
            
            # Reset pending state on successful move
            self._pending_fen = None
            self._pending_count = 0
        else:
            # If the change is illegal/noise, don't reset immediately.
            # Require the same illegal board state for 2 consecutive updates to trigger a reset/custom setup.
            if self._pending_fen and self._pending_fen.split()[0] == new_fen.split()[0]:
                self._pending_count += 1
            else:
                self._pending_fen = new_fen
                self._pending_count = 1
                
            if self._pending_count >= 4:
                # Board is stable but illegal from previous state -> Board was reset/custom setup
                self._current_fen = new_fen
                result["true_fen"] = new_fen
                self._pending_fen = None
                self._pending_count = 0
                self._move_history = []  # clear history since it's a reset
            else:
                # Ignore noise, return old state
                result["true_fen"] = self._current_fen

        return result

    def _detect_move(self, from_fen: str, to_fen: str) -> dict:
        """
        Compares two FEN strings to determine what single move was made.
        """
        try:
            board_from = chess.Board(from_fen)
            board_to = chess.Board(to_fen)
        except ValueError as e:
            return {"error": f"Invalid FEN: {e}", "move_detected": False, "is_legal": False}

        # Try every legal move from the 'from' position
        for move in board_from.legal_moves:
            board_copy = board_from.copy()
            board_copy.push(move)

            # Compare piece placements (ignore move counters)
            if board_copy.board_fen() == board_to.board_fen():
                return {
                    "move_detected": True,
                    "detected_move": move.uci(),
                    "detected_move_san": board_from.san(move),
                    "is_legal": True,
                    "error": None,
                    "is_capture": board_from.is_capture(move),
                    "is_castling": board_from.is_castling(move),
                    "is_promotion": bool(move.promotion),
                    "true_fen": board_copy.fen(),
                }

        # If no legal move matched, it could be noise or an illegal move attempt
        changed_squares = self._find_changed_squares(board_from, board_to)
        return {
            "move_detected": len(changed_squares) > 0,
            "detected_move": None,
            "detected_move_san": None,
            "is_legal": False,
            "error": "Could not match detected board change to a legal move. Possible noise or illegal move.",
            "changed_squares": changed_squares,
        }

    @staticmethod
    def _find_changed_squares(board_a: chess.Board, board_b: chess.Board) -> list[str]:
        changed = []
        for sq in chess.SQUARES:
            if board_a.piece_at(sq) != board_b.piece_at(sq):
                changed.append(chess.square_name(sq))
        return changed

    def reset(self, fen: Optional[str] = None):
        """Reset the tracker to a new starting position."""
        self._previous_fen = None
        self._current_fen = fen
        self._move_history = []
        self._pending_fen = None
        self._pending_count = 0

    @property
    def current_fen(self) -> Optional[str]:
        return self._current_fen

    @property
    def move_history(self) -> list[str]:
        return list(self._move_history)
