"""Deteccion de baches y grietas (YOLOv8 + OpenCV) para BugaReport.

Modelos incluidos:
  - smartathon-pothole-yolov8s.pt : baches (dataset Smartathon / Roboflow), rapido para video/RTSP.
  - rdd-potholes-cracks-yolov8.pt : multi-clase RDD (Pothole + Grietas longitudinal/transversal/piel de cocodrilo).

Los resultados son SUGERENCIAS; nunca cambian el estado del reporte ni sustituyen la validacion humana (HU1).
"""
import os
import threading
from pathlib import Path

import cv2
import numpy as np
from ultralytics import YOLO

MODELS_DIR = Path(__file__).parent / "models"
DEFAULT_MODEL = os.getenv("POTHOLE_MODEL", "smartathon-pothole-yolov8s.pt")

_lock = threading.Lock()
_models = {}

CLASS_ES = {
    "pothole": ("Bache", "hueco", (0, 200, 255)),
    "0": ("Bache", "hueco", (0, 200, 255)),
    "longitudinal crack": ("Grieta long.", "grieta", (255, 175, 0)),
    "transverse crack": ("Grieta trans.", "grieta", (255, 140, 0)),
    "alligator crack": ("Grieta malla", "deterioro", (80, 90, 245)),
    "other": ("Deterioro", "deterioro", (180, 180, 220)),
}


def get_model(name: str = DEFAULT_MODEL) -> YOLO:
    with _lock:
        if name not in _models:
            path = MODELS_DIR / name
            if not path.exists():
                avail = available_models()
                if not avail:
                    raise FileNotFoundError(f"Sin modelos en {MODELS_DIR}")
                path = MODELS_DIR / avail[0]
            _models[name] = YOLO(str(path))
        return _models[name]


def available_models():
    return sorted(p.name for p in MODELS_DIR.glob("*.pt"))


def severity_from(count: int, area_pct: float, has_pothole: bool) -> str:
    """Regla transparente basada en cobertura del dano y cantidad de hallazgos."""
    score = area_pct + (1.6 if has_pothole else 0.9) * max(count - 1, 0)
    if (has_pothole and (score >= 10 or count >= 4)) or score >= 16:
        return "critico"
    if score >= 4.5 or count >= 3:
        return "alta"
    if score >= 1.2 or count >= 2:
        return "media"
    return "baja"


def crack_score(frame: np.ndarray) -> float:
    """Heuristica OpenCV (black-hat + Canny) cuando el modelo activo solo detecta baches."""
    g = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    h, w = g.shape
    g = cv2.resize(g, (480, max(1, int(480 * h / w))))
    g = cv2.GaussianBlur(g, (5, 5), 0)
    bh = cv2.morphologyEx(g, cv2.MORPH_BLACKHAT, cv2.getStructuringElement(cv2.MORPH_RECT, (15, 15)))
    _, th = cv2.threshold(bh, 18, 255, cv2.THRESH_BINARY)
    edges = cv2.Canny(g, 60, 140)
    both = cv2.bitwise_and(th, cv2.dilate(edges, None, iterations=1))
    return float(np.count_nonzero(both)) / both.size * 100.0


