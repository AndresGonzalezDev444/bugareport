// pages/AiDetectionPage.jsx
// HU1 - Analisis inteligente de fotografias (YOLOv8 + OpenCV) + deteccion en tiempo real (imagen, video, RTSP, camara local).
// Regla clave HU1: la IA solo sugiere clasificacion y severidad; NUNCA cambia el estado del reporte automaticamente.

import { useState, useEffect, useRef, useMemo } from 'react';
import {
  IconCamera, IconRefresh, IconCheck, IconX, IconAlert, IconDownload, IconValidate,
} from '../components/ui/Icons.jsx';
import { createStore } from '../services/dataStore.js';
import { useStore } from '../hooks/useStore.js';
import {
  checkAiHealth, getAiUrl, setAiUrl, listAiCameras, listAiSamples,
  analyzeSample, analyzeImageFile, analyzeImageUrl, uploadVideoFile,
  videoStreamUrl, cameraStreamUrl, getStreamStats, snapshotUrl, stopStream,
  fallbackAnalyzeIncident,
} from '../services/aiService.js';
import { logEvent } from '../services/systemLogger.js';
import { SeverityBadge, StatusBadge } from '../components/ui/Badge.jsx';
import { incidentId, formatDateTime } from '../utils/statusHelpers.js';
import { SourceTag, inputStyle, fmtFecha } from './s3ui.jsx';

const aiStore = createStore('ai_analyses', 'ai_analyses');

const LABELS = {
  hueco: 'Hueco / Bache',
  grieta: 'Grieta en pavimento',
  deterioro: 'Deterioro vial',
  sin_dano: 'Sin dano vial evidente',
};

const DECISION_STYLE = {
  pendiente: { bg: '#FEF3C7', color: '#92400E', label: 'Pendiente revision' },
  aceptada:  { bg: '#DCFCE7', color: '#166534', label: 'Aceptada' },
  modificada:{ bg: '#DBEAFE', color: '#1E40AF', label: 'Modificada' },
  rechazada: { bg: '#FEE2E2', color: '#991B1B', label: 'Rechazada' },
};

const TABS = [
  { id: 'reportes', label: 'Reportes ciudadanos (HU1)' },
  { id: 'archivo',  label: 'Subir imagen o video' },
  { id: 'camara',   label: 'Camara en vivo (RTSP / Local)' },
];

