"""BugaReport AI Service - deteccion de baches/grietas con YOLOv8 + OpenCV.

Endpoints:
  GET  /health
  GET  /cameras                         camaras locales disponibles
  GET  /samples                         imagenes de prueba incluidas
  GET  /samples/{name}                  imagen de prueba
  POST /analyze/image                   imagen subida (multipart 'file')
  POST /analyze/url                     {"url": "https://...", "description": "..."}
  POST /upload/video                    video subido (multipart 'file') -> video_id
  GET  /stream/video/{video_id}         MJPEG con deteccion en tiempo real
  GET  /stream/camera?source=...        MJPEG: rtsp://..., http://... o indice local (0,1..)
  GET  /stream/stats?id=...             contadores en vivo
  GET  /stream/snapshot?id=...          ultimo frame anotado (JPEG)
  POST /stream/stop?id=...
Ejecutar: python -m uvicorn main:app --host 127.0.0.1 --port 8001
"""
import base64
import os
import threading
import time
import urllib.request
import uuid
from pathlib import Path

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response, StreamingResponse
from pydantic import BaseModel

import detector

os.environ.setdefault("OPENCV_FFMPEG_CAPTURE_OPTIONS", "rtsp_transport;tcp|stimeout;5000000")

BASE_DIR = Path(__file__).parent
UPLOAD_DIR = BASE_DIR / "uploads"
SAMPLES_DIR = BASE_DIR / "samples"
UPLOAD_DIR.mkdir(exist_ok=True)
MAX_IMAGE_BYTES = 12 * 1024 * 1024
MAX_VIDEO_BYTES = 300 * 1024 * 1024
STREAM_MAX_W = 960

app = FastAPI(title="BugaReport AI Service", version="1.1")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

streams = {}   # id -> {"stop": Event, "stats": dict, "last": bytes|None}


def to_data_url(img: np.ndarray, q: int = 85) -> str:
    _, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, q])
    return "data:image/jpeg;base64," + base64.b64encode(buf).decode()


def decode_image(raw: bytes) -> np.ndarray:
    img = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(400, "Archivo no es una imagen valida")
    return img


def analyze_frame(img: np.ndarray, conf: float, model: str, description: str = ""):
    h, w = img.shape[:2]
    if max(h, w) > 1600:
        s = 1600 / max(h, w)
        img = cv2.resize(img, (int(w * s), int(h * s)))
    t0 = time.time()
    annotated, summary = detector.detect(img, conf=conf, model_name=model)
    result = detector.classify(img, summary, description=description)
    result["annotated"] = to_data_url(annotated)
    result["inference_ms"] = int((time.time() - t0) * 1000)
    result["model"] = model
    return result


def check_model(model: str):
    if model not in detector.available_models():
        raise HTTPException(404, f"Modelo '{model}' no disponible")


def valid_source(source: str):
    s = source.strip()
    if s.isdigit():
        return int(s)
    if s.lower().startswith(("rtsp://", "rtsps://", "http://", "https://")):
        return s
    raise HTTPException(400, "Fuente invalida. Use rtsp://, http://, https:// o un indice de camara (0, 1...)")


@app.get("/health")
def health():
    return {
        "status": "ok",
        "models": detector.available_models(),
        "default_model": detector.DEFAULT_MODEL,
        "active_streams": len(streams),
    }


@app.get("/cameras")
def cameras():
    found = []
    for i in range(4):
        cap = cv2.VideoCapture(i, cv2.CAP_DSHOW) if os.name == "nt" else cv2.VideoCapture(i)
        if cap.isOpened():
            found.append({"index": i, "name": f"Camara local {i}"})
        cap.release()
    return {"cameras": found}


@app.get("/samples")
def list_samples():
    if not SAMPLES_DIR.exists():
        return {"samples": []}
    return {"samples": sorted(p.name for p in SAMPLES_DIR.glob("*") if p.suffix.lower() in {".jpg", ".jpeg", ".png"})}


@app.get("/samples/{name}")
def get_sample(name: str):
    path = SAMPLES_DIR / Path(name).name
    if not path.exists():
        raise HTTPException(404, "Muestra no encontrada")
    return FileResponse(path)


@app.post("/analyze/sample/{name}")
def analyze_sample(name: str, conf: float = 0.25, model: str = detector.DEFAULT_MODEL):
    check_model(model)
    path = SAMPLES_DIR / Path(name).name
    if not path.exists():
        raise HTTPException(404, "Muestra no encontrada")
    img = cv2.imread(str(path))
    if img is None:
        raise HTTPException(400, "No se pudo leer la imagen")
    return analyze_frame(img, conf, model)


