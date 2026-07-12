"""
BoardMind AI – FastAPI Application Entry Point
"""

from contextlib import asynccontextmanager
import sys
import asyncio

# Uvicorn on Windows defaults to WindowsSelectorEventLoopPolicy, which does not support subprocesses.
# python-chess requires subprocess support to communicate with Stockfish via popen_uci.
if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

# Trigger reload
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse

# ── Database auto-creation ────────────────────────────────────────────────────
from models.database import Base, engine
from models import user, scan_history, game_session  # noqa – register all models

Base.metadata.create_all(bind=engine)

# ── Lifespan: pre-load heavy models once at startup ──────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Models are initialised at import time (singletons in vision_routes / ws_routes)
    # This lifespan hook is here for future async init tasks (e.g. warm-up inference)
    print("\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━")
    print("  BoardMind AI  –  Backend Starting")
    print("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n")
    yield
    print("\nBoardMind AI backend shutting down.\n")


# ── App instance ──────────────────────────────────────────────────────────────
app = FastAPI(
    title="BoardMind AI API",
    version="2.0.0",
    description="AI-powered chess analysis: board detection, piece recognition, Stockfish engine, and real-time WebSocket streaming.",
    lifespan=lifespan,
)

# ── CORS ──────────────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Tighten in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── REST routes ───────────────────────────────────────────────────────────────
from api import api_router
app.include_router(api_router, prefix="/api")

# ── WebSocket routes ──────────────────────────────────────────────────────────
from api.ws_routes import router as ws_router
app.include_router(ws_router)  # No /api prefix – ws:// direct

# ── Root & Health ─────────────────────────────────────────────────────────────
@app.get("/", include_in_schema=False)
def read_root():
    return RedirectResponse(url="/docs")

@app.get("/health")
def health_check():
    return {"status": "ok", "app": "BoardMind AI", "version": "2.0.0"}
