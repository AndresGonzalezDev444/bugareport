// pages/MonitoringPage.jsx
// HU5 - Monitoreo y diagnostico del sistema + HU11 - Deteccion de anomalias en la actividad.
// Nunca muestra ni almacena contraseñas, tokens ni datos personales sensibles.

import { useState, useEffect, useMemo, useCallback } from 'react';
import { IconAlert, IconCheck, IconRefresh, IconValidate } from '../components/ui/Icons.jsx';
import { supabase, isSupabaseConfigured } from '../config/supabase.js';
import { createStore } from '../services/dataStore.js';
import { useStore } from '../hooks/useStore.js';
import { getLocalLogs, clearLocalLogs, logEvent } from '../services/systemLogger.js';
import { checkAiHealth } from '../services/aiService.js';
import { getRealtimeStatus } from '../hooks/useIncidents.js';
import { detectAnomalies } from '../utils/anomalyDetector.js';
import { SourceTag, fmtFecha } from './s3ui.jsx';

const logsStore    = createStore('system_logs', 'system_logs');
const anomalyStore = createStore('anomaly_events', 'anomaly_events');
const reqStore     = createStore('citizen_requests', 'citizen_requests');

const KIND_LABELS = {
  spike_reportes:        'Pico inusual de reportes',
  auth_fallida:          'Multiples fallos de autenticacion',
  solicitudes_anormales: 'Patron anormal de solicitudes / errores',
};

const LEVEL_STYLE = {
  error: { bg: '#FEE2E2', color: '#991B1B' },
  warn:  { bg: '#FEF3C7', color: '#92400E' },
  info:  { bg: '#DBEAFE', color: '#1E40AF' },
};

function StatusDot({ ok, warn }) {
  const color = ok ? '#16A34A' : warn ? '#D97706' : '#DC2626';
  return <span style={{ width: 9, height: 9, borderRadius: '50%', background: color, display: 'inline-block', flexShrink: 0 }} />;
}

