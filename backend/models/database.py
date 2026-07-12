import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

# Use environment variable or default to local docker postgres
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://chessvision:password@localhost:5432/chessvision_db")

# Fallback to SQLite for zero-config developer onboarding if Postgres is not reachable
try:
    # Check connection with a quick test connect
    engine = create_engine(DATABASE_URL, connect_args={"connect_timeout": 2} if "postgresql" in DATABASE_URL else {})
    with engine.connect() as conn:
        pass
except Exception:
    print("PostgreSQL connection failed. Falling back to local SQLite database (sqlite:///./chessvision.db)")
    DATABASE_URL = "sqlite:///./chessvision.db"
    engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
