from __future__ import annotations

import math
from pathlib import Path
from typing import List, Optional, Tuple

import cv2
import numpy as np
from ultralytics import YOLO

from config import PLATE_CONFIDENCE_THRESHOLD, PLATE_INFERENCE_SIZE, PLATE_MODEL_PATH


class PlateDetector:
    """Detects license plate regions in a vehicle image."""

    def __init__(self, model_path: Optional[str | Path] = None) -> None:
        self.project_root = Path(__file__).resolve().parent.parent
        self.model_path = Path(model_path) if model_path else PLATE_MODEL_PATH
        self.model = YOLO(str(self.model_path)) if self.model_path.is_file() else None

    def detect_plate_candidates(self, vehicle_image: np.ndarray) -> List[Tuple[int, int, int, int]]:
        if self.model is not None:
            results = self.model.predict(vehicle_image, conf=PLATE_CONFIDENCE_THRESHOLD, imgsz=PLATE_INFERENCE_SIZE, verbose=False)
            detections = []
            for result in results:
                for box in result.boxes:
                    coordinates = tuple(map(int, box.xyxy[0].tolist()))
                    detections.append((coordinates, float(box.conf[0])))
            if detections:
                detections.sort(key=lambda detection: detection[1], reverse=True)
                return [box for box, _ in detections[:5]]

        gray = cv2.cvtColor(vehicle_image, cv2.COLOR_BGR2GRAY)
        blur = cv2.GaussianBlur(gray, (5, 5), 0)
        edges = cv2.Canny(blur, 50, 150)
        contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

        frame_area = max(1, gray.shape[0] * gray.shape[1])
        candidates: List[Tuple[int, int, int, int]] = []
        for contour in contours:
            x, y, w, h = cv2.boundingRect(contour)
            aspect_ratio = w / float(h)
            area = w * h

            if area < 500:
                continue

            if 1.5 <= aspect_ratio <= 6.5:
                candidates.append((x, y, x + w, y + h))

        # Ranking by raw area picks bumpers, windows and background rectangles.
        # Score plate-likeness instead: plate aspect ratio, a uniform bright (or
        # black rental) background, strong internal contrast and text edges.
        scored = []
        for box in candidates:
            score = self._candidate_score(gray, box, frame_area)
            if score > 0:
                scored.append((score, box))
        scored.sort(key=lambda item: item[0], reverse=True)

        unique: List[Tuple[int, int, int, int]] = []
        for _, box in scored:
            if all(self._overlap(box, kept) < 0.6 for kept in unique):
                unique.append(box)
        return unique[:5]

    @staticmethod
    def _candidate_score(gray: np.ndarray, box: Tuple[int, int, int, int], frame_area: int) -> float:
        x1, y1, x2, y2 = box
        width, height = x2 - x1, y2 - y1
        if width < 40 or height < 12:
            return -1.0
        aspect = width / float(height)
        if not 1.5 <= aspect <= 6.5:
            return -1.0
        patch = gray[y1:y2, x1:x2]
        if patch.size == 0:
            return -1.0
        aspect_score = math.exp(-((aspect - 2.6) / 1.25) ** 2)
        mean = float(patch.mean()) / 255.0
        background = max(mean, 1.0 - mean)
        contrast = min(float(patch.std()) / 55.0, 1.6)
        edges = cv2.Canny(patch, 60, 160)
        edge_density = min(float(np.count_nonzero(edges)) / patch.size / 0.12, 1.6)
        coverage = (width * height) / float(frame_area)
        coverage_penalty = 0.55 if coverage > 0.55 else 1.0
        return (0.45 * aspect_score + 0.2 * background + 0.2 * contrast + 0.15 * edge_density) * coverage_penalty

    @staticmethod
    def _overlap(left: Tuple[int, int, int, int], right: Tuple[int, int, int, int]) -> float:
        x1, y1 = max(left[0], right[0]), max(left[1], right[1])
        x2, y2 = min(left[2], right[2]), min(left[3], right[3])
        if x2 <= x1 or y2 <= y1:
            return 0.0
        intersection = (x2 - x1) * (y2 - y1)
        union = (left[2] - left[0]) * (left[3] - left[1]) + (right[2] - right[0]) * (right[3] - right[1]) - intersection
        return intersection / float(max(1, union))

    def detect(self, vehicle_image: np.ndarray) -> Optional[Tuple[int, int, int, int]]:
        candidates = self.detect_plate_candidates(vehicle_image)
        if not candidates:
            return None
        return candidates[0]

    def crop_plate(self, vehicle_image: np.ndarray, bbox: Tuple[int, int, int, int]) -> np.ndarray:
        x1, y1, x2, y2 = bbox
        return vehicle_image[y1:y2, x1:x2]


if __name__ == "__main__":
    print("PlateDetector initialized successfully.")
