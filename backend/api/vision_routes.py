import traceback
import json
import io

from fastapi import APIRouter, HTTPException, UploadFile, File
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from fastapi import Depends
from models.database import get_db
from models.scan_history import ScanHistory
from vision.preprocess import extract_chessboard
from detection.yolo_detector import ChessPieceDetector
from engine.fen_generator import generate_fen
from engine.stockfish_engine import ChessAnalyzer
from vision.board_tracker import BoardTracker
import numpy as np
import cv2

router = APIRouter(prefix="/vision", tags=["vision"])

# Singletons – loaded once at startup
detector = ChessPieceDetector()
analyzer = ChessAnalyzer()
board_tracker = BoardTracker()
# Forced reload

# ── Status ────────────────────────────────────────────────────────────────────

@router.get("/status")
def vision_status():
    """Returns the current status of all AI subsystems."""
    return {
        "detector": detector.get_status(),
        "engine": analyzer.get_status(),
    }


# ── Main Image Analysis ───────────────────────────────────────────────────────

@router.post("/analyze")
async def analyze_board(
    file: UploadFile = File(...),
    mode: str = "upload",
    db: Session = Depends(get_db)
):
    try:
        image_bytes = await file.read()

        # 1. Preprocess: board detection + perspective warp
        result = extract_chessboard(image_bytes)
        warped_board = result["warped_image"]
        board_found = result["board_found"]
        corners = result["corners"]
        quality = result["quality"]

        h, w = warped_board.shape[:2]

        # 2. YOLO piece detection
        detections = detector.detect_pieces(warped_board)

        # 3. Generate FEN
        fen_result = generate_fen(detections, w, h)
        fen = fen_result["fen"]
        square_confidence = fen_result["square_confidence"]
        fen_valid = fen_result.get("valid", True)
        fen_error = fen_result.get("error", None)
        fen_debug = fen_result.get("debug", {})

        # 5. Move detection (stateful)
        if mode == "camera":
            if fen_valid:
                move_detection = board_tracker.update(fen)
                true_fen = move_detection.get("true_fen", fen)
            else:
                # If invalid (e.g., 0 kings), do not update tracker, fallback to last known valid state
                last_fen = board_tracker.current_fen or fen
                move_detection = {"true_fen": last_fen, "move_detected": False}
                true_fen = last_fen
        else:
            # Bypass tracker for static uploads
            move_detection = {"true_fen": fen, "move_detected": False}
            true_fen = fen

        # 4. Stockfish analysis
        analysis = analyzer.analyze_position(true_fen)

        # 6. Persist to history if valid
        scan_id = None
        if analysis.get("valid"):
            scan = ScanHistory(
                fen=true_fen,
                best_move=analysis.get("best_move"),
                evaluation=analysis.get("evaluation"),
                mode=mode
            )
            db.add(scan)
            db.commit()
            db.refresh(scan)
            scan_id = scan.id

        return {
            "fen": true_fen,
            "board_found": board_found,
            "corners": corners,
            "quality": quality,
            "square_confidence": square_confidence,
            "fen_valid": fen_valid,
            "fen_error": fen_error,
            "debug": fen_debug,
            "analysis": analysis,
            "move_detection": move_detection,
            "detector_warning": detector.warning,
            "scan_id": scan_id,
        }

    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


# ── FEN Analysis ──────────────────────────────────────────────────────────────

@router.post("/analyze_fen")
async def analyze_fen_endpoint(payload: dict, db: Session = Depends(get_db)):
    try:
        fen = payload.get("fen")
        mode = payload.get("mode", "edit")
        time_limit = float(payload.get("time_limit", 0.5))
        depth = int(payload.get("depth", 22))

        if not fen:
            raise HTTPException(status_code=400, detail="FEN string is required")

        analysis = analyzer.analyze_position(fen, time_limit=time_limit, depth=depth)

        scan_id = None
        if analysis.get("valid"):
            scan = ScanHistory(
                fen=fen,
                best_move=analysis.get("best_move"),
                evaluation=analysis.get("evaluation"),
                mode=mode
            )
            db.add(scan)
            db.commit()
            db.refresh(scan)
            scan_id = scan.id

        return {"fen": fen, "analysis": analysis, "scan_id": scan_id}

    except Exception as e:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


# ── Move Detection Endpoint ───────────────────────────────────────────────────

@router.post("/detect_move")
def detect_move(payload: dict):
    """
    Compares two FEN strings and returns the detected move.
    """
    fen_before = payload.get("fen_before")
    fen_after = payload.get("fen_after")
    if not fen_before or not fen_after:
        raise HTTPException(status_code=400, detail="Both fen_before and fen_after are required")

    tracker = BoardTracker()
    tracker.update(fen_before)
    result = tracker.update(fen_after)
    return result


# ── History ───────────────────────────────────────────────────────────────────

@router.get("/history")
def get_scan_history(db: Session = Depends(get_db), limit: int = 50):
    try:
        scans = db.query(ScanHistory).order_by(ScanHistory.created_at.desc()).limit(limit).all()
        return [
            {
                "id": s.id,
                "fen": s.fen,
                "best_move": s.best_move,
                "evaluation": s.evaluation,
                "mode": s.mode,
                "created_at": s.created_at.isoformat() if s.created_at else None,
            }
            for s in scans
        ]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/history/{scan_id}")
def delete_scan(scan_id: int, db: Session = Depends(get_db)):
    scan = db.query(ScanHistory).filter(ScanHistory.id == scan_id).first()
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")
    db.delete(scan)
    db.commit()
    return {"success": True}


# ── Board Tracker Reset ───────────────────────────────────────────────────────

@router.post("/tracker/reset")
def reset_tracker(payload: dict = {}):
    fen = payload.get("fen")
    board_tracker.reset(fen)
    return {"success": True, "message": "Board tracker reset."}