@app.post("/analyze/image")
async def analyze_image(
    file: UploadFile = File(...),
    conf: float = 0.25,
    model: str = detector.DEFAULT_MODEL,
    description: str = Form(""),
):
    check_model(model)
    raw = await file.read()
    if len(raw) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "Imagen demasiado grande (max 12 MB)")
    return analyze_frame(decode_image(raw), conf, model, description=description)


class UrlBody(BaseModel):
    url: str
    conf: float = 0.25
    model: str = detector.DEFAULT_MODEL
    description: str = ""


@app.post("/analyze/url")
def analyze_url(body: UrlBody):
    check_model(body.model)
    if not body.url.lower().startswith(("http://", "https://")):
        raise HTTPException(400, "Solo se permiten URLs http(s)")
    try:
        req = urllib.request.Request(body.url, headers={"User-Agent": "BugaReportAI/1.0"})
        with urllib.request.urlopen(req, timeout=15) as r:
            raw = r.read(MAX_IMAGE_BYTES + 1)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, f"No se pudo descargar la imagen: {e}") from e
    if len(raw) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "Imagen demasiado grande")
    return analyze_frame(decode_image(raw), body.conf, body.model, description=body.description)


@app.post("/upload/video")
async def upload_video(file: UploadFile = File(...)):
    ext = Path(file.filename or "v.mp4").suffix.lower()
    if ext not in {".mp4", ".avi", ".mov", ".mkv", ".webm"}:
        raise HTTPException(400, "Formato no soportado (mp4, avi, mov, mkv, webm)")
    vid = uuid.uuid4().hex[:12]
    path = UPLOAD_DIR / f"{vid}{ext}"
    size = 0
    with open(path, "wb") as f:
        while chunk := await file.read(1024 * 1024):
            size += len(chunk)
            if size > MAX_VIDEO_BYTES:
                f.close()
                path.unlink(missing_ok=True)
                raise HTTPException(413, "Video demasiado grande (max 300 MB)")
            f.write(chunk)
    cap = cv2.VideoCapture(str(path))
    ok = cap.isOpened()
    info = {
        "fps": round(cap.get(cv2.CAP_PROP_FPS) or 25, 1),
        "frames": int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0),
        "width": int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)),
        "height": int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)),
    }
    cap.release()
    if not ok:
        path.unlink(missing_ok=True)
        raise HTTPException(400, "No se pudo abrir el video")
    return {"video_id": f"{vid}{ext}", **info}


class LiveReader:
    """Lee en un hilo y conserva solo el ultimo frame para bajar latencia en RTSP."""
    def __init__(self, source):
        self.cap = cv2.VideoCapture(source, cv2.CAP_DSHOW) if isinstance(source, int) and os.name == "nt" else cv2.VideoCapture(source)
        self.frame, self.ok, self.running = None, self.cap.isOpened(), True
        self.seq = 0
        if self.ok:
            threading.Thread(target=self._loop, daemon=True).start()

    def _loop(self):
        fails = 0
        while self.running:
            ok, f = self.cap.read()
            if ok:
                self.frame, self.seq, fails = f, self.seq + 1, 0
            else:
                fails += 1
                if fails > 50:
                    break
                time.sleep(0.05)
        self.running = False

    def release(self):
        self.running = False
        time.sleep(0.05)
        self.cap.release()


def _hud(img, text):
    cv2.rectangle(img, (0, 0), (img.shape[1], 30), (20, 20, 20), -1)
    cv2.putText(img, text, (10, 21), cv2.FONT_HERSHEY_SIMPLEX, 0.58, (255, 255, 255), 2)


def _message_frame(text):
    img = np.full((360, 640, 3), 28, np.uint8)
    cv2.putText(img, text, (24, 180), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (255, 255, 255), 2)
    return img


def _jpeg(img):
    return cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 78])[1].tobytes()


def _part(b: bytes) -> bytes:
    return b"--frame\r\nContent-Type: image/jpeg\r\n\r\n" + b + b"\r\n"


def _prepare(img, conf, model, st, detect_enabled):
    h, w = img.shape[:2]
    if w > STREAM_MAX_W:
        img = cv2.resize(img, (STREAM_MAX_W, int(h * STREAM_MAX_W / w)))
    if not detect_enabled:
        st["frames"] += 1
        return img, {"count": 0, "potholes": 0, "cracks": 0}
    out, summary = detector.detect(img, conf=conf, model_name=model)
    st["count"] = summary["count"]
    st["max_count"] = max(st["max_count"], summary["count"])
    st["frames"] += 1
    if summary["count"]:
        st["frames_with_potholes"] += 1
    return out, summary


