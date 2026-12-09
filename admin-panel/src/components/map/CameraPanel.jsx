import { useState, useRef, useEffect } from 'react';
import { IconCamera, IconClose, IconAlert } from '../ui/Icons.jsx';
import { checkAiHealth, cameraStreamUrl, stopStream, listAiCameras } from '../../services/aiService.js';

const CAMARAS_DEMO = [
  { id: 'cam-01', nombre: 'Plaza de los Fundadores', cuadrante: 'Q-01', estado: 'activa', url: null, tipo: 'demo' },
  { id: 'cam-02', nombre: 'Terminal de Transportes', cuadrante: 'Q-03', estado: 'activa', url: null, tipo: 'demo' },
  { id: 'cam-03', nombre: 'Avenida El Ferrocarril', cuadrante: 'Q-07', estado: 'inactiva', url: null, tipo: 'demo' },
  { id: 'cam-04', nombre: 'Barrio El Jardin', cuadrante: 'Q-06', estado: 'activa', url: null, tipo: 'demo' },
];

function CamCard({ cam, onConectar }) {
  return (
    <div style={{
      padding: '10px 12px', borderBottom: '1px solid var(--color-border)',
      display: 'flex', alignItems: 'center', gap: 10,
    }}>
      <div style={{
        width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
        background: cam.estado === 'activa' ? '#15803D' : '#9CA3AF',
        boxShadow: cam.estado === 'activa' ? '0 0 6px #15803D' : 'none',
      }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {cam.nombre}
        </div>
        <div style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)' }}>{cam.cuadrante} · {cam.estado}</div>
      </div>
      <button
        onClick={() => onConectar(cam)}
        className="btn btn-outline"
        style={{ fontSize: '0.7rem', padding: '3px 8px', flexShrink: 0 }}
        disabled={cam.estado === 'inactiva'}
      >
        Ver
      </button>
    </div>
  );
}