def detect(frame: np.ndarray, conf: float = 0.25, imgsz: int = 640, model_name: str = DEFAULT_MODEL, draw: bool = True):
    """Ejecuta YOLO sobre un frame BGR. Devuelve (frame_anotado, resumen)."""
    model = get_model(model_name)
    res = model.predict(frame, conf=conf, imgsz=imgsz, verbose=False)[0]
    h, w = frame.shape[:2]
    out = frame.copy() if draw else frame
    dets = []
    names = model.names or {}

    boxes = res.boxes
    masks = res.masks.xy if res.masks is not None else [None] * len(boxes)
    total_area = 0.0
    potholes = 0
    cracks = 0
    for box, poly in zip(boxes, masks):
        x1, y1, x2, y2 = [float(v) for v in box.xyxy[0]]
        c = float(box.conf[0])
        cls_raw = str(names.get(int(box.cls[0]), "pothole")).lower()
        tag, kind, color = CLASS_ES.get(cls_raw, ("Bache", "hueco", (0, 200, 255)))
        area = float(cv2.contourArea(poly.astype(np.float32))) if (poly is not None and len(poly) >= 3) else (x2 - x1) * (y2 - y1)
        total_area += area
        if kind == "hueco":
            potholes += 1
        else:
            cracks += 1
        dets.append({
            "x1": round(x1, 1), "y1": round(y1, 1), "x2": round(x2, 1), "y2": round(y2, 1),
            "conf": round(c * 100, 1), "area_pct": round(area / (w * h) * 100, 2),
            "class": tag, "kind": kind,
        })
        if draw:
            if poly is not None and len(poly) >= 3:
                ov = out.copy()
                cv2.fillPoly(ov, [poly.astype(np.int32)], color)
                cv2.addWeighted(ov, 0.35, out, 0.65, 0, out)
            cv2.rectangle(out, (int(x1), int(y1)), (int(x2), int(y2)), color, 2)
            txt = f"{tag} {c * 100:.0f}%"
            (tw, th), _ = cv2.getTextSize(txt, cv2.FONT_HERSHEY_SIMPLEX, 0.55, 2)
            ty = max(th + 8, int(y1))
            cv2.rectangle(out, (int(x1), ty - th - 8), (int(x1) + tw + 6, ty), color, -1)
            cv2.putText(out, txt, (int(x1) + 3, ty - 5), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (20, 20, 20), 2)

    area_pct = round(total_area / (w * h) * 100, 2)
    top_conf = max((d["conf"] for d in dets), default=0.0)
    return out, {
        "count": len(dets), "potholes": potholes, "cracks": cracks,
        "area_pct": area_pct, "top_conf": top_conf, "detections": dets,
    }


def _text_signal(description: str):
    t = (description or "").lower()
    if any(k in t for k in ("hueco", "bache", "crater", "hundimiento", "alcantarilla sin tapa")):
        return "hueco"
    if any(k in t for k in ("grieta", "fisura", "rajadura", "fractura")):
        return "grieta"
    if any(k in t for k in ("deterioro", "desgaste", "asfalto", "pavimento", "via danada", "vía dañada")):
        return "deterioro"
    return None


def classify(frame: np.ndarray, summary: dict, description: str = "") -> dict:
    """Clasificacion sugerida + confianza + severidad + recomendacion (HU1)."""
    cracks_cv = crack_score(frame)
    txt_hint = _text_signal(description)

    if summary["potholes"] > 0:
        label, conf = "hueco", summary["top_conf"]
        sev = severity_from(summary["count"], summary["area_pct"], True)
        if any(k in (description or "").lower() for k in ("profundo", "accidente", "peligroso", "enorme", "caida")):
            sev = "critico" if sev in ("alta", "critico") else "alta"
        rec = {
            "critico": "Priorizar cuadrilla de bacheo de inmediato; riesgo alto para vehiculos y motociclistas.",
            "alta": "Programar intervencion de bacheo en las proximas 48 horas.",
            "media": "Incluir en la ruta semanal de mantenimiento vial.",
            "baja": "Monitorear y programar en mantenimiento rutinario.",
        }[sev]
    elif summary["cracks"] > 0:
        kinds = [d["kind"] for d in summary["detections"]]
        label = "deterioro" if "deterioro" in kinds else "grieta"
        conf = summary["top_conf"]
        sev = severity_from(summary["count"], summary["area_pct"], False)
        rec = "Se detectan fisuras/grietas en la calzada; programar inspeccion tecnica y sellado preventivo."
    elif cracks_cv >= 1.8:
        label, conf, sev = "grieta", min(82.0, 48 + cracks_cv * 6), ("media" if cracks_cv >= 3.5 else "baja")
        rec = "Patron compatible con agrietamiento superficial (analisis OpenCV); confirmar visualmente."
    elif txt_hint:
        label, conf, sev = txt_hint, 55.0, "media"
        rec = "La fotografia no muestra baches concluyentes, pero la descripcion sugiere dano vial; validar manualmente."
    else:
        label, conf, sev = "sin_dano", 72.0, "baja"
        rec = "No se detecta dano vial evidente en la imagen; validar categoria y severidad con criterio humano."

    return {
        "label": label,
        "confidence": round(float(conf), 1),
        "severity": sev,
        "recommendation": rec,
        "crack_score": round(cracks_cv, 2),
        "text_hint": txt_hint,
        **{k: summary[k] for k in ("count", "potholes", "cracks", "area_pct", "detections")},
    }