def _run(stream_id, source, is_file, conf, model, loop, detect_enabled=True):
    st = {"count": 0, "max_count": 0, "frames": 0, "frames_with_potholes": 0, "fps": 0.0, "status": "iniciando"}
    ctl = {"stop": threading.Event(), "stats": st, "last": None}
    streams[stream_id] = ctl
    reader = cap = None
    try:
        if is_file:
            cap = cv2.VideoCapture(str(source))
            src_fps = cap.get(cv2.CAP_PROP_FPS) or 25
            ok = cap.isOpened()
        else:
            reader = LiveReader(source)
            ok = reader.ok
        if not ok:
            st["status"] = "error"
            yield _part(_jpeg(_message_frame("No se pudo abrir la fuente de video")))
            return
        st["status"] = "activo"
        start, last_seq, tick, n, pos = time.time(), -1, time.time(), 0, 0
        while not ctl["stop"].is_set():
            if is_file:
                target = int((time.time() - start) * src_fps)
                ok_read, frame = False, None
                while pos <= target:
                    ok_read = cap.grab()
                    pos += 1
                    if not ok_read:
                        break
                if ok_read:
                    ok_read, frame = cap.retrieve()
                if not ok_read:
                    if loop:
                        cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                        start, pos = time.time(), 0
                        continue
                    st["status"] = "finalizado"
                    break
            else:
                if not reader.running and reader.frame is None:
                    st["status"] = "sin_senal"
                    yield _part(_jpeg(_message_frame("Sin senal de la camara")))
                    break
                if reader.seq == last_seq or reader.frame is None:
                    time.sleep(0.01)
                    continue
                last_seq, frame = reader.seq, reader.frame.copy()
            out, summary = _prepare(frame, conf, model, st, detect_enabled)
            n += 1
            elapsed = time.time() - tick
            if elapsed >= 1:
                st["fps"], n, tick = round(n / elapsed, 1), 0, time.time()
            hud_txt = (
                f"Detecciones: {summary['count']}  |  IA {st['fps']} FPS  |  BugaReport"
                if detect_enabled else f"EN VIVO  |  {st['fps']} FPS  |  BugaReport"
            )
            _hud(out, hud_txt)
            data = _jpeg(out)
            ctl["last"] = data
            yield _part(data)
    finally:
        if reader:
            reader.release()
        if cap:
            cap.release()
        st["status"] = st["status"] if st["status"] in ("finalizado", "error", "sin_senal") else "detenido"
        threading.Timer(120, lambda: streams.pop(stream_id, None)).start()


def _stream_response(gen):
    return StreamingResponse(gen, media_type="multipart/x-mixed-replace; boundary=frame", headers={"Cache-Control": "no-store"})


@app.get("/stream/video/{video_id}")
def stream_video(video_id: str, id: str = "", conf: float = 0.25, model: str = detector.DEFAULT_MODEL, loop: bool = True):
    check_model(model)
    path = UPLOAD_DIR / Path(video_id).name
    if not path.exists():
        raise HTTPException(404, "Video no encontrado")
    sid = id or uuid.uuid4().hex[:8]
    if sid in streams:
        streams[sid]["stop"].set()
    return _stream_response(_run(sid, path, True, conf, model, loop, True))


@app.get("/stream/camera")
def stream_camera(source: str, id: str = "", conf: float = 0.25, model: str = detector.DEFAULT_MODEL, detect: bool = True):
    if detect:
        check_model(model)
    src = valid_source(source)
    sid = id or uuid.uuid4().hex[:8]
    if sid in streams:
        streams[sid]["stop"].set()
    return _stream_response(_run(sid, src, False, conf, model, False, detect))


@app.get("/stream/stats")
def stream_stats(id: str):
    s = streams.get(id)
    return s["stats"] if s else {"status": "inexistente"}


@app.get("/stream/snapshot")
def stream_snapshot(id: str):
    s = streams.get(id)
    if not s or not s["last"]:
        raise HTTPException(404, "Sin frames todavia")
    return Response(s["last"], media_type="image/jpeg")


@app.post("/stream/stop")
def stream_stop(id: str):
    s = streams.get(id)
    if s:
        s["stop"].set()
    return {"stopped": bool(s)}
