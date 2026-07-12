from sqlalchemy import Column, Integer, String, Text, Float, DateTime
from sqlalchemy.sql import func
from models.database import Base


class GameSession(Base):
    __tablename__ = "game_sessions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, nullable=True)  # null = guest
    fen_history = Column(Text, nullable=True)  # JSON list of FENs
    pgn = Column(Text, nullable=True)
    result = Column(String, nullable=True)  # '1-0', '0-1', '1/2-1/2', '*'
    opening_name = Column(String, nullable=True)
    total_moves = Column(Integer, default=0)
    final_evaluation = Column(Float, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
