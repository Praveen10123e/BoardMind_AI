"""
BoardMind AI - Chess Piece Detector
Uses batched per-square YOLO inference for reliable detection on both
physical and digital (2D on-screen) chess boards.
"""
import os
import logging
from collections import defaultdict

import cv2
import numpy as np
import torch

logger = logging.getLogger("boardmind.detector")

# PyTorch compatibility patch for YOLOv8 on PyTorch 2.6+
_original_load = torch.load
def _patched_load(*args, **kwargs):
    if "weights_only" not in kwargs:
        kwargs["weights_only"] = False
    return _original_load(*args, **kwargs)
torch.load = _patched_load

from ultralytics import YOLO  # noqa: E402


CHESS_CLASS_NAMES = {
    "white-king", "white-queen", "white-rook", "white-bishop", "white-knight", "white-pawn",
    "black-king", "black-queen", "black-rook", "black-bishop", "black-knight", "black-pawn",
    "white_king", "white_queen", "white_rook", "white_bishop", "white_knight", "white_pawn",
    "black_king", "black_queen", "black_rook", "black_bishop", "black_knight", "black_pawn",
    "K", "Q", "R", "B", "N", "P", "k", "q", "r", "b", "n", "p"
}

HUGGINGFACE_MODEL_ID = "foduucom/stockfish-full-chess-board"
HUGGINGFACE_FILENAME = "best.pt"


def _download_from_huggingface(save_path: str) -> bool:
    try:
        from huggingface_hub import hf_hub_download
        logger.info(f"Downloading chess model ({HUGGINGFACE_MODEL_ID})...")
        cached = hf_hub_download(
            repo_id=HUGGINGFACE_MODEL_ID,
            filename=HUGGINGFACE_FILENAME,
            local_dir=os.path.dirname(save_path),
            local_dir_use_symlinks=False
        )
        import shutil
        shutil.copy(cached, save_path)
        logger.info(f"Chess model downloaded to {save_path}")
        return True
    except Exception as e:
        logger.warning(f"Hugging Face download failed: {e}")
        return False


def _is_chess_model(model: YOLO) -> bool:
    names = set(model.names.values()) if hasattr(model, "names") else set()
    return bool(names & CHESS_CLASS_NAMES)


def _enhance(img: np.ndarray) -> np.ndarray:
    """CLAHE contrast enhancement optimised for chess piece detection."""
    try:
        lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB)
        l, a, b = cv2.split(lab)
        clahe = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(4, 4))
        return cv2.cvtColor(cv2.merge([clahe.apply(l), a, b]), cv2.COLOR_LAB2BGR)
    except Exception:
        return img


class ChessPieceDetector:
    """Chess piece detector with batched per-square YOLO inference."""

    def __init__(self):
        custom_path = os.path.normpath(os.environ.get(
            "YOLO_MODEL_PATH",
            os.path.join(os.path.dirname(__file__), "..", "weights", "best.pt")
        ))
        hf_path = os.path.normpath(
            os.path.join(os.path.dirname(__file__), "..", "weights", "best_hf.pt")
        )

        self.model: YOLO
        self.model_source: str
        self.is_chess_specific: bool = False
        self.warning: str | None = None

        if os.path.exists(custom_path):
            try:
                self.model = YOLO(custom_path)
                self.is_chess_specific = _is_chess_model(self.model)
                self.model_source = f"custom ({custom_path})"
                if not self.is_chess_specific:
                    self.warning = "Custom weights class names do not match chess piece labels."
                else:
                    logger.info(f"Chess model loaded: {custom_path}")
                return
            except Exception as e:
                logger.warning(f"Failed to load {custom_path}: {e}")

        success = os.path.exists(hf_path) or _download_from_huggingface(hf_path)
        if success and os.path.exists(hf_path):
            try:
                self.model = YOLO(hf_path)
                self.is_chess_specific = _is_chess_model(self.model)
                self.model_source = f"huggingface ({HUGGINGFACE_MODEL_ID})"
                logger.info("Community chess model loaded from Hugging Face.")
                return
            except Exception as e:
                logger.warning(f"Failed to load HF model: {e}")

        self.model = YOLO("yolov8n.pt")
        self.model_source = "yolov8n (generic fallback)"
        self.is_chess_specific = False
        self.warning = "USING GENERIC YOLOv8n - place a trained model at backend/weights/best.pt"
        logger.warning(self.warning)

    def detect_pieces(self, image_np: np.ndarray) -> list[dict]:
        """
        PRIMARY: Full-board inference.
        Uses full-board multi-scale inference with NMS for reliable detection.
        Per-square cropping causes hallucinations in standard full-board YOLO models.
        """
        logger.info("Using full-board inference")
        return self._fullboard_fallback(image_np)

    def _fullboard_fallback(self, image_np: np.ndarray) -> list[dict]:
        """Full-board multi-scale inference with NMS. Used as fallback."""
        enhanced = _enhance(image_np)
        h, w = image_np.shape[:2]
        conf_thr = 0.10 if self.is_chess_specific else 0.20
        raw: list[dict] = []

        for scale in [1.0, 1.5, 0.75]:
            img_s = cv2.resize(enhanced, (int(w * scale), int(h * scale))) if scale != 1.0 else enhanced
            try:
                results = self.model(img_s, conf=conf_thr, verbose=False)
            except Exception:
                continue
            for result in results:
                for box in result.boxes:
                    x1, y1, x2, y2 = box.xyxy[0].tolist()
                    conf = float(box.conf[0])
                    cls_name = self.model.names.get(int(box.cls[0]), "")
                    inv = 1.0 / scale
                    raw.append({
                        "bbox": [x1 * inv, y1 * inv, x2 * inv, y2 * inv],
                        "confidence": round(conf, 4),
                        "class": cls_name,
                        "is_chess_class": cls_name in CHESS_CLASS_NAMES,
                    })

        return self._nms(raw)

    @staticmethod
    def _nms(detections: list[dict], iou_thr: float = 0.45) -> list[dict]:
        by_cls: dict[str, list[dict]] = defaultdict(list)
        for d in detections:
            by_cls[d["class"]].append(d)
        final: list[dict] = []
        for dets in by_cls.values():
            dets.sort(key=lambda d: d["confidence"], reverse=True)
            kept: list[dict] = []
            while dets:
                best = dets.pop(0)
                kept.append(best)
                bx1, by1, bx2, by2 = best["bbox"]
                remaining = []
                for d in dets:
                    dx1, dy1, dx2, dy2 = d["bbox"]
                    ix = max(0.0, min(bx2, dx2) - max(bx1, dx1))
                    iy = max(0.0, min(by2, dy2) - max(by1, dy1))
                    inter = ix * iy
                    union = (bx2 - bx1) * (by2 - by1) + (dx2 - dx1) * (dy2 - dy1) - inter
                    if union <= 0 or inter / union < iou_thr:
                        remaining.append(d)
                dets = remaining
            final.extend(kept)
        return final

    def get_status(self) -> dict:
        return {
            "model_source": self.model_source,
            "is_chess_specific": self.is_chess_specific,
            "warning": self.warning,
        }
