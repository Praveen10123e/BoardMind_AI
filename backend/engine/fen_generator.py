"""
BoardMind AI – FEN Generator
Maps YOLO detections on a warped chessboard image to a complete FEN string.
Returns per-square confidence scores alongside the FEN.
"""

import logging
import chess

logger = logging.getLogger("boardmind.fen")

# Map class labels → FEN characters (supports both dash and underscore naming)
CLASS_TO_FEN: dict[str, str] = {
    "white-king": "K", "white-queen": "Q", "white-rook": "R",
    "white-bishop": "B", "white-knight": "N", "white-pawn": "P",
    "black-king": "k", "black-queen": "q", "black-rook": "r",
    "black-bishop": "b", "black-knight": "n", "black-pawn": "p",
    "white_king": "K", "white_queen": "Q", "white_rook": "R",
    "white_bishop": "B", "white_knight": "N", "white_pawn": "P",
    "black_king": "k", "black_queen": "q", "black_rook": "r",
    "black_bishop": "b", "black_knight": "n", "black_pawn": "p",
    # Single-letter class labels
    "K": "K", "Q": "Q", "R": "R", "B": "B", "N": "N", "P": "P",
    "k": "k", "q": "q", "r": "r", "b": "b", "n": "n", "p": "p",
}


def generate_fen(detections: list[dict], image_width: int, image_height: int) -> dict:
    """
    Converts YOLO detections on a perspective-corrected board image into a FEN string.

    Returns:
        {
            "fen": str,
            "square_confidence": list[dict]  – per-square piece and confidence
        }
    """
    # ── Locate board bounding box ──────────────────────────────────────────
    board_bbox = None
    for det in detections:
        if det["class"] == "board":
            board_bbox = det["bbox"]
            break

    if board_bbox:
        bx1, by1, bx2, by2 = board_bbox
        board_w = bx2 - bx1
        board_h = by2 - by1
    else:
        # Assume a standard digital screenshot border (approx 3% on each side)
        margin_x = float(image_width) * 0.03
        margin_y = float(image_height) * 0.03
        bx1, by1 = margin_x, margin_y
        bx2, by2 = float(image_width) - margin_x, float(image_height) - margin_y

    board_w = bx2 - bx1
    board_h = by2 - by1

    sq_w = board_w / 8.0
    sq_h = board_h / 8.0

    # ── Map detections to board grid (highest-confidence wins) ────────────
    # board_grid[row][col] where row 0 = rank 8, row 7 = rank 1
    board_grid: list[list[dict | None]] = [[None] * 8 for _ in range(8)]

    for det in detections:
        cls_name = det["class"]
        if cls_name == "board":
            continue
        fen_char = CLASS_TO_FEN.get(cls_name)
        if not fen_char:
            continue

        conf = det["confidence"]

        # ── Use pre-computed square index if available (per-square detector) ──
        # This is 100% accurate since the crop was built from that exact square.
        if "_square_row" in det and "_square_col" in det:
            row = det["_square_row"]
            col = det["_square_col"]
        else:
            # Fall back to bbox-centre mapping for full-board detections
            x1, y1, x2, y2 = det["bbox"]
            # Use piece base centre (bottom 15% of bbox avoids piece head confusion)
            cx = (x1 + x2) / 2.0
            cy = y2 - (y2 - y1) * 0.15
            rx = cx - bx1
            ry = cy - by1
            col = max(0, min(7, int(rx // sq_w)))
            row = max(0, min(7, int(ry // sq_h)))

        existing = board_grid[row][col]
        if existing is None or conf > existing["confidence"]:
            board_grid[row][col] = {"char": fen_char, "confidence": conf}

    # ── Build simplified grid ─────────────────────────────────────────────
    board: list[list[str]] = [
        [(board_grid[r][c]["char"] if board_grid[r][c] else "") for c in range(8)]
        for r in range(8)
    ]

    # ── Auto-correct Color Inversion ──────────────────────────────────────
    # If the AI misclassified colors, we might see White pawns ('P') on rank 7 (row 1)
    # and Black pawns ('p') on rank 2 (row 6). 
    white_pawns_r7 = sum(1 for c in range(8) if board[1][c] == 'P')
    black_pawns_r2 = sum(1 for c in range(8) if board[6][c] == 'p')
    white_pawns_r2 = sum(1 for c in range(8) if board[6][c] == 'P')
    black_pawns_r7 = sum(1 for c in range(8) if board[1][c] == 'p')

    # If the "wrong" pawns heavily outnumber the "right" pawns on home ranks, flip colors
    if (white_pawns_r7 + black_pawns_r2) > (white_pawns_r2 + black_pawns_r7) and (white_pawns_r7 + black_pawns_r2) >= 2:
        logger.info("Color inversion detected via pawn home ranks. Swapping piece colors.")
        for r in range(8):
            for c in range(8):
                sq = board[r][c]
                if sq:
                    board[r][c] = sq.lower() if sq.isupper() else sq.upper()
                    board_grid[r][c]["char"] = board[r][c]

    # ── Auto-detect board orientation (flip if needed) ────────────────────
    white_top = sum(1 for r in range(4) for c in range(8) if board[r][c].isupper())
    white_bot = sum(1 for r in range(4, 8) for c in range(8) if board[r][c].isupper())
    black_top = sum(1 for r in range(4) for c in range(8) if board[r][c].islower())
    black_bot = sum(1 for r in range(4, 8) for c in range(8) if board[r][c].islower())

    # Capture orientation BEFORE flip — this tells us how the camera saw the board
    camera_perspective = "Black" if (white_top + black_bot) > (white_bot + black_top) else "White"

    if (white_top + black_bot) > (white_bot + black_top):
        # Board is captured from Black's perspective – rotate 180°
        board = [[board[7 - r][7 - c] for c in range(8)] for r in range(8)]
        board_grid = [[board_grid[7 - r][7 - c] for c in range(8)] for r in range(8)]

    # ── Build FEN placement string ─────────────────────────────────────────
    fen_rows: list[str] = []
    for row in board:
        empty = 0
        row_str = ""
        for sq in row:
            if sq == "":
                empty += 1
            else:
                if empty:
                    row_str += str(empty)
                    empty = 0
                row_str += sq
        if empty:
            row_str += str(empty)
        fen_rows.append(row_str)

    fen_position = "/".join(fen_rows)

    # ── Dynamic castling rights ───────────────────────────────────────────
    castling = ""
    if board[7][4] == "K":
        if board[7][7] == "R":
            castling += "K"
        if board[7][0] == "R":
            castling += "Q"
    if board[0][4] == "k":
        if board[0][7] == "r":
            castling += "k"
        if board[0][0] == "r":
            castling += "q"
    castling = castling or "-"

    fen = f"{fen_position} w {castling} - 0 1"

    # ── Cross-Validation ──────────────────────────────────────────────────
    valid = True
    error_msg = None
    try:
        chess_board = chess.Board(fen)
        if not chess_board.is_valid():
            valid = False
            error_msg = f"Invalid board state: {chess_board.status().name.replace('_', ' ').capitalize()}"
        
        # Strict King Check
        white_kings = sum(1 for r in board for sq in r if sq == 'K')
        black_kings = sum(1 for r in board for sq in r if sq == 'k')
        if white_kings != 1 or black_kings != 1:
            valid = False
            error_msg = f"Invalid king count: {white_kings} White, {black_kings} Black"
    except Exception as e:
        valid = False
        error_msg = f"Failed to parse FEN: {e}"

    if not valid:
        logger.warning(f"FEN Validation Failed: {error_msg} -> {fen}")
    else:
        logger.info(f"Generated FEN: {fen}")

    # ── Per-square confidence output ──────────────────────────────────────
    files = "abcdefgh"
    square_confidence: list[dict] = []
    for r in range(8):
        for c in range(8):
            sq_name = f"{files[c]}{8 - r}"
            cell = board_grid[r][c]
            square_confidence.append({
                "square": sq_name,
                "piece": cell["char"] if cell else None,
                "confidence": round(cell["confidence"], 4) if cell else 0.0,
            })

    # Prepare debug data
    debug_info = {
        "board_orientation": f"{camera_perspective} Perspective (camera)",
        "raw_grid": board,
    }

    return {
        "fen": fen, 
        "square_confidence": square_confidence,
        "valid": valid,
        "error": error_msg,
        "debug": debug_info
    }
