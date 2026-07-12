"""
BoardMind AI – Game Session Routes
"""

import json
import traceback
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from models.database import get_db
from models.game_session import GameSession
from engine.stockfish_engine import ChessAnalyzer
import chess
import chess.pgn
import io

router = APIRouter(prefix="/games", tags=["games"])
analyzer = ChessAnalyzer()


@router.post("/start")
def start_game(payload: dict = {}, db: Session = Depends(get_db)):
    """Start a new game session."""
    starting_fen = payload.get("fen", chess.STARTING_FEN)
    session = GameSession(
        fen_history=json.dumps([starting_fen]),
        result="*",
        total_moves=0
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return {"session_id": session.id, "fen": starting_fen}


@router.post("/{session_id}/move")
def record_move(session_id: int, payload: dict, db: Session = Depends(get_db)):
    """Record a move and return analysis for the new position."""
    session = db.query(GameSession).filter(GameSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Game session not found")

    new_fen = payload.get("fen")
    if not new_fen:
        raise HTTPException(status_code=400, detail="FEN is required")

    # Append FEN to history
    history = json.loads(session.fen_history or "[]")
    history.append(new_fen)
    session.fen_history = json.dumps(history)
    session.total_moves = len(history) - 1

    # Detect game end
    try:
        board = chess.Board(new_fen)
        if board.is_checkmate():
            session.result = "0-1" if board.turn == chess.WHITE else "1-0"
        elif board.is_stalemate() or board.is_insufficient_material() or board.is_fifty_moves():
            session.result = "1/2-1/2"
    except Exception:
        pass

    db.commit()

    analysis = analyzer.analyze_position(new_fen)
    return {"session_id": session_id, "fen": new_fen, "analysis": analysis, "result": session.result}


@router.get("/{session_id}")
def get_game(session_id: int, db: Session = Depends(get_db)):
    session = db.query(GameSession).filter(GameSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Game session not found")
    return {
        "id": session.id,
        "fen_history": json.loads(session.fen_history or "[]"),
        "result": session.result,
        "total_moves": session.total_moves,
        "opening_name": session.opening_name,
        "created_at": session.created_at.isoformat() if session.created_at else None,
    }


@router.get("/")
def list_games(db: Session = Depends(get_db), limit: int = 20):
    sessions = db.query(GameSession).order_by(GameSession.created_at.desc()).limit(limit).all()
    return [
        {
            "id": s.id,
            "result": s.result,
            "total_moves": s.total_moves,
            "opening_name": s.opening_name,
            "created_at": s.created_at.isoformat() if s.created_at else None,
        }
        for s in sessions
    ]
