// services/aiService.js
// Cliente del microservicio local de deteccion de baches/grietas (ai-service, puerto 8001).
// Si el servicio no esta encendido, ofrece respaldo heuristico sobre la descripcion
// e indica claramente source='fallback' para que la UI nunca se bloquee.

const DEFAULT_URL = import.meta.env.VITE_AI_URL || 'http://127.0.0.1:8001';
const STORAGE_URL = 'br_ai_url';

export function getAiUrl() {
  return (localStorage.getItem(STORAGE_URL) || DEFAULT_URL).replace(/\/+$/, '');
}

export function setAiUrl(url) {
  const clean = (url || DEFAULT_URL).trim().replace(/\/+$/, '');
  localStorage.setItem(STORAGE_URL, clean);
  return clean;
}

export async function checkAiHealth() {
  const base = getAiUrl();
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 3000);
  try {
    const res = await fetch(`${base}/health`, { signal: ctrl.signal });
    if (!res.ok) return { online: false };
    const data = await res.json();
    return { online: true, ...data, baseUrl: base };
  } catch {
    return { online: false, baseUrl: base };
  } finally {
    clearTimeout(t);
  }
}

export async function listAiCameras() {
  const res = await fetch(`${getAiUrl()}/cameras`);
  if (!res.ok) throw new Error('No se pudieron consultar camaras locales');
  return (await res.json()).cameras || [];
}

export async function listAiSamples() {
  const res = await fetch(`${getAiUrl()}/samples`);
  if (!res.ok) return [];
  return (await res.json()).samples || [];
}

export async function analyzeSample(name, { conf = 0.25, model } = {}) {
  const qs = new URLSearchParams({ conf: String(conf) });
  if (model) qs.set('model', model);
  const res = await fetch(`${getAiUrl()}/analyze/sample/${encodeURIComponent(name)}?${qs}`, { method: 'POST' });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Error analizando muestra');
  return { ...(await res.json()), engine: 'yolov8' };
}

export async function analyzeImageFile(file, { conf = 0.25, model, description = '' } = {}) {
  const fd = new FormData();
  fd.append('file', file);
  if (description) fd.append('description', description);
  const qs = new URLSearchParams({ conf: String(conf) });
  if (model) qs.set('model', model);
  const res = await fetch(`${getAiUrl()}/analyze/image?${qs}`, { method: 'POST', body: fd });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Error analizando imagen');
  return { ...(await res.json()), engine: 'yolov8' };
}

export async function analyzeImageUrl(url, { conf = 0.25, model, description = '' } = {}) {
  const body = { url, conf, description };
  if (model) body.model = model;
  const res = await fetch(`${getAiUrl()}/analyze/url`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Error analizando URL');
  return { ...(await res.json()), engine: 'yolov8' };
}

export async function uploadVideoFile(file) {
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch(`${getAiUrl()}/upload/video`, { method: 'POST', body: fd });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || 'Error subiendo video');
  return res.json();
}

export function videoStreamUrl(videoId, { id, conf = 0.25, model, loop = true } = {}) {
  const qs = new URLSearchParams({ id, conf: String(conf), loop: String(loop) });
  if (model) qs.set('model', model);
  return `${getAiUrl()}/stream/video/${encodeURIComponent(videoId)}?${qs}`;
}

export function cameraStreamUrl(source, { id, conf = 0.25, model, detect = true } = {}) {
  const qs = new URLSearchParams({ source, id, conf: String(conf), detect: String(detect) });
  if (model) qs.set('model', model);
  return `${getAiUrl()}/stream/camera?${qs}`;
}

export async function getStreamStats(id) {
  const res = await fetch(`${getAiUrl()}/stream/stats?id=${encodeURIComponent(id)}`);
  return res.ok ? res.json() : null;
}

export function snapshotUrl(id) {
  return `${getAiUrl()}/stream/snapshot?id=${encodeURIComponent(id)}&t=${Date.now()}`;
}

export async function stopStream(id) {
  try {
    await fetch(`${getAiUrl()}/stream/stop?id=${encodeURIComponent(id)}`, { method: 'POST' });
  } catch { /* ignore */ }
}

// Respaldo textual cuando el servicio Python YOLOv8 no esta corriendo
export function fallbackAnalyzeIncident(incident) {
  const text = `${incident?.title || ''} ${incident?.description || ''}`.toLowerCase();
  let label = 'sin_dano';
  let confidence = 52;
  let severity = incident?.severity || 'media';
  if (/hueco|bache|crater|hundimiento|alcantarilla/.test(text) || incident?.category === 'hueco_via') {
    label = 'hueco'; confidence = 68;
    severity = /profundo|peligroso|enorme|accidente|critico/.test(text) ? 'critico' : 'alta';
  } else if (/grieta|fisura|rajadura/.test(text)) {
    label = 'grieta'; confidence = 64; severity = 'media';
  } else if (/deterioro|asfalto|pavimento|desgaste/.test(text)) {
    label = 'deterioro'; confidence = 60; severity = 'media';
  }
  return {
    label, confidence, severity, count: 0, potholes: 0, cracks: 0, area_pct: 0, detections: [],
    annotated: incident?.photo_url || null,
    engine: 'fallback',
    recommendation: 'Analisis basado en texto (servicio YOLOv8 apagado). Inicia ai-service/iniciar_ia.bat para inspeccion visual con vision computacional.',
  };
}