export default function AiDetectionPage({ incidents = [], onRegistrarAccion }) {
  const { rows: analyses, source: storeSource, add: addAnalysis, edit: editAnalysis } = useStore(aiStore);

  const [tab, setTab] = useState('reportes');
  const [health, setHealth] = useState({ online: false, models: [], default_model: '' });
  const [aiUrlInput, setAiUrlInput] = useState(getAiUrl);
  const [model, setModel] = useState('');
  const [conf, setConf] = useState(0.25);
  const [samples, setSamples] = useState([]);

  // Tab 1: Reportes ciudadanos
  const [selIncidentId, setSelIncidentId] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [repResult, setRepResult] = useState(null);
  const [repError, setRepError] = useState('');
  const [modLabel, setModLabel] = useState('hueco');
  const [modSev, setModSev] = useState('media');
  const [showModify, setShowModify] = useState(false);

  // Tab 2: Subir imagen o video
  const [fileBusy, setFileBusy] = useState(false);
  const [fileError, setFileError] = useState('');
  const [imgResult, setImgResult] = useState(null);
  const [vidStream, setVidStream] = useState(null); // { id, url, info }

  // Tab 3: Camara RTSP / Local
  const [camSourceType, setCamSourceType] = useState('rtsp'); // 'rtsp' | 'local'
  const [rtspUrl, setRtspUrl] = useState('');
  const [localCams, setLocalCams] = useState([]);
  const [selLocalCam, setSelLocalCam] = useState('0');
  const [camStream, setCamStream] = useState(null); // { id, url, label }
  const [camError, setCamError] = useState('');
  const [streamStats, setStreamStats] = useState(null);
  const activeStreamIdRef = useRef(null);

  const incidentsWithPhoto = useMemo(
    () => (incidents || []).filter(i => i.photo_url),
    [incidents]
  );
  const selectedIncident = useMemo(
    () => (incidents || []).find(i => i.id === selIncidentId) || incidentsWithPhoto[0] || incidents[0] || null,
    [incidents, incidentsWithPhoto, selIncidentId]
  );

  // Verificar estado del servicio IA al entrar
  async function refreshHealth() {
    const h = await checkAiHealth();
    setHealth(h);
    if (h.online) {
      setModel(prev => (prev && h.models?.includes(prev) ? prev : h.default_model || h.models?.[0] || ''));
      listAiSamples().then(setSamples).catch(() => {});
      listAiCameras().then(cams => {
        setLocalCams(cams);
        if (cams.length > 0) setSelLocalCam(String(cams[0].index));
      }).catch(() => {});
    }
  }

  useEffect(() => {
    refreshHealth();
    return () => {
      if (activeStreamIdRef.current) stopStream(activeStreamIdRef.current);
    };
  }, []);

  // Poll de estadisticas del stream activo (video o camara)
  const activeStreamId = vidStream?.id || camStream?.id || null;
  useEffect(() => {
    activeStreamIdRef.current = activeStreamId;
    if (!activeStreamId) { setStreamStats(null); return; }
    const iv = setInterval(async () => {
      try {
        const s = await getStreamStats(activeStreamId);
        if (s) setStreamStats(s);
      } catch { /* ignore */ }
    }, 1000);
    return () => clearInterval(iv);
  }, [activeStreamId]);

  async function detenerStreams() {
    if (vidStream?.id) await stopStream(vidStream.id);
    if (camStream?.id) await stopStream(camStream.id);
    setVidStream(null);
    setCamStream(null);
    setStreamStats(null);
  }

  // ---- TAB 1: Analizar incidente ciudadano ----
  async function handleAnalyzeIncident(inc) {
    if (!inc) return;
    setAnalyzing(true);
    setRepError('');
    setShowModify(false);
    try {
      let res;
      if (health.online && inc.photo_url) {
        try {
          res = await analyzeImageUrl(inc.photo_url, {
            conf,
            model: model || undefined,
            description: `${inc.title || ''} ${inc.description || ''}`,
          });
        } catch (err) {
          logEvent({ component: 'ai-service', operation: 'analyze_url', message: err.message });
          res = fallbackAnalyzeIncident(inc);
          setRepError(`No se pudo procesar la URL con YOLOv8 (${err.message}). Se aplico analisis textual de respaldo.`);
        }
      } else {
        res = fallbackAnalyzeIncident(inc);
      }

      const saved = await addAnalysis({
        incident_id: inc.id,
        label: res.label,
        confidence: res.confidence,
        severity_suggested: res.severity,
        detections: res.detections || [],
        decision: 'pendiente',
      });
      setRepResult({ ...res, analysisId: saved?.id, incidentId: inc.id });
      setModLabel(res.label);
      setModSev(res.severity);
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleDecision(decision) {
    if (!repResult?.analysisId) return;
    const final_label = decision === 'modificada' ? modLabel : repResult.label;
    const final_severity = decision === 'modificada' ? modSev : repResult.severity;
    await editAnalysis(repResult.analysisId, {
      decision,
      final_label: decision === 'rechazada' ? null : final_label,
      final_severity: decision === 'rechazada' ? null : final_severity,
      decided_by: 'Admin',
      decided_at: new Date().toISOString(),
    });
    // Nota HU1: se registra en historial, pero NO se altera el estado del incidente
    onRegistrarAccion?.(repResult.incidentId, {
      action: `ia_${decision}`,
      oldValue: `${LABELS[repResult.label] || repResult.label} (${repResult.confidence}%)`,
      newValue: decision === 'rechazada' ? 'Sugerencia rechazada' : `${LABELS[final_label] || final_label} · sev. ${final_severity}`,
      adminName: 'Admin',
      notes: 'Validacion humana del analisis IA (sin cambio automatico de estado)',
    });
    setRepResult(prev => (prev ? { ...prev, decision, final_label, final_severity } : prev));
    setShowModify(false);
  }

  // ---- TAB 2: Subir imagen o video ----
  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setFileError('');
    await detenerStreams();

    if (!health.online) {
      setFileError('El servicio local de IA (puerto 8001) no esta conectado. Ejecuta ai-service/iniciar_ia.bat y haz clic en Reintentar.');
      return;
    }

    setFileBusy(true);
    try {
      if (file.type.startsWith('image/')) {
        setVidStream(null);
        const res = await analyzeImageFile(file, { conf, model: model || undefined });
        setImgResult({ ...res, filename: file.name });
      } else if (file.type.startsWith('video/')) {
        setImgResult(null);
        const info = await uploadVideoFile(file);
        const sid = `vid-${Date.now()}`;
        const url = videoStreamUrl(info.video_id, { id: sid, conf, model: model || undefined, loop: true });
        setVidStream({ id: sid, url, info, filename: file.name });
      } else {
        setFileError('Formato no soportado. Selecciona una imagen (JPG/PNG) o un video (MP4/AVI/MOV/MKV/WEBM).');
      }
    } catch (err) {
      setFileError(err.message);
      logEvent({ component: 'ai-service', operation: 'upload', message: err.message });
    } finally {
      setFileBusy(false);
    }
  }

  async function handleRunSample(name) {
    setFileError('');
    await detenerStreams();
    setFileBusy(true);
    try {
      const res = await analyzeSample(name, { conf, model: model || undefined });
      setImgResult({ ...res, filename: name });
    } catch (err) {
      setFileError(err.message);
    } finally {
      setFileBusy(false);
    }
  }

  // ---- TAB 3: Camara en vivo ----
  async function handleStartCamera() {
    setCamError('');
    if (!health.online) {
      setCamError('Inicia primero el servicio IA (ai-service/iniciar_ia.bat) para procesar streams RTSP y camaras locales con OpenCV + YOLOv8.');
      return;
    }
    const source = camSourceType === 'rtsp' ? rtspUrl.trim() : selLocalCam;
    if (!source) { setCamError('Ingresa una URL RTSP/HTTP o selecciona una camara local.'); return; }
    await detenerStreams();
    const sid = `cam-${Date.now()}`;
    const url = cameraStreamUrl(source, { id: sid, conf, model: model || undefined, detect: true });
    setCamStream({ id: sid, url, label: camSourceType === 'rtsp' ? source : `Camara local ${source}` });
  }

  function handleSaveUrl() {
    setAiUrl(aiUrlInput);
    refreshHealth();
  }

  const latestAnalysisByIncident = useMemo(() => {
    const map = {};
    analyses.forEach(a => {
      if (a.incident_id && !map[a.incident_id]) map[a.incident_id] = a;
    });
    return map;
  }, [analyses]);

  return (
    <>
      <div className="page-sub-header">
        <div className="page-heading">
          <h1>Deteccion de Baches con IA</h1>
          <div className="page-heading-sub">
            Vision computacional YOLOv8 + OpenCV para analisis de reportes, videos y camaras en vivo · <SourceTag source={storeSource} />
          </div>
        </div>
        <div className="page-actions" style={{ gap: 8, flexWrap: 'wrap' }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 10px',
            borderRadius: 'var(--radius-pill)', fontSize: '0.75rem', fontWeight: 700,
            background: health.online ? '#DCFCE7' : '#FEE2E2',
            color: health.online ? '#166534' : '#991B1B',
          }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: health.online ? '#16A34A' : '#DC2626' }} />
            {health.online ? 'Servicio IA conectado' : 'Servicio IA apagado'}
          </span>
          <button className="btn btn-outline" onClick={refreshHealth}>
            <IconRefresh size={13} /> Verificar servicio
          </button>
        </div>
      </div>

      <div className="page-content">
        {/* Barra de configuracion del motor IA */}
        <div className="card" style={{ padding: '12px 16px', marginBottom: 16 }}>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>Motor IA:</span>
              <input
                value={aiUrlInput}
                onChange={e => setAiUrlInput(e.target.value)}
                style={{ ...inputStyle, width: 195, padding: '4px 8px', fontSize: '0.78rem', fontFamily: 'JetBrains Mono, monospace' }}
              />
              <button className="btn btn-ghost" style={{ padding: '4px 8px', fontSize: '0.75rem' }} onClick={handleSaveUrl}>Aplicar</button>
            </div>

            {health.online && health.models?.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>Modelo:</span>
                <select className="select-filter" value={model} onChange={e => setModel(e.target.value)} style={{ fontSize: '0.78rem' }}>
                  {health.models.map(m => (
                    <option key={m} value={m}>
                      {m.includes('rdd') ? `${m} (Baches + Grietas)` : `${m} (Baches Smartathon — rapido)`}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>
                Confianza min.: {Math.round(conf * 100)}%
              </span>
              <input type="range" min="0.15" max="0.75" step="0.05" value={conf} onChange={e => setConf(parseFloat(e.target.value))} style={{ width: 110 }} />
            </div>
          </div>

          {!health.online && (
            <div style={{ marginTop: 10, padding: '8px 12px', background: '#FEF3C7', borderRadius: 'var(--radius-sm)', fontSize: '0.78rem', color: '#92400E', display: 'flex', alignItems: 'center', gap: 8 }}>
              <IconAlert size={14} />
              <span>
                Para activar deteccion visual YOLOv8 en fotos, videos y camaras RTSP, ejecuta{' '}
                <code style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: 700 }}>ai-service\iniciar_ia.bat</code>{' '}
                (o <code style={{ fontFamily: 'JetBrains Mono, monospace' }}>python -m uvicorn main:app --port 8001</code> en la carpeta <code>ai-service</code>).
              </span>
            </div>
          )}
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 6, marginBottom: 16, borderBottom: '1px solid var(--border-soft)' }}>
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              style={{
                padding: '9px 16px', border: 'none', cursor: 'pointer', fontSize: '0.8125rem', fontWeight: 700,
                background: tab === t.id ? 'rgba(91,5,16,0.08)' : 'transparent',
                color: tab === t.id ? 'var(--color-primary)' : 'var(--color-text-muted)',
                borderBottom: tab === t.id ? '2px solid var(--color-primary)' : '2px solid transparent',
                borderRadius: '6px 6px 0 0',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ===================== TAB 1: REPORTES CIUDADANOS ===================== */}
        {tab === 'reportes' && (
          <div style={{ display: 'grid', gridTemplateColumns: '340px 1fr', gap: 16, alignItems: 'start' }}>
            {/* Lista de incidentes */}
            <div className="card" style={{ maxHeight: 620, overflowY: 'auto' }}>
              <div className="card-header">
                <div>
                  <div className="card-title">Reportes para analisis ({incidents.length})</div>
                  <div className="card-subtitle">Selecciona un reporte y ejecuta la IA</div>
                </div>
              </div>
              {incidents.length === 0 ? (
                <div className="empty-state" style={{ padding: 32 }}>Sin reportes cargados</div>
              ) : (
                incidents.map(inc => {
                  const isSel = selectedIncident?.id === inc.id;
                  const prevA = latestAnalysisByIncident[inc.id];
                  const dec = prevA ? DECISION_STYLE[prevA.decision] : null;
                  return (
                    <div
                      key={inc.id}
                      onClick={() => { setSelIncidentId(inc.id); setRepResult(null); setRepError(''); setShowModify(false); }}
                      style={{
                        padding: '10px 14px', borderBottom: '1px solid var(--border-soft)', cursor: 'pointer',
                        background: isSel ? 'rgba(91,5,16,0.06)' : 'transparent',
                        borderLeft: isSel ? '3px solid var(--color-primary)' : '3px solid transparent',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.7rem', fontWeight: 700, color: 'var(--color-primary)' }}>
                          {incidentId(inc.id)}
                        </span>
                        {dec && (
                          <span style={{ fontSize: '0.62rem', fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: dec.bg, color: dec.color }}>
                            {dec.label}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-navy)', marginBottom: 4 }}>
                        {inc.title}
                      </div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: '0.68rem', color: 'var(--color-text-muted)' }}>
                        <span>{inc.photo_url ? 'Con foto' : 'Sin foto'}</span>
                        <span>·</span>
                        <span>{inc.quadrant || 'Sin cuadrante'}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Panel de analisis y validacion humana */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {selectedIncident && (
                <div className="card" style={{ padding: 20 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
                    <div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontFamily: 'JetBrains Mono, monospace', fontWeight: 700, color: 'var(--color-primary)', fontSize: '0.78rem' }}>
                          {incidentId(selectedIncident.id)}
                        </span>
                        <StatusBadge status={selectedIncident.status} />
                        <SeverityBadge severity={selectedIncident.severity} />
                      </div>
                      <div style={{ fontFamily: 'Montserrat, sans-serif', fontWeight: 700, fontSize: '1.05rem', color: 'var(--color-navy)' }}>
                        {selectedIncident.title}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginTop: 4 }}>
                        {selectedIncident.description || 'Sin descripcion adicional.'}
                      </div>
                    </div>
                    <button
                      className="btn btn-primary"
                      onClick={() => handleAnalyzeIncident(selectedIncident)}
                      disabled={analyzing}
                      style={{ whiteSpace: 'nowrap' }}
                    >
                      <IconCamera size={14} />
                      {analyzing ? 'Analizando...' : 'Analizar con IA'}
                    </button>
                  </div>

                  {repError && (
                    <div style={{ padding: '8px 12px', background: '#FEF3C7', color: '#92400E', borderRadius: 6, fontSize: '0.78rem', marginBottom: 12 }}>
                      {repError}
                    </div>
                  )}

                  {/* Vista lado a lado: original vs resultado IA */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                    <div>
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-text-muted)', marginBottom: 6 }}>
                        Fotografia del ciudadano
                      </div>
                      {selectedIncident.photo_url ? (
                        <img
                          src={selectedIncident.photo_url}
                          alt="Reporte"
                          loading="lazy"
                          style={{ width: '100%', height: 240, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border-soft)' }}
                        />
                      ) : (
                        <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-header)', borderRadius: 8, color: 'var(--color-text-muted)', fontSize: '0.8rem' }}>
                          Reporte sin fotografia adjunta
                        </div>
                      )}
                    </div>

                    <div>
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-text-muted)', marginBottom: 6 }}>
                        Deteccion visual IA
                      </div>
                      {repResult?.annotated ? (
                        <img
                          src={repResult.annotated}
                          alt="Resultado IA"
                          style={{ width: '100%', height: 240, objectFit: 'cover', borderRadius: 8, border: '2px solid var(--color-primary)' }}
                        />
                      ) : (
                        <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-header)', borderRadius: 8, color: 'var(--color-text-muted)', fontSize: '0.8rem', textAlign: 'center', padding: 16 }}>
                          Haz clic en "Analizar con IA" para detectar baches, grietas y estimar severidad
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Tarjeta de sugerencia + validacion humana */}
                  {repResult && (
                    <div style={{ marginTop: 16, padding: 16, background: 'var(--bg-header)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-medium)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
                        <div style={{ fontWeight: 700, color: 'var(--color-navy)', fontSize: '0.9rem' }}>
                          Sugerencia del modelo ({repResult.engine === 'yolov8' ? `YOLOv8 · ${repResult.inference_ms || 0} ms` : 'Respaldo textual'})
                        </div>
                        <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', fontStyle: 'italic' }}>
                          Solo sugerencia — nunca cambia el estado automaticamente
                        </span>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 12 }}>
                        <div className="card" style={{ padding: 10 }}>
                          <div style={{ fontSize: '0.65rem', color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>Clasificacion</div>
                          <div style={{ fontWeight: 700, color: 'var(--color-navy)', fontSize: '0.9rem', marginTop: 2 }}>{LABELS[repResult.label] || repResult.label}</div>
                        </div>
                        <div className="card" style={{ padding: 10 }}>
                          <div style={{ fontSize: '0.65rem', color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>Confianza</div>
                          <div style={{ fontWeight: 700, color: 'var(--color-primary)', fontSize: '0.9rem', marginTop: 2 }}>{repResult.confidence}%</div>
                        </div>
                        <div className="card" style={{ padding: 10 }}>
                          <div style={{ fontSize: '0.65rem', color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>Severidad sugerida</div>
                          <div style={{ marginTop: 4 }}><SeverityBadge severity={repResult.severity} /></div>
                        </div>
                        <div className="card" style={{ padding: 10 }}>
                          <div style={{ fontSize: '0.65rem', color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>Hallazgos</div>
                          <div style={{ fontWeight: 700, color: 'var(--color-navy)', fontSize: '0.9rem', marginTop: 2 }}>
                            {repResult.count || 0} ({repResult.area_pct || 0}% area)
                          </div>
                        </div>
                      </div>

                      <div style={{ fontSize: '0.82rem', color: 'var(--color-text-dark)', marginBottom: 14 }}>
                        <strong>Recomendacion:</strong> {repResult.recommendation}
                      </div>

                      {/* Acciones humanas: Aceptar / Modificar / Rechazar */}
                      {repResult.decision && repResult.decision !== 'pendiente' ? (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 12px', borderRadius: 6, ...DECISION_STYLE[repResult.decision], fontWeight: 700, fontSize: '0.8rem' }}>
                          <IconCheck size={13} />
                          Decision registrada: {DECISION_STYLE[repResult.decision].label}
                          {repResult.final_label && ` (${LABELS[repResult.final_label]} · ${repResult.final_severity})`}
                        </div>
                      ) : (
                        <>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <button className="btn btn-primary" onClick={() => handleDecision('aceptada')}>
                              <IconCheck size={13} /> Aceptar sugerencia
                            </button>
                            <button className="btn btn-outline" onClick={() => setShowModify(s => !s)}>
                              <IconValidate size={13} /> Modificar clasificacion
                            </button>
                            <button className="btn btn-danger" onClick={() => handleDecision('rechazada')}>
                              <IconX size={13} /> Rechazar
                            </button>
                          </div>

                          {showModify && (
                            <div style={{ marginTop: 12, padding: 12, background: '#fff', borderRadius: 8, border: '1px solid var(--border-medium)', display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                              <div>
                                <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--color-text-muted)', marginBottom: 4 }}>CLASIFICACION FINAL</div>
                                <select className="select-filter" value={modLabel} onChange={e => setModLabel(e.target.value)}>
                                  {Object.entries(LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                                </select>
                              </div>
                              <div>
                                <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--color-text-muted)', marginBottom: 4 }}>SEVERIDAD FINAL</div>
                                <select className="select-filter" value={modSev} onChange={e => setModSev(e.target.value)}>
                                  {['baja', 'media', 'alta', 'critico'].map(s => <option key={s} value={s}>{s}</option>)}
                                </select>
                              </div>
                              <button className="btn btn-primary" onClick={() => handleDecision('modificada')}>
                                Guardar correccion
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Historial de analisis IA */}
              <div className="card" style={{ overflow: 'hidden' }}>
                <div className="card-header">
                  <div>
                    <div className="card-title">Historial de analisis IA ({analyses.length})</div>
                    <div className="card-subtitle">Registro de sugerencias y decisiones administrativas</div>
                  </div>
                </div>
                {analyses.length === 0 ? (
                  <div className="empty-state" style={{ padding: 28 }}>Aun no hay analisis registrados</div>
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Incidente</th>
                        <th>Sugerencia IA</th>
                        <th>Confianza</th>
                        <th>Severidad</th>
                        <th>Decision humana</th>
                        <th>Fecha</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analyses.slice(0, 12).map(a => {
                        const d = DECISION_STYLE[a.decision] || DECISION_STYLE.pendiente;
                        return (
                          <tr key={a.id}>
                            <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.75rem' }}>{a.incident_id ? incidentId(a.incident_id) : '—'}</td>
                            <td>{LABELS[a.final_label || a.label] || a.label}</td>
                            <td>{a.confidence}%</td>
                            <td><SeverityBadge severity={a.final_severity || a.severity_suggested} /></td>
                            <td>
                              <span style={{ padding: '2px 8px', borderRadius: 4, fontSize: '0.72rem', fontWeight: 700, background: d.bg, color: d.color }}>
                                {d.label}
                              </span>
                            </td>
                            <td style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>{fmtFecha(a.created_at)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ===================== TAB 2: SUBIR IMAGEN O VIDEO ===================== */}
        {tab === 'archivo' && (
          <div className="card" style={{ padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
              <div>
                <div className="card-title">Deteccion de baches en imagen o video</div>
                <div className="card-subtitle">Sube una foto (JPG/PNG) o un video vial (MP4/AVI/MOV/MKV/WEBM) para detectar baches y grietas en tiempo real</div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
                  <IconCamera size={14} />
                  {fileBusy ? 'Procesando...' : 'Seleccionar imagen o video'}
                  <input type="file" accept="image/*,video/*" onChange={handleFileUpload} style={{ display: 'none' }} disabled={fileBusy} />
                </label>
                {samples.map(s => (
                  <button key={s} className="btn btn-outline" onClick={() => handleRunSample(s)} disabled={fileBusy || !health.online}>
                    Probar {s}
                  </button>
                ))}
                {vidStream && (
                  <button className="btn btn-danger" onClick={detenerStreams}>
                    <IconX size={13} /> Detener video
                  </button>
                )}
              </div>
            </div>

            {fileError && (
              <div style={{ padding: '10px 14px', background: '#FEE2E2', color: '#991B1B', borderRadius: 8, fontSize: '0.82rem', marginBottom: 14 }}>
                {fileError}
              </div>
            )}

            {/* Resultado de imagen */}
            {imgResult && (
              <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 18, alignItems: 'start' }}>
                <img src={imgResult.annotated} alt={imgResult.filename} style={{ width: '100%', maxHeight: 520, objectFit: 'contain', background: '#111', borderRadius: 10 }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--color-navy)' }}>{imgResult.filename}</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div className="card" style={{ padding: 12 }}><div style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)' }}>CLASIFICACION</div><div style={{ fontWeight: 700, marginTop: 2 }}>{LABELS[imgResult.label] || imgResult.label}</div></div>
                    <div className="card" style={{ padding: 12 }}><div style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)' }}>CONFIANZA MAX.</div><div style={{ fontWeight: 700, color: 'var(--color-primary)', marginTop: 2 }}>{imgResult.confidence}%</div></div>
                    <div className="card" style={{ padding: 12 }}><div style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)' }}>DETECCIONES</div><div style={{ fontWeight: 700, marginTop: 2 }}>{imgResult.count} ({imgResult.potholes || 0} baches, {imgResult.cracks || 0} grietas)</div></div>
                    <div className="card" style={{ padding: 12 }}><div style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)' }}>SEVERIDAD</div><div style={{ marginTop: 4 }}><SeverityBadge severity={imgResult.severity} /></div></div>
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--color-text-dark)', padding: 12, background: 'var(--bg-header)', borderRadius: 8 }}>
                    {imgResult.recommendation}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>
                    Tiempo de inferencia: {imgResult.inference_ms} ms · Area afectada: {imgResult.area_pct}% · Modelo: {imgResult.model}
                  </div>
                  <a href={imgResult.annotated} download={`deteccion-${imgResult.filename}.jpg`} className="btn btn-outline" style={{ textDecoration: 'none', alignSelf: 'flex-start' }}>
                    <IconDownload size={13} /> Descargar imagen anotada
                  </a>
                </div>
              </div>
            )}

            {/* Resultado de video en tiempo real */}
            {vidStream && (
              <div>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12, alignItems: 'center' }}>
                  <span style={{ fontWeight: 700, color: 'var(--color-navy)', fontSize: '0.88rem' }}>{vidStream.filename}</span>
                  {streamStats && (
                    <>
                      <span style={{ padding: '4px 10px', borderRadius: 6, background: '#FEF3C7', color: '#92400E', fontSize: '0.78rem', fontWeight: 700 }}>
                        En cuadro: {streamStats.count}
                      </span>
                      <span style={{ padding: '4px 10px', borderRadius: 6, background: '#FEE2E2', color: '#991B1B', fontSize: '0.78rem', fontWeight: 700 }}>
                        Maximo simultaneo: {streamStats.max_count}
                      </span>
                      <span style={{ padding: '4px 10px', borderRadius: 6, background: '#DBEAFE', color: '#1E40AF', fontSize: '0.78rem', fontWeight: 700 }}>
                        Frames con baches: {streamStats.frames_with_potholes} / {streamStats.frames}
                      </span>
                      <span style={{ fontSize: '0.76rem', color: 'var(--color-text-muted)', fontFamily: 'JetBrains Mono, monospace' }}>
                        {streamStats.fps} FPS
                      </span>
                    </>
                  )}
                  <a href={snapshotUrl(vidStream.id)} download={`captura-video-${Date.now()}.jpg`} className="btn btn-outline" style={{ marginLeft: 'auto', textDecoration: 'none', fontSize: '0.78rem' }}>
                    <IconDownload size={13} /> Capturar cuadro
                  </a>
                </div>
                <img
                  src={vidStream.url}
                  alt="Deteccion de video en vivo"
                  style={{ width: '100%', maxHeight: 540, objectFit: 'contain', background: '#000', borderRadius: 10, display: 'block' }}
                />
              </div>
            )}

            {!imgResult && !vidStream && (
              <div className="empty-state" style={{ padding: 56 }}>
                <IconCamera size={36} style={{ opacity: 0.35, marginBottom: 8 }} />
                <div className="empty-state-title">Sube una imagen o video de una via</div>
                <div className="empty-state-sub">El modelo YOLOv8 marcara baches y grietas en tiempo real. Tambien puedes probar con las imagenes de muestra de arriba.</div>
              </div>
            )}
          </div>
        )}

        {/* ===================== TAB 3: CAMARA EN VIVO (RTSP / LOCAL) ===================== */}
        {tab === 'camara' && (
          <div className="card" style={{ padding: 22 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ display: 'flex', gap: 4 }}>
                {[{ id: 'rtsp', label: 'Camara IP / RTSP' }, { id: 'local', label: 'Camara local (Webcam)' }].map(opt => (
                  <button
                    key={opt.id}
                    className={camSourceType === opt.id ? 'btn btn-primary' : 'btn btn-outline'}
                    onClick={() => setCamSourceType(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {camSourceType === 'rtsp' ? (
                <input
                  value={rtspUrl}
                  onChange={e => setRtspUrl(e.target.value)}
                  placeholder="rtsp://usuario:clave@192.168.1.50:554/stream1  o  http://ip:8080/video"
                  style={{ ...inputStyle, flex: 1, minWidth: 280, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.8rem' }}
                />
              ) : (
                <select className="select-filter" value={selLocalCam} onChange={e => setSelLocalCam(e.target.value)} style={{ minWidth: 220 }}>
                  {localCams.length > 0
                    ? localCams.map(c => <option key={c.index} value={String(c.index)}>{c.name}</option>)
                    : <option value="0">Camara local 0 (predeterminada)</option>}
                </select>
              )}

              <button className="btn btn-primary" onClick={handleStartCamera} disabled={!health.online}>
                <IconCamera size={14} /> Iniciar deteccion en vivo
              </button>
              {camStream && (
                <button className="btn btn-danger" onClick={detenerStreams}>
                  <IconX size={13} /> Detener
                </button>
              )}
            </div>

            {camError && (
              <div style={{ padding: '10px 14px', background: '#FEE2E2', color: '#991B1B', borderRadius: 8, fontSize: '0.82rem', marginBottom: 14 }}>
                {camError}
              </div>
            )}

            {camStream ? (
              <div>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12, alignItems: 'center' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.82rem', color: '#DC2626' }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#DC2626' }} />
                    EN VIVO · {camStream.label}
                  </span>
                  {streamStats && (
                    <>
                      <span style={{ padding: '4px 10px', borderRadius: 6, background: '#FEF3C7', color: '#92400E', fontSize: '0.78rem', fontWeight: 700 }}>
                        Baches en cuadro: {streamStats.count}
                      </span>
                      <span style={{ padding: '4px 10px', borderRadius: 6, background: '#DBEAFE', color: '#1E40AF', fontSize: '0.78rem', fontWeight: 700 }}>
                        Frames con dano: {streamStats.frames_with_potholes}
                      </span>
                      <span style={{ fontSize: '0.76rem', color: 'var(--color-text-muted)', fontFamily: 'JetBrains Mono, monospace' }}>
                        {streamStats.fps} FPS
                      </span>
                    </>
                  )}
                  <a href={snapshotUrl(camStream.id)} download={`captura-camara-${Date.now()}.jpg`} className="btn btn-outline" style={{ marginLeft: 'auto', textDecoration: 'none', fontSize: '0.78rem' }}>
                    <IconDownload size={13} /> Capturar evidencia
                  </a>
                </div>
                <img
                  src={camStream.url}
                  alt="Stream camara con IA"
                  style={{ width: '100%', maxHeight: 540, objectFit: 'contain', background: '#000', borderRadius: 10, display: 'block' }}
                  onError={() => setCamError('No se pudo conectar al stream. Verifica la URL RTSP/HTTP o que la camara no este en uso por otra aplicacion.')}
                />
              </div>
            ) : (
              <div className="empty-state" style={{ padding: 56 }}>
                <IconCamera size={36} style={{ opacity: 0.35, marginBottom: 8 }} />
                <div className="empty-state-title">Conecta tu camara RTSP, IP Webcam o camara local</div>
                <div className="empty-state-sub">
                  OpenCV lee el stream RTSP/HTTP/webcam en tiempo real y YOLOv8 detecta los baches sobre cada fotograma.
                  Tip: con la app Android "IP Webcam" puedes usar <code>http://IP-DEL-CELULAR:8080/video</code>.
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