export default function CameraPanel() {
  const [camaras,      setCamaras]      = useState(CAMARAS_DEMO);
  const [camActiva,    setCamActiva]    = useState(null);
  const [sourceType,   setSourceType]   = useState('ip'); // 'ip' | 'local'
  const [urlInput,     setUrlInput]     = useState('');
  const [nombreInput,  setNombreInput]  = useState('');
  const [errorMsg,     setErrorMsg]     = useState('');
  const [localDevices, setLocalDevices] = useState([]);
  const [localSel,     setLocalSel]     = useState('');
  const [aiOnline,     setAiOnline]     = useState(false);
  const [detectIA,     setDetectIA]     = useState(true);
  const [aiLocalCams,  setAiLocalCams]  = useState([]);
  const videoRef  = useRef(null);
  const streamRef = useRef(null);
  const aiSidRef  = useRef(null);

  useEffect(() => {
    navigator.mediaDevices?.enumerateDevices()
      .then(devs => setLocalDevices(devs.filter(d => d.kind === 'videoinput')))
      .catch(() => {});

    checkAiHealth().then(h => {
      setAiOnline(h.online);
      if (h.online) listAiCameras().then(setAiLocalCams).catch(() => {});
    });

    return () => {
      if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
      if (aiSidRef.current) stopStream(aiSidRef.current);
    };
  }, []);

  function detenerStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (aiSidRef.current) {
      stopStream(aiSidRef.current);
      aiSidRef.current = null;
    }
  }

  function conectarCamaraLista(cam) {
    detenerStream();
    setErrorMsg('');
    if (cam.tipo === 'ip' && cam.url) {
      abrirStreamIP(cam.url, cam.nombre);
    } else {
      setCamActiva({ ...cam, modo: 'demo' });
    }
  }

  function abrirStreamIP(rawUrl, nombre) {
    const clean = rawUrl.trim();
    const isRtsp = clean.toLowerCase().startsWith('rtsp://') || clean.toLowerCase().startsWith('rtsps://');
    if (isRtsp && !aiOnline) {
      setErrorMsg('Los navegadores no reproducen RTSP directamente. Inicia ai-service/iniciar_ia.bat para ver camaras RTSP con deteccion IA.');
      return;
    }
    if (aiOnline && (isRtsp || detectIA)) {
      const sid = `map-ip-${Date.now()}`;
      aiSidRef.current = sid;
      const streamUrl = cameraStreamUrl(clean, { id: sid, detect: detectIA });
      setCamActiva({ id: sid, nombre: nombre || clean, cuadrante: 'IP', estado: 'activa', url: streamUrl, tipo: 'ip', modo: 'ip' });
    } else {
      setCamActiva({ id: `cam-ip-${Date.now()}`, nombre: nombre || clean, cuadrante: 'IP', estado: 'activa', url: clean, tipo: 'ip', modo: 'ip' });
    }
  }

  function conectarIP() {
    if (!urlInput.trim()) { setErrorMsg('Ingresa una URL de camara valida.'); return; }
    detenerStream();
    setErrorMsg('');
    abrirStreamIP(urlInput, nombreInput);
  }

  function conectarLocal() {
    detenerStream();
    setErrorMsg('');

    // Si el servicio IA esta activo y detectIA esta encendido, usar OpenCV para mostrar bounding boxes en vivo
    if (aiOnline && detectIA) {
      const idx = aiLocalCams[0]?.index ?? 0;
      const sid = `map-loc-${Date.now()}`;
      aiSidRef.current = sid;
      const streamUrl = cameraStreamUrl(String(idx), { id: sid, detect: true });
      setCamActiva({ id: sid, nombre: `Camara local ${idx} (IA)`, cuadrante: 'LOCAL', estado: 'activa', url: streamUrl, tipo: 'ip', modo: 'ip' });
      return;
    }

    const constraints = localSel ? { video: { deviceId: { exact: localSel } } } : { video: true };
    navigator.mediaDevices?.getUserMedia(constraints)
      .then(stream => {
        streamRef.current = stream;
        setCamActiva({
          id: 'local',
          nombre: localDevices.find(d => d.deviceId === localSel)?.label || 'Camara local',
          cuadrante: 'LOCAL', estado: 'activa', tipo: 'local', modo: 'local',
        });
        setTimeout(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch(() => {});
          }
        }, 60);
      })
      .catch(() => setErrorMsg('No se pudo acceder a la camara local. Verifica permisos del navegador.'));
  }

  function cerrarCamara() {
    detenerStream();
    setCamActiva(null);
  }

  const agregarIPAlista = () => {
    if (!urlInput.trim()) return;
    const nueva = {
      id: `cam-ip-${Date.now()}`,
      nombre: nombreInput || `Camara IP ${camaras.length + 1}`,
      cuadrante: 'IP',
      estado: 'activa',
      url: urlInput.trim(),
      tipo: 'ip',
    };
    setCamaras(prev => [...prev, nueva]);
    setUrlInput('');
    setNombreInput('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div style={{ padding: '12px 14px 10px', borderBottom: '1px solid var(--color-border)', background: 'var(--color-bg-card)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <IconCamera size={14} />
            <span style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--color-navy)' }}>Camaras Publicas en Vivo</span>
          </div>
          <span style={{ fontSize: '0.62rem', fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: aiOnline ? '#DCFCE7' : '#F3F4F6', color: aiOnline ? '#166534' : '#6B7280' }}>
            {aiOnline ? 'IA lista' : 'Sin IA'}
          </span>
        </div>
        <div style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)', marginTop: 3 }}>
          Vigilancia urbana — Guadalajara de Buga
        </div>
      </div>

      {camActiva && (
        <div style={{ background: '#000', position: 'relative', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 10px', background: 'rgba(0,0,0,0.8)', position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10 }}>
            <span style={{ color: '#fff', fontSize: '0.68rem', fontWeight: 600 }}>{camActiva.nombre} · {camActiva.cuadrante}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#EF4444', animation: 'pulse 1.5s infinite' }} />
                <span style={{ color: '#EF4444', fontSize: '0.6rem', fontWeight: 700, letterSpacing: '0.08em' }}>EN VIVO</span>
              </div>
              <button onClick={cerrarCamara} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#fff', display: 'flex', alignItems: 'center' }}>
                <IconClose size={12} />
              </button>
            </div>
          </div>

          {camActiva.modo === 'ip' && (
            <img
              src={camActiva.url}
              alt="feed"
              style={{ width: '100%', height: 190, objectFit: 'cover', display: 'block', marginTop: 28 }}
              onError={() => setErrorMsg('No se pudo conectar al stream. Verifica la URL y que el servicio IA este activo.')}
            />
          )}

          {camActiva.modo === 'local' && (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              style={{ width: '100%', height: 190, objectFit: 'cover', display: 'block', marginTop: 28, transform: 'scaleX(-1)' }}
            />
          )}

          {camActiva.modo === 'demo' && (
            <div style={{ width: '100%', height: 180, background: 'linear-gradient(135deg, #0f2027, #203a43, #2c5364)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 8, marginTop: 28 }}>
              <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: '0.72rem', fontWeight: 600, textAlign: 'center' }}>
                FEED DEMO — {camActiva.nombre}
              </div>
              <div style={{ fontSize: '0.62rem', color: 'rgba(255,255,255,0.45)', textAlign: 'center', padding: '0 12px' }}>
                Conecta una URL RTSP/HTTP o camara local abajo para ver deteccion real
              </div>
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div style={{ padding: '7px 12px', background: 'rgba(185,28,28,0.1)', borderBottom: '1px solid rgba(185,28,28,0.2)', display: 'flex', gap: 7, alignItems: 'flex-start' }}>
          <IconAlert size={12} style={{ color: '#B91C1C', marginTop: 2, flexShrink: 0 }} />
          <span style={{ fontSize: '0.7rem', color: '#B91C1C' }}>{errorMsg}</span>
        </div>
      )}

      {/* Formulario conectar camara */}
      <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--color-border)', background: 'var(--color-bg-card)', flexShrink: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <span style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--color-text-muted)', fontWeight: 700 }}>Conectar camara</span>
          <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.68rem', color: 'var(--color-navy)', fontWeight: 600, cursor: 'pointer' }}>
            <input type="checkbox" checked={detectIA} onChange={e => setDetectIA(e.target.checked)} disabled={!aiOnline} />
            Deteccion IA
          </label>
        </div>

        <div style={{ display: 'flex', gap: 5, marginBottom: 7 }}>
          {['ip', 'local'].map(t => (
            <button
              key={t}
              onClick={() => setSourceType(t)}
              style={{
                flex: 1, padding: '5px 0', border: '1px solid var(--color-border)', borderRadius: 6,
                background: sourceType === t ? 'var(--color-primary)' : 'transparent',
                color: sourceType === t ? '#fff' : 'var(--color-text-muted)',
                fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer',
              }}
            >
              {t === 'ip' ? 'URL / RTSP' : 'Camara local'}
            </button>
          ))}
        </div>

        {sourceType === 'ip' && (
          <>
            <input
              type="text"
              placeholder="Nombre de la camara (opcional)"
              value={nombreInput}
              onChange={e => setNombreInput(e.target.value)}
              style={{ width: '100%', marginBottom: 5, padding: '5px 8px', border: '1px solid var(--color-border)', borderRadius: 6, fontSize: '0.75rem', background: 'var(--color-bg)', color: 'var(--color-text-main)', boxSizing: 'border-box' }}
            />
            <input
              type="text"
              placeholder="rtsp://... o http://192.168.x.x:8080/video"
              value={urlInput}
              onChange={e => { setUrlInput(e.target.value); setErrorMsg(''); }}
              style={{ width: '100%', marginBottom: 7, padding: '5px 8px', border: '1px solid var(--color-border)', borderRadius: 6, fontSize: '0.72rem', background: 'var(--color-bg)', color: 'var(--color-text-main)', fontFamily: 'JetBrains Mono, monospace', boxSizing: 'border-box' }}
            />
            <div style={{ display: 'flex', gap: 5 }}>
              <button className="btn btn-primary" style={{ flex: 1, fontSize: '0.73rem', padding: '5px 0' }} onClick={conectarIP}>Conectar</button>
              <button className="btn btn-outline" style={{ fontSize: '0.73rem', padding: '5px 10px' }} onClick={agregarIPAlista}>+ Lista</button>
            </div>
          </>
        )}

        {sourceType === 'local' && (
          <>
            {localDevices.length > 0 && (
              <select value={localSel} onChange={e => setLocalSel(e.target.value)} className="select-filter" style={{ width: '100%', marginBottom: 7, fontSize: '0.75rem' }}>
                {localDevices.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Camara ${i + 1}`}</option>)}
              </select>
            )}
            <button className="btn btn-primary" style={{ width: '100%', fontSize: '0.73rem', padding: '6px 0' }} onClick={conectarLocal}>
              Activar camara local
            </button>
          </>
        )}
      </div>

      <div style={{ flex: 1, overflowY: 'auto' }}>
        <div style={{ padding: '8px 12px 4px', fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--color-text-muted)', fontWeight: 700 }}>
          Camaras registradas ({camaras.length})
        </div>
        {camaras.map(cam => <CamCard key={cam.id} cam={cam} onConectar={conectarCamaraLista} />)}
      </div>

      <div style={{ padding: '10px 12px', borderTop: '1px solid var(--color-border)', background: 'var(--color-bg-card)' }}>
        <div style={{ fontSize: '0.64rem', color: 'var(--color-text-muted)', lineHeight: 1.5 }}>
          <strong style={{ color: 'var(--color-primary)' }}>IA YOLOv8 activa:</strong>{' '}
          {aiOnline
            ? 'Deteccion de baches en tiempo real disponible en camaras RTSP y locales. Para videos y fotos usa "Deteccion IA".'
            : 'Inicia ai-service/iniciar_ia.bat para habilitar RTSP y deteccion de baches en vivo.'}
        </div>
      </div>
    </div>
  );
}
