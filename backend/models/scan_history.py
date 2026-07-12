from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from models.database import Base

class ScanHistory(Base):
    __tablename__ = "scan_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True) # Nullable for guest scans
    fen = Column(String, nullable=False)
    image_url = Column(String, nullable=True)
    best_move = Column(String, nullable=True)
    evaluation = Column(Float, nullable=True)
    mode = Column(String, default="upload") # 'upload' or 'camera'
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", backref="scans")
