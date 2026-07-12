import cv2
import numpy as np
from typing import Optional


# ── Corner ordering ───────────────────────────────────────────────────────────

def _order_points(pts: np.ndarray) -> np.ndarray:
    rect = np.zeros((4, 2), dtype="float32")
    s = pts.sum(axis=1)
    rect[0] = pts[np.argmin(s)]   # top-left
    rect[2] = pts[np.argmax(s)]   # bottom-right
    diff = np.diff(pts, axis=1)
    rect[1] = pts[np.argmin(diff)]  # top-right
    rect[3] = pts[np.argmax(diff)]  # bottom-left
    return rect


def _four_point_transform(image: np.ndarray, pts: np.ndarray) -> np.ndarray:
    rect = _order_points(pts)
    (tl, tr, br, bl) = rect
    widthA = np.linalg.norm(br - bl)
    widthB = np.linalg.norm(tr - tl)
    maxWidth = max(int(widthA), int(widthB))
    heightA = np.linalg.norm(tr - br)
    heightB = np.linalg.norm(tl - bl)
    maxHeight = max(int(heightA), int(heightB))

    dst = np.array([
        [0, 0],
        [maxWidth - 1, 0],
        [maxWidth - 1, maxHeight - 1],
        [0, maxHeight - 1]
    ], dtype="float32")

    M = cv2.getPerspectiveTransform(rect, dst)
    warped = cv2.warpPerspective(image, M, (maxWidth, maxHeight))
    return warped


# ── Frame quality scoring ─────────────────────────────────────────────────────

def compute_frame_quality(image: np.ndarray) -> dict:
    """
    Computes frame quality metrics for live camera guidance.
    Returns: { blur_score, brightness, contrast, is_stable, quality_level, guidance }
    """
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

    # Laplacian variance – higher = sharper
    blur_score = float(cv2.Laplacian(gray, cv2.CV_64F).var())

    # Brightness (mean pixel value)
    brightness = float(gray.mean())

    # Contrast (std deviation)
    contrast = float(gray.std())

    # Quality thresholds
    is_sharp = blur_score > 80.0
    is_bright = 60 < brightness < 220
    is_contrasted = contrast > 30

    if is_sharp and is_bright and is_contrasted:
        quality_level = "excellent"
        guidance = "Board detected. Hold steady for best results."
    elif not is_sharp:
        quality_level = "blurry"
        guidance = "Hold the camera steady to reduce motion blur."
    elif brightness <= 60:
        quality_level = "dark"
        guidance = "Increase lighting or move to a brighter area."
    elif brightness >= 220:
        quality_level = "overexposed"
        guidance = "Too much light — reduce glare or adjust angle."
    elif not is_contrasted:
        quality_level = "low_contrast"
        guidance = "Ensure the board is well-lit with clear piece distinction."
    else:
        quality_level = "acceptable"
        guidance = "Frame acceptable. Move closer to the board for accuracy."

    return {
        "blur_score": round(blur_score, 2),
        "brightness": round(brightness, 2),
        "contrast": round(contrast, 2),
        "is_sharp": is_sharp,
        "is_bright": is_bright,
        "quality_level": quality_level,
        "guidance": guidance,
    }


# ── Chessboard detection strategies ──────────────────────────────────────────

def _detect_via_contours(gray: np.ndarray) -> Optional[np.ndarray]:
    """Strategy 1: Canny edge detection + contour approximation."""
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)
    edges = cv2.Canny(blurred, 50, 150)
    contours, _ = cv2.findContours(edges.copy(), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    best = None
    max_area = 0
    for c in contours:
        area = cv2.contourArea(c)
        if area > 10000:
            peri = cv2.arcLength(c, True)
            approx = cv2.approxPolyDP(c, 0.02 * peri, True)
            if len(approx) == 4 and area > max_area:
                best = approx
                max_area = area

    if best is not None:
        return best.reshape(4, 2).astype("float32")
    return None


def _detect_via_adaptive_threshold(gray: np.ndarray) -> Optional[np.ndarray]:
    """Strategy 2: Adaptive thresholding for varied lighting conditions."""
    thresh = cv2.adaptiveThreshold(
        gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 11, 2
    )
    # Morphological closing to join board lines
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (5, 5))
    closed = cv2.morphologyEx(thresh, cv2.MORPH_CLOSE, kernel)

    contours, _ = cv2.findContours(closed.copy(), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    best = None
    max_area = 0
    for c in contours:
        area = cv2.contourArea(c)
        if area > 10000:
            peri = cv2.arcLength(c, True)
            approx = cv2.approxPolyDP(c, 0.03 * peri, True)
            if len(approx) == 4 and area > max_area:
                best = approx
                max_area = area

    if best is not None:
        return best.reshape(4, 2).astype("float32")
    return None


def _refine_corners(gray: np.ndarray, corners: np.ndarray) -> np.ndarray:
    """Sub-pixel corner refinement using Harris detector."""
    try:
        criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 40, 0.001)
        refined = cv2.cornerSubPix(
            gray, corners.astype("float32"), (11, 11), (-1, -1), criteria
        )
        return refined
    except Exception:
        return corners


# ── Main extraction function ──────────────────────────────────────────────────

def extract_chessboard(image_bytes: bytes) -> dict:
    """
    Main preprocessing function.
    Returns:
      warped_image  : np.ndarray  – perspective-corrected board
      board_found   : bool
      corners       : list[list[float]]  – 4 corner points [[x,y], ...] in original image
      quality       : dict  – frame quality metrics
    """
    nparr = np.frombuffer(image_bytes, np.uint8)
    image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("Could not decode image bytes.")

    quality = compute_frame_quality(image)
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

    # Try detection strategies in order
    raw_corners: Optional[np.ndarray] = None
    raw_corners = _detect_via_contours(gray)
    if raw_corners is None:
        raw_corners = _detect_via_adaptive_threshold(gray)

    if raw_corners is not None:
        # Sub-pixel refinement
        refined_corners = _refine_corners(gray, raw_corners)
        ordered = _order_points(refined_corners)
        warped = _four_point_transform(image, ordered)

        # Scale corners to percentage of original image size (for frontend overlay)
        h, w = image.shape[:2]
        corners_pct = [
            [round(float(x) / w, 4), round(float(y) / h, 4)]
            for x, y in ordered
        ]

        return {
            "warped_image": warped,
            "board_found": True,
            "corners": corners_pct,
            "quality": quality,
        }

    # No board found — return the full image as fallback
    return {
        "warped_image": image,
        "board_found": False,
        "corners": [],
        "quality": quality,
    }
