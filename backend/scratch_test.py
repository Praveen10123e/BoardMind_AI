import cv2
import os
import sys

# Add backend directory to path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from vision.preprocess import extract_chessboard
from detection.yolo_detector import ChessPieceDetector
from engine.fen_generator import generate_fen
from engine.stockfish_engine import ChessAnalyzer

def test_pipeline():
    image_path = "../test_board.jpg"
    if not os.path.exists(image_path):
        print(f"Error: test image {image_path} not found.")
        return

    print("Reading image...")
    with open(image_path, "rb") as f:
        image_bytes = f.read()

    print("Extracting chessboard...")
    warped_board, found = extract_chessboard(image_bytes)
    print(f"Board found: {found}, shape: {warped_board.shape if warped_board is not None else 'None'}")

    print("Initializing detector...")
    detector = ChessPieceDetector()
    print("Running detector...")
    detections = detector.detect_pieces(warped_board)
    print(f"Detected {len(detections)} pieces.")
    for i, d in enumerate(detections[:10]):
        print(f"  Det {i}: class={d['class']}, conf={d['confidence']:.2f}, bbox={d['bbox']}")

    print("Generating FEN...")
    height, width = warped_board.shape[:2]
    fen = generate_fen(detections, width, height)
    print(f"Generated FEN: {fen}")

    print("Analyzing position...")
    analyzer = ChessAnalyzer()
    analysis = analyzer.analyze_position(fen)
    print(f"Analysis: {analysis}")

if __name__ == "__main__":
    test_pipeline()
