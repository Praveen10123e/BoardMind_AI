# 🧠 BoardMind AI

> **AI-powered chess analysis platform** — Point a camera at any physical chessboard and get instant Stockfish engine analysis, real-time piece detection, and move suggestions powered by Computer Vision and YOLOv8.

---
## Team Members

- Praveen J
- Angesh Karthik S
- Dhanush M

## 📋 Table of Contents

1. [What Is BoardMind AI?](#what-is-boardmind-ai)
2. [⬇️ Required Downloads](#️-required-downloads)
3. [How It Works — Full Pipeline](#how-it-works--full-pipeline)
4. [Tech Stack](#tech-stack)
5. [Project Structure](#project-structure)
6. [Getting Started](#getting-started)
   - [Prerequisites](#prerequisites)
   - [Step 1 — Database Setup](#step-1--database-setup)
   - [Step 2 — Backend Setup](#step-2--backend-setup)
   - [Step 3 — Frontend Setup](#step-3--frontend-setup)
7. [Running the App](#running-the-app)
8. [API Reference](#api-reference)
9. [Test Login Credentials](#test-login-credentials)
10. [YOLO Model Setup](#yolo-model-setup)
11. [Developer Notes and Robustness](#developer-notes-and-robustness)

---

## What Is BoardMind AI?

**BoardMind AI** is a full-stack web application that uses **Computer Vision + AI** to:

- 📸 **Detect a physical chessboard** from a photo or a live webcam stream
- ♟️ **Recognize all 12 chess piece classes** (white/black × king/queen/rook/bishop/knight/pawn) using a YOLOv8 model
- 📐 **Generate FEN notation** — the standard string representation of a chess position
- 🤖 **Run Stockfish engine analysis** — evaluation score, best move, principal variation
- 📡 **Stream live analysis** over WebSocket for real-time camera feeds
- 🕹️ **Track game sessions** — record move history, detect checkmate/stalemate, and store results
- 💾 **Persist scan history** — every analyzed position is saved to a database for later review

---

## ⬇️ Required Downloads

> [!IMPORTANT]
> The following large binary files are **NOT included in this repository** (they exceed GitHub's 100 MB file size limit). You must download them manually and place them in the correct directories before running the app.

### 1. 🔥 Stockfish Chess Engine (Required)

| | |
|---|---|
| **Download page** | https://stockfishchess.org/download/ |
| **Place at** | `backend/stockfish/stockfish-windows-x86-64.exe` |
| **File size** | ~108 MB |

```bash
# After downloading, place it here:
BoardMind_AI/
└── backend/
    └── stockfish/
        └── stockfish-windows-x86-64.exe   ← put it here
```

> **Mac/Linux users:** Download the appropriate binary and rename it to `stockfish`, then place it in `backend/stockfish/`. Update the path in `backend/engine/stockfish_engine.py` if needed.

---

### 2. 🤖 YOLO Chess Model Weights (Optional — Auto-downloads)

The app will **automatically download** a community chess model from Hugging Face on first run. However, if you have a custom-trained model:

| | |
|---|---|
| **Auto-download** | ✅ Happens automatically on first `uvicorn` startup |
| **Hugging Face model** | [`foduucom/stockfish-full-chess-board`](https://huggingface.co/foduucom/stockfish-full-chess-board) |
| **Custom weights** | Place your `best.pt` at `backend/weights/best.pt` |
| **File size** | ~6 MB (Hugging Face) / varies (custom) |

```bash
# If using custom trained weights, place here:
BoardMind_AI/
└── backend/
    └── weights/
        └── best.pt   ← your trained YOLOv8 chess model
```

> [!TIP]
> If you have a custom trained `best.pt`, you can share it via [Google Drive](https://drive.google.com) or [Hugging Face Hub](https://huggingface.co/new) and link it here for collaborators.

---

## How It Works — Full Pipeline

```
Physical Board / Camera
        |
        v
[1. Image Capture]           Upload a photo OR stream webcam frames
        |
        v
[2. OpenCV Preprocessing]    Detect board corners → Perspective warp
                             → Flat top-down 640×640 board image
        |
        v
[3. YOLOv8 Piece Detection]  Scan flattened board → Bounding boxes
                             with class labels (e.g. "white-king")
        |
        v
[4. FEN Generation]          Map bounding boxes → 8×8 grid squares
                             → Valid FEN string
        |
        v
[5. Stockfish Analysis]      Send FEN → Evaluation score (centipawns)
                             + Best move (UCI notation) + PV lines
        |
        v
[6. Move Detection]          Compare successive FENs → Detect which
                             piece moved and from where to where
        |
        v
[7. Database Persistence]    Save FEN, best move, evaluation, mode
                             to PostgreSQL (fallback: SQLite)
        |
        v
[8. Frontend Display]        React chessboard render + eval bar
                             + move arrows + analysis panel
```

### Detailed Step Breakdown

| Step | What Happens | Technology |
|------|-------------|------------|
| **1. Capture** | User uploads an image or streams webcam frames via WebSocket | React, browser `getUserMedia` |
| **2. Preprocess** | OpenCV finds the four corners of the board, applies a perspective warp to produce a flat, square, top-down image | OpenCV `cv2.warpPerspective` |
| **3. Detect** | YOLOv8 model runs inference on the warped board at 30% confidence threshold (chess-specific model) | Ultralytics YOLOv8, PyTorch |
| **4. FEN** | Detected bounding box centers are mapped to an 8×8 grid; the correct FEN rank/file ordering is produced | `python-chess`, custom logic |
| **5. Analyze** | FEN is validated and sent to a local Stockfish binary; returns eval score, best move (e.g. `e2e4`), and top PV lines | Stockfish 17, `python-chess` |
| **6. Move Track** | `BoardTracker` compares the previous FEN with the current FEN to identify what piece moved (stateful per WebSocket session) | Custom diffing logic |
| **7. Persist** | If the position is valid, a `ScanHistory` record is written to the DB with FEN, best move, evaluation, and analysis mode | SQLAlchemy, PostgreSQL/SQLite |
| **8. Display** | The frontend renders the position on an interactive chessboard, shows evaluation bar, move arrows, and the full analysis | React, `react-chessboard`, Framer Motion |

---

## Tech Stack

### Frontend

| Library | Version | Purpose |
|---------|---------|---------|
| React | 19 | UI framework |
| TypeScript | 6 | Type safety |
| Vite | 8 | Dev server and bundler |
| Tailwind CSS | 4 | Styling |
| Framer Motion | 12 | Animations |
| `react-chessboard` | 5 | Interactive chessboard renderer |
| `chess.js` | 1.4 | Chess logic and move validation |
| `react-router-dom` | 7 | Client-side routing |
| Axios | 1.x | HTTP client |
| Lucide React | 1.x | Icon library |

### Backend

| Library | Version | Purpose |
|---------|---------|---------|
| FastAPI | 0.111 | REST API and WebSocket server |
| Uvicorn | 0.30 | ASGI server |
| SQLAlchemy | 2.0 | ORM and database layer |
| Pydantic | 2.8 | Data validation and serialization |
| PyJWT | 2.8 | JWT authentication tokens |
| Passlib + bcrypt | 1.7 / 4.1 | Password hashing |
| python-chess | 1.999 | FEN validation, board logic |
| OpenCV | 4.10 | Image preprocessing |
| Ultralytics | 8.2 | YOLOv8 inference |
| PyTorch | auto | Deep learning backend for YOLO |
| Stockfish | 17 | Chess engine (external binary) |
| Hugging Face Hub | 0.24 | Auto-download chess model weights |
| WebSockets | 12 | Real-time streaming |

### Infrastructure

| Tool | Purpose |
|------|---------|
| Docker + Docker Compose | Containerized PostgreSQL database |
| PostgreSQL 16 | Primary database |
| SQLite | Automatic fallback database (zero config) |

---

## Project Structure

```
BoardMind_AI/
├── README.md
├── docker-compose.yml          # Starts PostgreSQL + backend containers
├── test_board.jpg              # Sample chessboard image for testing
│
├── backend/
│   ├── main.py                 # FastAPI app entry point
│   ├── requirements.txt        # Python dependencies
│   ├── chessvision.db          # SQLite fallback database (auto-created)
│   ├── yolov8n.pt              # Generic YOLOv8 nano weights (fallback)
│   │
│   ├── api/
│   │   ├── __init__.py         # Aggregates all routers under /api
│   │   ├── auth_routes.py      # POST /api/auth/register, /api/auth/login
│   │   ├── vision_routes.py    # POST /api/vision/analyze, history, etc.
│   │   ├── game_routes.py      # POST /api/games/start, /move
│   │   └── ws_routes.py        # WS /ws/stream (live camera feed)
│   │
│   ├── models/
│   │   ├── database.py         # DB engine, session, PG→SQLite fallback
│   │   ├── user.py             # User model
│   │   ├── scan_history.py     # ScanHistory model
│   │   └── game_session.py     # GameSession model
│   │
│   ├── detection/
│   │   └── yolo_detector.py    # ChessPieceDetector with 4-tier loading
│   │
│   ├── engine/
│   │   ├── fen_generator.py    # YOLO detections → FEN string
│   │   └── stockfish_engine.py # ChessAnalyzer wrapping Stockfish binary
│   │
│   ├── vision/
│   │   ├── preprocess.py       # OpenCV board detection + perspective warp
│   │   └── board_tracker.py    # Stateful FEN diff for move detection
│   │
│   ├── services/
│   │   └── auth.py             # JWT creation, password hashing utilities
│   │
│   ├── stockfish/              # Place Stockfish binary here
│   │   └── stockfish-windows-x86-64.exe
│   │
│   └── weights/                # Place YOLO model weights here
│       └── best.pt
│
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx             # Router setup
        ├── main.tsx            # React entry point
        ├── index.css           # Global styles + Tailwind config
        │
        ├── context/
        │   └── AuthContext.tsx # JWT token storage, user session
        │
        ├── pages/
        │   ├── Splash.tsx      # Landing / welcome page
        │   ├── Login.tsx       # Login form
        │   ├── Register.tsx    # Registration form
        │   ├── Dashboard.tsx   # Main analysis page
        │   ├── Upload.tsx      # File upload handler
        │   └── Camera.tsx      # Webcam capture trigger
        │
        └── components/
            ├── LiveCameraAnalyzer.tsx  # WebSocket stream + real-time board
            ├── EvaluationGraph.tsx     # Evaluation bar chart
            ├── BoardOverlay.tsx        # Corner/detection overlay
            └── FrameQualityBadge.tsx  # Quality indicator badge
```

---

## Getting Started

### Prerequisites

| Tool | Minimum Version | Download |
|------|----------------|---------|
| Node.js | v18+ | https://nodejs.org |
| Python | 3.10+ | https://python.org |
| Docker Desktop | Any recent | https://docker.com |
| Git | Any | https://git-scm.com |

---

### Step 1 — Database Setup

Use the included Docker Compose file to start PostgreSQL 16:

```bash
# From the project root (BoardMind_AI/)
docker-compose up -d
```

This creates:

| Setting | Value |
|---------|-------|
| Host | `localhost:5432` |
| Database | `chessvision_db` |
| Username | `chessvision` |
| Password | `password` |

> **No Docker?** Skip this step. The backend automatically falls back to a local **SQLite** database (`backend/chessvision.db`) if PostgreSQL is unreachable. Everything still works.

---

### Step 2 — Backend Setup

#### 2a. Create and activate a virtual environment

> [!WARNING]
> **CRITICAL:** You *must* activate the virtual environment before installing requirements or running the server. If you skip this, you will get `ModuleNotFoundError` errors (like missing `jwt`, `fastapi`, etc.).

```bash
cd backend

# Create the virtual environment
python -m venv venv

# Activate it on Windows (PowerShell)
.\venv\Scripts\activate

# Activate it on Windows (Command Prompt)
venv\Scripts\activate.bat

# Activate it on Mac / Linux
source venv/bin/activate
```

> [!TIP]
> After activation, your terminal prompt should change to show `(venv)` at the beginning of the line.

#### 2b. Install Python dependencies

```bash
pip install -r requirements.txt
```

#### 2c. Set up Stockfish (Chess Engine)

> [!IMPORTANT]
> Stockfish is NOT included in this repo (108 MB — exceeds GitHub's limit). Download it manually.

1. Go to **https://stockfishchess.org/download/**
2. Download the Windows/Mac/Linux binary for your OS
3. Place the binary at:
   - **Windows:** `backend/stockfish/stockfish-windows-x86-64.exe`
   - **Mac/Linux:** `backend/stockfish/stockfish` (rename and make executable: `chmod +x stockfish`)
4. If you use a different filename, update the path in `backend/engine/stockfish_engine.py`

#### 2d. YOLO Model (Auto or Manual)

> [!TIP]
> **Automatic (recommended):** Just start the backend — it will automatically download a community chess model from [Hugging Face](https://huggingface.co/foduucom/stockfish-full-chess-board) on first run. No action needed.

**Manual (custom trained weights):** Place your trained weights at `backend/weights/best.pt`.

#### 2e. Start the backend server

> [!IMPORTANT]
> Make sure you are inside the `backend/` directory and your virtual environment is still activated (`(venv)` is visible in your prompt) before running this command!

```bash
uvicorn main:app --reload
```

| URL | Purpose |
|-----|---------|
| `http://localhost:8000` | REST API root (redirects to /docs) |
| `http://localhost:8000/docs` | Interactive Swagger UI |
| `http://localhost:8000/health` | Health check endpoint |
| `ws://localhost:8000/ws/stream` | Live WebSocket stream |

---

### Step 3 — Frontend Setup

Open a **new terminal** (keep the backend running):

```bash
cd frontend

npm install

npm run dev
```

Frontend available at: **`http://localhost:5173`**

---

## Running the App

Open **`http://localhost:5173`** in your browser:

### Step-by-step Workflow

1. **Splash Page** → Click "Get Started"
2. **Register** a new account at `/register`, OR use the test credentials below
3. **Login** at `/login`
4. **Dashboard** — choose your analysis mode:

#### Mode A: Upload Image
- Click **"Upload Image"** or drag-and-drop a chessboard photo
- The backend preprocesses → runs YOLO → generates FEN → returns Stockfish analysis
- The analyzed position renders on an interactive chessboard with:
  - Best move highlighted with arrows
  - Evaluation bar (positive = White winning, negative = Black winning)
  - Full FEN string (copyable)
  - Principal variation lines

#### Mode B: Live Camera
- Click **"Live Camera"** to activate your webcam
- Frames are streamed to `ws://localhost:8000/ws/stream`
- Analysis is throttled to **1 full analysis per 2 seconds**
- Real-time feedback shows:
  - Board detection quality badge
  - Corner overlay on the video feed
  - Live piece recognition
  - Continuous Stockfish analysis

---

## API Reference

Full interactive docs: `http://localhost:8000/docs`

### Authentication — `/api/auth`

| Method | Endpoint | Body | Returns |
|--------|----------|------|---------|
| `POST` | `/api/auth/register` | `{"email", "password", "full_name"}` | JWT access token |
| `POST` | `/api/auth/login` | `{"email", "password"}` | JWT access token |

**Register example:**
```bash
curl -X POST http://localhost:8000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email": "testuser@chessvision.ai", "password": "password123", "full_name": "Test User"}'
```

**Login example:**
```bash
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "testuser@chessvision.ai", "password": "password123"}'
```

---

### Vision / Analysis — `/api/vision`

| Method | Endpoint | Body / Query | Description |
|--------|----------|------|-------------|
| `POST` | `/api/vision/analyze` | `file` (multipart), `?mode=upload` | Analyze an uploaded chessboard image |
| `POST` | `/api/vision/analyze_fen` | `{"fen", "mode", "depth", "time_limit"}` | Analyze an existing FEN string |
| `POST` | `/api/vision/detect_move` | `{"fen_before", "fen_after"}` | Detect what moved between two FENs |
| `GET`  | `/api/vision/history` | `?limit=50` | Get last N scan history records |
| `DELETE` | `/api/vision/history/{id}` | — | Delete a specific scan |
| `POST` | `/api/vision/tracker/reset` | `{"fen"}` (optional) | Reset move tracker state |
| `GET`  | `/api/vision/status` | — | Check AI subsystem status |

**Analyze image example:**
```bash
curl -X POST http://localhost:8000/api/vision/analyze -F "file=@test_board.jpg"
```

**Analyze FEN example:**
```bash
curl -X POST http://localhost:8000/api/vision/analyze_fen \
  -H "Content-Type: application/json" \
  -d '{"fen": "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1"}'
```

**Response shape:**
```json
{
  "fen": "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",
  "board_found": true,
  "quality": 0.92,
  "analysis": {
    "valid": true,
    "best_move": "e7e5",
    "evaluation": 15,
    "pv": ["e7e5", "g1f3", "b8c6"],
    "mate_in": null
  },
  "move_detection": { "move_detected": false },
  "scan_id": 42
}
```

---

### Game Sessions — `/api/games`

| Method | Endpoint | Body | Description |
|--------|----------|------|-------------|
| `POST` | `/api/games/start` | `{"fen"}` (optional) | Start a new game session |
| `POST` | `/api/games/{id}/move` | `{"fen"}` | Record a move, returns analysis |
| `GET`  | `/api/games/{id}` | — | Get full session (FEN history, result) |
| `GET`  | `/api/games/` | `?limit=20` | List all game sessions |

---

### WebSocket — `ws://localhost:8000/ws/stream`

**Send frames:**
```json
{ "frame": "<base64-encoded JPEG bytes>" }
```

**Receive — Quality response (immediate, every frame):**
```json
{
  "type": "quality",
  "board_found": true,
  "quality": 0.87,
  "corners": [[x1,y1], [x2,y2], [x3,y3], [x4,y4]]
}
```

**Receive — Full analysis (throttled to every ~2 seconds):**
```json
{
  "type": "analysis",
  "fen": "...",
  "board_found": true,
  "quality": 0.87,
  "analysis": { "best_move": "d2d4", "evaluation": 25 },
  "move_detection": { "move_detected": true, "move": "e2e4" }
}
```

**Control messages:**
```json
{ "type": "ping" }                    // Server replies: { "type": "pong" }
{ "type": "reset", "fen": "..." }     // Resets move tracker for this session
```

---

## 🔑 Test Login Credentials

> **Note:** Passwords are hashed with bcrypt — you cannot insert plain-text passwords directly into the database. Create the account through the API first.

### Quick Setup via Swagger UI

1. Open `http://localhost:8000/docs`
2. Expand `POST /api/auth/register`
3. Click **"Try it out"** → **Execute** with:
```json
{
  "email": "testuser@chessvision.ai",
  "password": "password123",
  "full_name": "Test User"
}
```

### Login on the Frontend

| Field | Value |
|-------|-------|
| **Email** | `testuser@chessvision.ai` |
| **Password** | `password123` |

### Via curl

```bash
# Register
curl -X POST http://localhost:8000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email": "testuser@chessvision.ai", "password": "password123", "full_name": "Test User"}'

# Login — returns JWT access_token
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "testuser@chessvision.ai", "password": "password123"}'
```

---

## YOLO Model Setup

The `ChessPieceDetector` loads models in this priority order:

| Priority | Source | Notes |
|----------|--------|-------|
| 1 | `backend/weights/best.pt` | Your own trained model (recommended) |
| 2 | `YOLO_MODEL_PATH` env var | Custom path override |
| 3 | Hugging Face auto-download | `foduucom/stockfish-full-chess-board` — downloaded on first run |
| 4 | `yolov8n.pt` (generic) | Last resort — inaccurate, shows a warning |

### Supported Chess Class Labels

| White Pieces | Black Pieces |
|-------------|-------------|
| `white-king` | `black-king` |
| `white-queen` | `black-queen` |
| `white-rook` | `black-rook` |
| `white-bishop` | `black-bishop` |
| `white-knight` | `black-knight` |
| `white-pawn` | `black-pawn` |

Also supports single-letter FEN notation: `K Q R B N P` (white) / `k q r b n p` (black).

### Check model status

```bash
curl http://localhost:8000/api/vision/status
```

---

## Developer Notes and Robustness

### PyTorch 2.6+ Compatibility

The YOLO loader patches `torch.load` to set `weights_only=False`, preventing `UnpicklingError` on newer PyTorch versions:

```python
# backend/detection/yolo_detector.py
_original_load = torch.load
def _patched_load(*args, **kwargs):
    if "weights_only" not in kwargs:
        kwargs["weights_only"] = False
    return _original_load(*args, **kwargs)
torch.load = _patched_load
```

### SQLite Auto-Fallback

If PostgreSQL is not reachable at startup, `models/database.py` automatically switches to `backend/chessvision.db`. No Docker required for development.

### Absolute Imports

All backend modules use absolute package imports. Always run `uvicorn main:app --reload` **from inside the `backend/` directory**.

### WebSocket Throttling

Live stream (`/ws/stream`) sends quality badges on every frame, but limits full Stockfish analysis to **once every 2 seconds** (`ANALYSIS_COOLDOWN = 2.0`).

### CORS

Currently set to `allow_origins=["*"]`. Restrict this to your frontend domain before deploying to production.

---

## Quick Command Reference

```bash
# Start database (PostgreSQL via Docker)
docker-compose up -d

# Backend — MUST activate venv first!
cd backend
.\venv\Scripts\activate        # Windows
# Verify (venv) is in your prompt, then start:
uvicorn main:app --reload

# Frontend — install then start
cd frontend
npm install
npm run dev

# Health check
curl http://localhost:8000/health

# Test board image analysis
curl -X POST http://localhost:8000/api/vision/analyze -F "file=@test_board.jpg"

# View API docs in browser
start http://localhost:8000/docs
```

---

*BoardMind AI — Version 2.0.0*