export default function MonitoringPage({ incidents = [] }) {
  const { rows: remoteLogs, source: logSource, reload: reloadLogs } = useStore(logsStore);
  const { rows: anomalies, source: anomSource, add: addAnomaly, edit: editAnomaly, reload: reloadAnoms } = useStore(anomalyStore);

  const [tab, setTab] = useState('salud'); // 'salud' | 'logs' | 'anomalias'
  const [sbPing, setSbPing] = useState({ ok: false, ms: null, msg: 'Verificando...' });
  const [rtStatus, setRtStatus] = useState(getRealtimeStatus);
  const [aiStatus, setAiStatus] = useState({ online: false, models: [] });
  const [checking, setChecking] = useState(false);

  // Filtros de logs (HU5: fecha, componente, tipo de operacion, fuente, nivel)
  const [fDate, setFDate] = useState('');
  const [fComp, setFComp] = useState('');
  const [fOp,   setFOp]   = useState('');
  const [fSrc,  setFSrc]  = useState('');
  const [fLvl,  setFLvl]  = useState('');
  const [scanMsg, setScanMsg] = useState('');

  // Fusionar logs remotos y locales sin duplicar por id
  const allLogs = useMemo(() => {
    const map = new Map();
    [...remoteLogs, ...getLocalLogs()].forEach(l => {
      if (l && !map.has(l.id)) map.set(l.id, l);
    });
    return [...map.values()].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  }, [remoteLogs]);

  const runHealthChecks = useCallback(async () => {
    setChecking(true);
    setRtStatus(getRealtimeStatus());

    if (!isSupabaseConfigured || !supabase) {
      setSbPing({ ok: false, ms: null, msg: 'Modo demo (Supabase no configurado)' });
    } else {
      const t0 = performance.now();
      try {
        const { error } = await supabase.from('incidents').select('id', { head: true, count: 'exact' });
        const ms = Math.round(performance.now() - t0);
        if (error) throw error;
        setSbPing({ ok: true, ms, msg: `Conectado (${ms} ms)` });
      } catch (err) {
        setSbPing({ ok: false, ms: null, msg: `Error de conexion: ${err.message}` });
        logEvent({ component: 'supabase', operation: 'health_check', level: 'error', message: err.message });
      }
    }

    const ai = await checkAiHealth();
    setAiStatus(ai);
    setChecking(false);
  }, []);

  useEffect(() => {
    runHealthChecks();
    const iv = setInterval(() => setRtStatus(getRealtimeStatus()), 4000);
    return () => clearInterval(iv);
  }, [runHealthChecks]);

  // Ejecutar analisis de anomalias (HU11)
  async function handleScanAnomalies() {
    setScanMsg('Analizando actividad reciente...');
    const requests = await reqStore.list();
    const found = detectAnomalies({ incidents, logs: allLogs, requests });
    if (found.length === 0) {
      setScanMsg('Analisis completado: no se detectaron anomalias activas en los ultimos periodos.');
      return;
    }
    for (const f of found) {
      await addAnomaly({ kind: f.kind, severity: f.severity, detail: f.detail, reviewed: false });
    }
    await reloadAnoms();
    setScanMsg(`Se registraron ${found.length} alerta(s) de anomalia para revision administrativa (sin bloquear usuarios).`);
  }

  // Simular alerta de prueba para demostracion en sustentacion
  async function handleDemoEvent() {
    await logEvent({
      component: 'sync',
      operation: 'realtime',
      level: 'error',
      message: 'Prueba de diagnostico: reconexion temporal del canal Realtime verificada',
      meta: { token: 'secreto-omitido', email: 'oculto@test.co', code: 'RT_RETRY' },
    });
    await reloadLogs();
  }

  const components = useMemo(() => [...new Set(allLogs.map(l => l.component).filter(Boolean))].sort(), [allLogs]);
  const operations = useMemo(() => [...new Set(allLogs.map(l => l.operation).filter(Boolean))].sort(), [allLogs]);

  const filteredLogs = useMemo(() => {
    return allLogs.filter(l => {
      if (fDate && !String(l.created_at || '').startsWith(fDate)) return false;
      if (fComp && l.component !== fComp) return false;
      if (fOp   && l.operation !== fOp)   return false;
      if (fSrc  && l.source    !== fSrc)  return false;
      if (fLvl  && l.level     !== fLvl)  return false;
      return true;
    });
  }, [allLogs, fDate, fComp, fOp, fSrc, fLvl]);

  const recentErrors24h = useMemo(() => {
    const cut = Date.now() - 86_400_000;
    return allLogs.filter(l => l.level === 'error' && new Date(l.created_at).getTime() >= cut).length;
  }, [allLogs]);

  const pendingAnomalies = anomalies.filter(a => !a.reviewed).length;
  const alerts = [];
  if (isSupabaseConfigured && !sbPing.ok && sbPing.msg !== 'Verificando...') alerts.push(`Interrupcion en Supabase: ${sbPing.msg}`);
  if (rtStatus === 'error') alerts.push('El canal Realtime de Supabase reporto un error de suscripcion.');
  if (recentErrors24h >= 5) alerts.push(`Se registraron ${recentErrors24h} errores tecnicos en las ultimas 24 horas.`);
  if (pendingAnomalies > 0) alerts.push(`Hay ${pendingAnomalies} alerta(s) de anomalia pendiente(s) de revision administrativa.`);

  return (
    <>
      <div className="page-sub-header">
        <div className="page-heading">
          <h1>Monitoreo, Diagnostico y Anomalias</h1>
          <div className="page-heading-sub">
            Salud de servicios, registros de errores (admin + movil) y alertas de actividad anormal · <SourceTag source={logSource} />
          </div>
        </div>
        <div className="page-actions" style={{ gap: 8 }}>
          <button className="btn btn-outline" onClick={handleDemoEvent}>Probar registro seguro</button>
          <button className="btn btn-primary" onClick={() => { runHealthChecks(); reloadLogs(); reloadAnoms(); }} disabled={checking}>
            <IconRefresh size={13} /> {checking ? 'Verificando...' : 'Actualizar diagnostico'}
          </button>
        </div>
      </div>

      <div className="page-content">
        {/* Banner de alertas importantes (HU5) */}
        {alerts.length > 0 && (
          <div style={{ padding: '12px 16px', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 'var(--radius-md)', marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: '#991B1B', fontSize: '0.84rem', marginBottom: 4 }}>
              <IconAlert size={15} /> Alertas del sistema ({alerts.length})
            </div>
            <ul style={{ margin: 0, paddingLeft: 20, fontSize: '0.8rem', color: '#7F1D1D', lineHeight: 1.6 }}>
              {alerts.map((a, i) => <li key={i}>{a}</li>)}
            </ul>
          </div>
        )}

        {/* KPIs de estado */}
        <div className="kpi-grid" style={{ marginBottom: 18 }}>
          <div className="kpi-card">
            <div className="kpi-card-top"><span className="kpi-label">Base de datos Supabase</span><StatusDot ok={sbPing.ok} warn={!isSupabaseConfigured} /></div>
            <span className="kpi-value" style={{ fontSize: '1.15rem' }}>{sbPing.ok ? `${sbPing.ms} ms` : (isSupabaseConfigured ? 'Fallo' : 'Demo')}</span>
            <div className="kpi-sub">{sbPing.msg}</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-card-top"><span className="kpi-label">Canal Realtime</span><StatusDot ok={rtStatus === 'connected'} warn={rtStatus === 'connecting' || rtStatus === 'demo'} /></div>
            <span className="kpi-value" style={{ fontSize: '1.15rem', textTransform: 'capitalize' }}>
              {rtStatus === 'connected' ? 'Activo' : rtStatus === 'demo' ? 'Modo demo' : rtStatus === 'error' ? 'Error' : 'Conectando'}
            </span>
            <div className="kpi-sub">Suscripcion WebSocket `incidents-realtime`</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-card-top"><span className="kpi-label">Servicio IA (YOLOv8)</span><StatusDot ok={aiStatus.online} warn={!aiStatus.online} /></div>
            <span className="kpi-value" style={{ fontSize: '1.15rem' }}>{aiStatus.online ? 'En linea' : 'Apagado'}</span>
            <div className="kpi-sub">{aiStatus.online ? `${aiStatus.models?.length || 0} modelo(s) cargado(s)` : 'Opcional — puerto 8001'}</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-card-top"><span className="kpi-label">Errores 24h / Anomalias</span><StatusDot ok={recentErrors24h === 0 && pendingAnomalies === 0} warn={pendingAnomalies > 0} /></div>
            <span className="kpi-value" style={{ fontSize: '1.15rem' }}>{recentErrors24h} / {pendingAnomalies}</span>
            <div className="kpi-sub">{allLogs.length} eventos totales registrados</div>
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 6, marginBottom: 16, borderBottom: '1px solid var(--border-soft)' }}>
          {[
            { id: 'salud',     label: 'Resumen tecnico' },
            { id: 'logs',      label: `Registro de errores (${filteredLogs.length})` },
            { id: 'anomalias', label: `Deteccion de anomalias (${pendingAnomalies} pendientes)` },
          ].map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              style={{
                padding: '8px 16px', border: 'none', cursor: 'pointer', fontSize: '0.8125rem', fontWeight: 700,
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

        {/* TAB SALUD */}
        {tab === 'salud' && (
          <div className="card" style={{ padding: 20 }}>
            <div className="card-title" style={{ marginBottom: 8 }}>Politica de privacidad y diagnostico (HU5)</div>
            <div style={{ fontSize: '0.84rem', color: 'var(--color-text-dark)', lineHeight: 1.7 }}>
              <p style={{ marginTop: 0 }}>
                El sistema captura automaticamente errores de renderizado, promesas rechazadas, fallos de sincronizacion con Supabase,
                desconexiones de Realtime e intentos fallidos de autenticacion tanto desde la <strong>aplicacion movil</strong> como desde el <strong>panel administrativo</strong>.
              </p>
              <p style={{ marginBottom: 0 }}>
                <strong>Sanitizacion activa:</strong> antes de guardar cualquier registro se eliminan llaves sensibles
                (<code>password</code>, <code>token</code>, <code>secret</code>, <code>email</code>, <code>celular</code>, <code>nombre</code>) y se enmascaran JWT, correos y numeros largos en el mensaje.
              </p>
            </div>
          </div>
        )}

        {/* TAB LOGS */}
        {tab === 'logs' && (
          <div className="card" style={{ overflow: 'hidden' }}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-soft)', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', background: 'var(--bg-header)' }}>
              <input type="date" value={fDate} onChange={e => setFDate(e.target.value)} className="select-filter" title="Filtrar por fecha" />
              <select className="select-filter" value={fSrc} onChange={e => setFSrc(e.target.value)}>
                <option value="">Origen: Todos</option>
                <option value="admin">Panel Admin</option>
                <option value="mobile">App Movil</option>
                <option value="ai-service">Servicio IA</option>
              </select>
              <select className="select-filter" value={fComp} onChange={e => setFComp(e.target.value)}>
                <option value="">Componente: Todos</option>
                {components.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <select className="select-filter" value={fOp} onChange={e => setFOp(e.target.value)}>
                <option value="">Operacion: Todas</option>
                {operations.map(o => <option key={o} value={o}>{o}</option>)}
              </select>
              <select className="select-filter" value={fLvl} onChange={e => setFLvl(e.target.value)}>
                <option value="">Nivel: Todos</option>
                <option value="error">Error</option>
                <option value="warn">Advertencia</option>
                <option value="info">Info</option>
              </select>
              {(fDate || fSrc || fComp || fOp || fLvl) && (
                <button className="btn btn-ghost" style={{ fontSize: '0.75rem' }} onClick={() => { setFDate(''); setFSrc(''); setFComp(''); setFOp(''); setFLvl(''); }}>
                  Limpiar
                </button>
              )}
              <button className="btn btn-ghost" style={{ marginLeft: 'auto', fontSize: '0.75rem' }} onClick={() => { clearLocalLogs(); reloadLogs(); }}>
                Limpiar cache local
              </button>
            </div>

            {filteredLogs.length === 0 ? (
              <div className="empty-state" style={{ padding: 40 }}>Sin registros de errores para los filtros seleccionados</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Origen</th>
                      <th>Nivel</th>
                      <th>Componente</th>
                      <th>Operacion</th>
                      <th>Mensaje (sanitizado)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLogs.slice(0, 100).map(l => {
                      const st = LEVEL_STYLE[l.level] || LEVEL_STYLE.info;
                      return (
                        <tr key={l.id}>
                          <td style={{ fontSize: '0.74rem', whiteSpace: 'nowrap', color: 'var(--color-text-muted)' }}>{fmtFecha(l.created_at)}</td>
                          <td style={{ fontSize: '0.76rem', fontWeight: 600 }}>{l.source}</td>
                          <td>
                            <span style={{ padding: '2px 7px', borderRadius: 4, fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', ...st }}>
                              {l.level}
                            </span>
                          </td>
                          <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.74rem' }}>{l.component || '—'}</td>
                          <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.74rem' }}>{l.operation || '—'}</td>
                          <td style={{ fontSize: '0.78rem' }}>
                            <div>{l.message}</div>
                            {l.meta && Object.keys(l.meta).length > 0 && (
                              <div style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)', fontFamily: 'JetBrains Mono, monospace', marginTop: 2 }}>
                                {JSON.stringify(l.meta)}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB ANOMALIAS (HU11) */}
        {tab === 'anomalias' && (
          <div className="card" style={{ overflow: 'hidden' }}>
            <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <div className="card-title">Deteccion de anomalias en la actividad ({anomalies.length})</div>
                <div className="card-subtitle">
                  Analiza picos de reportes, fallos repetidos de autenticacion y rafagas anormales sin bloquear actividades legitimas · <SourceTag source={anomSource} />
                </div>
              </div>
              <button className="btn btn-primary" onClick={handleScanAnomalies}>
                <IconValidate size={13} /> Ejecutar analisis ahora
              </button>
            </div>

            {scanMsg && (
              <div style={{ padding: '10px 16px', background: '#EFF6FF', color: '#1E40AF', borderBottom: '1px solid var(--border-soft)', fontSize: '0.8rem', fontWeight: 600 }}>
                {scanMsg}
              </div>
            )}

            {anomalies.length === 0 ? (
              <div className="empty-state" style={{ padding: 44 }}>
                <div className="empty-state-title">Sin anomalias registradas</div>
                <div className="empty-state-sub">Usa "Ejecutar analisis ahora" para evaluar la actividad reciente del sistema.</div>
              </div>
            ) : (
              <div>
                {anomalies.map(a => (
                  <div key={a.id} style={{ padding: '14px 18px', borderBottom: '1px solid var(--border-soft)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                    <div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--color-navy)' }}>
                          {KIND_LABELS[a.kind] || a.kind}
                        </span>
                        <span style={{
                          padding: '2px 7px', borderRadius: 4, fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase',
                          background: a.severity === 'alta' ? '#FEE2E2' : '#FEF3C7',
                          color: a.severity === 'alta' ? '#991B1B' : '#92400E',
                        }}>
                          {a.severity}
                        </span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>{fmtFecha(a.created_at)}</span>
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--color-text-dark)' }}>
                        {a.detail?.resumen || JSON.stringify(a.detail)}
                      </div>
                    </div>
                    {a.reviewed ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.76rem', fontWeight: 700, color: 'var(--color-success)' }}>
                        <IconCheck size={13} /> Revisado
                      </span>
                    ) : (
                      <button className="btn btn-outline" style={{ fontSize: '0.76rem', whiteSpace: 'nowrap' }} onClick={() => editAnomaly(a.id, { reviewed: true })}>
                        Marcar revisado
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
