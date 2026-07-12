"""
BoardMind AI – WebSocket Streaming Endpoint
Accepts live video frames and returns continuous board analysis.
"""

import base64
import json
import asyncio
import traceback

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from vision.preprocess import extract_chessboard
from detection.yolo_detector import ChessPieceDetector
from engine.fen_generator import generate_fen
from engine.stockfish_engine import ChessAnalyzer
from vision.board_tracker import BoardTracker

router = APIRouter(prefix="/ws", tags=["websocket"])

# Reuse the same singleton models (already loaded)
detector = ChessPieceDetector()
analyzer = ChessAnalyzer()


@router.websocket("/stream")
async def stream_analysis(websocket: WebSocket):
    """
    WebSocket endpoint for live continuous chessboard analysis.

    Client → Server: JSON { "frame": "<base64-encoded JPEG/PNG bytes>" }
    Server → Client: JSON analysis result

    Analysis is throttled: 1 analysis per 2 seconds max to reduce backend load.
    The frame acknowledgement (board_found, quality) is sent immediately.
    """
    await websocket.accept()
    tracker = BoardTracker()
    last_analysis_time = 0.0
    ANALYSIS_COOLDOWN = 2.0  # seconds between full Stockfish analyses

    try:
        while True:
            raw = await asyncio.wait_for(websocket.receive_text(), timeout=30.0)
            msg = json.loads(raw)

            if msg.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
                continue

            if msg.get("type") == "reset":
                tracker.reset(msg.get("fen"))
                await websocket.send_json({"type": "tracker_reset", "success": True})
                continue

            frame_b64 = msg.get("frame")
            if not frame_b64:
                continue

            image_bytes = base64.b64decode(frame_b64)

            # 1. Preprocess (fast – no AI)
            pre_result = extract_chessboard(image_bytes)
            warped = pre_result["warped_image"]
            board_found = pre_result["board_found"]
            quality = pre_result["quality"]
            corners = pre_result["corners"]

            # 2. Send quick quality response immediately
            quick_response = {
                "type": "quality",
                "board_found": board_found,
                "quality": quality,
                "corners": corners,
            }
            await websocket.send_json(quick_response)

            # 3. Only run full AI analysis at the throttled interval
            now = asyncio.get_event_loop().time()
            if now - last_analysis_time < ANALYSIS_COOLDOWN:
                continue

            last_analysis_time = now

            # YOLO detection
            h, w = warped.shape[:2]
            detections = detector.detect_pieces(warped)

            # FEN
            fen_result = generate_fen(detections, w, h)
            fen = fen_result["fen"]

            # Move detection
            move_detect = tracker.update(fen)
            true_fen = move_detect.get("true_fen", fen)

            # Stockfish (with shorter time limit for real-time feel)
            analysis = analyzer.analyze_position(true_fen, time_limit=0.3, depth=18)

            full_response = {
                "type": "analysis",
                "fen": true_fen,
                "board_found": board_found,
                "quality": quality,
                "corners": corners,
                "analysis": analysis,
                "move_detection": move_detect,
                "detector_warning": detector.warning,
            }
            await websocket.send_json(full_response)

    except WebSocketDisconnect:
        pass
    except asyncio.TimeoutError:
        await websocket.close(code=1001, reason="Idle timeout")
    except Exception as e:
        traceback.print_exc()
        try:
            await websocket.send_json({"type": "error", "message": str(e)})
        except Exception:
            pass
        await websocket.close(code=1011)
