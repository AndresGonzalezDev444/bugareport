// pages/BackupPage.jsx
// HU6 - Copias de seguridad, verificacion, prueba controlada de restauracion y documentacion operativa.

import { useState } from 'react';
import { sha256 } from 'js-sha256';
import { IconDownload, IconCheck, IconAlert, IconValidate, IconRefresh } from '../components/ui/Icons.jsx';
import { supabase, isSupabaseConfigured } from '../config/supabase.js';
import { logEvent } from '../services/systemLogger.js';
import { fmtFecha } from './s3ui.jsx';

const SCHEDULE_KEY = 'br_s3_backup_schedule';
const HISTORY_KEY  = 'br_s3_backup_history';

const DEFAULT_SCHEDULE = {
  frequency: 'diario', // diario | semanal | manual
  hour: '02:00',
  retentionDays: 30,
  enabled: true,
  responsible: 'Coordinador de Sistemas — Alcaldia de Guadalajara de Buga',
};

const TABLES_TO_BACKUP = [
  'incidents', 'incident_history', 'ai_analyses', 'incident_ratings',
  'reopen_requests', 'interventions', 'announcements', 'citizen_requests', 'citizen_request_events',
];

const LOCAL_KEYS = [
  'br_staff', 'br_assignments', 'br_quadrants', 'br_history', 'br_s3_assign_rules',
];

function loadJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; }
}

export default function BackupPage({ incidents = [] }) {
  const [schedule, setSchedule] = useState(() => loadJson(SCHEDULE_KEY, DEFAULT_SCHEDULE));
  const [history, setHistory]   = useState(() => loadJson(HISTORY_KEY, []));
  const [running, setRunning]   = useState(false);
  const [alertErr, setAlertErr] = useState('');
  const [restoreReport, setRestoreReport] = useState(null);
  const [restoreApplied, setRestoreApplied] = useState('');

  function saveSchedule(patch) {
    setSchedule(prev => {
      const next = { ...prev, ...patch };
      localStorage.setItem(SCHEDULE_KEY, JSON.stringify(next));
      return next;
    });
  }

  function appendHistory(entry) {
    setHistory(prev => {
      const next = [entry, ...prev].slice(0, 30);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      return next;
    });
  }

  // ---- Ejecutar respaldo completo + verificacion SHA-256 ----
  async function handleRunBackup(simulateFail = false) {
    setRunning(true);
    setAlertErr('');
    const startedAt = new Date().toISOString();

    try {
      if (simulateFail) throw new Error('Fallo simulado de almacenamiento para verificacion de alertas.');

      const tables = {};
      const counts = {};
      const warnings = [];

      if (isSupabaseConfigured && supabase) {
        for (const t of TABLES_TO_BACKUP) {
          const { data, error } = await supabase.from(t).select('*').limit(5000);
          if (error) {
            warnings.push(`${t}: no disponible (${error.message})`);
            tables[t] = t === 'incidents' ? incidents : [];
          } else {
            tables[t] = data || [];
          }
          counts[t] = tables[t].length;
        }
      } else {
        tables.incidents = incidents;
        counts.incidents = incidents.length;
      }

      const localData = {};
      LOCAL_KEYS.forEach(k => {
        try { localData[k] = JSON.parse(localStorage.getItem(k)); } catch { localData[k] = null; }
      });

      const payload = {
        schema_version: 'bugareport-backup-v1',
        created_at: startedAt,
        responsible: schedule.responsible,
        source: isSupabaseConfigured ? 'supabase+local' : 'local-demo',
        counts,
        tables,
        localData,
      };
      const checksum = sha256(JSON.stringify(payload));
      const envelope = { ...payload, checksum };
      const jsonStr  = JSON.stringify(envelope, null, 2);

      // Verificacion inmediata de integridad del paquete generado
      const parsedBack = JSON.parse(jsonStr);
      const { checksum: chk, ...body } = parsedBack;
      const verified = sha256(JSON.stringify(body)) === chk;
      if (!verified) throw new Error('La verificacion de integridad SHA-256 del respaldo fallo.');

      // Descargar archivo de respaldo
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bugareport-backup-${startedAt.slice(0, 10)}-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);

      const totalRecords = Object.values(counts).reduce((s, n) => s + n, 0);
      appendHistory({
        id: `bk-${Date.now()}`,
        created_at: startedAt,
        status: 'verificado',
        totalRecords,
        sizeKB: Math.max(1, Math.round(jsonStr.length / 1024)),
        checksum: checksum.slice(0, 16),
        warnings,
      });
    } catch (err) {
      setAlertErr(`ALERTA DE RESPALDO FALLIDO: ${err.message}`);
      appendHistory({
        id: `bk-${Date.now()}`,
        created_at: startedAt,
        status: 'fallido',
        totalRecords: 0,
        sizeKB: 0,
        error: err.message,
      });
      logEvent({ component: 'backup', operation: 'backup', level: 'error', message: err.message });
    } finally {
      setRunning(false);
    }
  }

  // ---- Prueba de restauracion en entorno controlado (sandbox de validacion) ----
  async function handleTestRestore(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setRestoreApplied('');

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const { checksum, ...body } = parsed;
      const expected = sha256(JSON.stringify(body));
      const checksumOk = Boolean(checksum && checksum === expected);

      const incList = parsed.tables?.incidents || [];
      const validInc = incList.filter(i => i && i.id && i.title && i.status).length;
      const staffCount = Array.isArray(parsed.localData?.br_staff) ? parsed.localData.br_staff.length : 0;
      const quadCount  = Array.isArray(parsed.localData?.br_quadrants) ? parsed.localData.br_quadrants.length : 0;
      const relatedCount = Object.entries(parsed.tables || {})
        .filter(([k]) => k !== 'incidents')
        .reduce((s, [, arr]) => s + (Array.isArray(arr) ? arr.length : 0), 0);

      setRestoreReport({
        filename: file.name,
        created_at: parsed.created_at,
        schemaOk: parsed.schema_version === 'bugareport-backup-v1',
        checksumOk,
        incidentsTotal: incList.length,
        incidentsValid: validInc,
        staffCount,
        quadCount,
        relatedCount,
        rawLocalData: parsed.localData || null,
      });
    } catch (err) {
      setRestoreReport({ filename: file.name, error: `Archivo invalido o corrupto: ${err.message}` });
    }
  }

  function applyLocalRestore() {
    if (!restoreReport?.rawLocalData) return;
    Object.entries(restoreReport.rawLocalData).forEach(([k, v]) => {
      if (LOCAL_KEYS.includes(k) && v != null) localStorage.setItem(k, JSON.stringify(v));
    });
    setRestoreApplied('Configuracion local restaurada (personal, asignaciones, cuadrantes y reglas). Recarga para reflejar cambios.');
  }

  const lastFailed = history[0]?.status === 'fallido';

  return (
    <>
      <div className="page-sub-header">
        <div className="page-heading">
          <h1>Copias de Seguridad y Recuperacion</h1>
          <div className="page-heading-sub">
            Programacion de respaldos, verificacion SHA-256 y pruebas controladas de restauracion (HU6)
          </div>
        </div>
        <div className="page-actions" style={{ gap: 8 }}>
          <button className="btn btn-outline" onClick={() => handleRunBackup(true)} disabled={running}>
            Simular fallo (alerta)
          </button>
          <button className="btn btn-primary" onClick={() => handleRunBackup(false)} disabled={running}>
            <IconDownload size={13} /> {running ? 'Generando respaldo...' : 'Ejecutar respaldo ahora'}
          </button>
        </div>
      </div>

      <div className="page-content">
        {(alertErr || lastFailed) && (
          <div style={{ padding: '12px 16px', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 'var(--radius-md)', marginBottom: 16, display: 'flex', gap: 10, alignItems: 'center', color: '#991B1B', fontWeight: 700, fontSize: '0.84rem' }}>
            <IconAlert size={16} />
            <span>{alertErr || `Ultimo respaldo fallo: ${history[0]?.error || 'revisa el registro de monitoreo'}`}</span>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
          {/* Programacion de copias de seguridad */}
          <div className="card" style={{ padding: 20 }}>
            <div className="card-title" style={{ marginBottom: 4 }}>Programacion de copias de seguridad</div>
            <div className="card-subtitle" style={{ marginBottom: 14 }}>Politica de respaldo automatico y retencion</div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--color-text-muted)', marginBottom: 4 }}>FRECUENCIA</div>
                <select className="select-filter" style={{ width: '100%' }} value={schedule.frequency} onChange={e => saveSchedule({ frequency: e.target.value })}>
                  <option value="diario">Diario (recomendado)</option>
                  <option value="semanal">Semanal (Domingos)</option>
                  <option value="manual">Manual bajo demanda</option>
                </select>
              </div>
              <div>
                <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--color-text-muted)', marginBottom: 4 }}>HORA DE EJECUCION</div>
                <input type="time" className="select-filter" style={{ width: '100%' }} value={schedule.hour} onChange={e => saveSchedule({ hour: e.target.value })} />
              </div>
              <div>
                <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--color-text-muted)', marginBottom: 4 }}>RETENCION (DIAS)</div>
                <input type="number" min={7} max={365} className="select-filter" style={{ width: '100%' }} value={schedule.retentionDays} onChange={e => saveSchedule({ retentionDays: Number(e.target.value) || 30 })} />
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: 6 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' }}>
                  <input type="checkbox" checked={schedule.enabled} onChange={e => saveSchedule({ enabled: e.target.checked })} />
                  Respaldo programado activo
                </label>
              </div>
            </div>

            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--color-text-muted)', marginBottom: 4 }}>RESPONSABLE DEL PROCESO</div>
              <input
                value={schedule.responsible}
                onChange={e => saveSchedule({ responsible: e.target.value })}
                style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', fontSize: '0.82rem', border: '1px solid var(--border-medium)', borderRadius: 6 }}
              />
            </div>
          </div>

          {/* Prueba de restauracion en entorno controlado */}
          <div className="card" style={{ padding: 20 }}>
            <div className="card-title" style={{ marginBottom: 4 }}>Prueba de restauracion controlada</div>
            <div className="card-subtitle" style={{ marginBottom: 14 }}>
              Valida firma SHA-256 e integridad de reportes, personal y registros asociados sin sobrescribir la base de datos
            </div>

            <label className="btn btn-outline" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <IconValidate size={14} /> Cargar archivo de respaldo (.json)
              <input type="file" accept="application/json,.json" onChange={handleTestRestore} style={{ display: 'none' }} />
            </label>

            {restoreReport && (
              <div style={{ marginTop: 14, padding: 12, borderRadius: 8, background: 'var(--bg-header)', border: '1px solid var(--border-medium)', fontSize: '0.8rem' }}>
                {restoreReport.error ? (
                  <div style={{ color: '#991B1B', fontWeight: 700 }}>{restoreReport.error}</div>
                ) : (
                  <>
                    <div style={{ fontWeight: 700, color: 'var(--color-navy)', marginBottom: 6 }}>{restoreReport.filename}</div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 10 }}>
                      <div>Integridad SHA-256: <strong style={{ color: restoreReport.checksumOk ? '#166534' : '#991B1B' }}>{restoreReport.checksumOk ? 'VALIDA' : 'FALLO'}</strong></div>
                      <div>Esquema: <strong style={{ color: restoreReport.schemaOk ? '#166534' : '#991B1B' }}>{restoreReport.schemaOk ? 'OK' : 'Incompatible'}</strong></div>
                      <div>Reportes integros: <strong>{restoreReport.incidentsValid} / {restoreReport.incidentsTotal}</strong></div>
                      <div>Personal / Cuadrantes: <strong>{restoreReport.staffCount} / {restoreReport.quadCount}</strong></div>
                      <div>Registros asociados: <strong>{restoreReport.relatedCount}</strong></div>
                      <div>Fecha respaldo: <strong>{fmtFecha(restoreReport.created_at)}</strong></div>
                    </div>
                    {restoreReport.checksumOk && restoreReport.rawLocalData && (
                      <button className="btn btn-primary" style={{ fontSize: '0.75rem' }} onClick={applyLocalRestore}>
                        <IconRefresh size={12} /> Restaurar configuracion local desde este respaldo
                      </button>
                    )}
                    {restoreApplied && <div style={{ marginTop: 8, color: '#166534', fontWeight: 600 }}>{restoreApplied}</div>}
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Historial de verificacion de respaldos */}
        <div className="card" style={{ overflow: 'hidden', marginBottom: 16 }}>
          <div className="card-header">
            <div>
              <div className="card-title">Historial de respaldos ({history.length})</div>
              <div className="card-subtitle">Resultado de verificacion de cada copia generada</div>
            </div>
          </div>
          {history.length === 0 ? (
            <div className="empty-state" style={{ padding: 32 }}>Aun no se han ejecutado respaldos manuales desde este panel</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Estado</th>
                  <th>Registros</th>
                  <th>Tamano</th>
                  <th>Checksum SHA-256</th>
                  <th>Observaciones</th>
                </tr>
              </thead>
              <tbody>
                {history.map(h => (
                  <tr key={h.id}>
                    <td style={{ fontSize: '0.76rem' }}>{fmtFecha(h.created_at)}</td>
                    <td>
                      <span style={{
                        padding: '2px 8px', borderRadius: 4, fontSize: '0.72rem', fontWeight: 700,
                        background: h.status === 'verificado' ? '#DCFCE7' : '#FEE2E2',
                        color: h.status === 'verificado' ? '#166534' : '#991B1B',
                      }}>
                        {h.status === 'verificado' ? 'Verificado' : 'Fallido'}
                      </span>
                    </td>
                    <td>{h.totalRecords}</td>
                    <td>{h.sizeKB} KB</td>
                    <td style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.74rem' }}>{h.checksum || '—'}</td>
                    <td style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                      {h.error || (h.warnings?.length ? `${h.warnings.length} tabla(s) omitidas (pendiente migracion)` : 'Integridad confirmada')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Procedimiento documentado de restauracion y responsables (HU6) */}
        <div className="card" style={{ padding: 20 }}>
          <div className="card-title" style={{ marginBottom: 8 }}>Procedimiento documentado de restauracion y responsables</div>
          <ol style={{ margin: '0 0 12px', paddingLeft: 20, fontSize: '0.82rem', color: 'var(--color-text-dark)', lineHeight: 1.75 }}>
            <li><strong>Notificacion y aislamiento:</strong> Ante una perdida de datos o incidente tecnico, el Administrador Tecnico notifica a la Oficina TIC y suspende escrituras criticas.</li>
            <li><strong>Verificacion previa (entorno controlado):</strong> Cargar el ultimo respaldo verificado (<code>bugareport-backup-*.json</code>) en el modulo de <em>Prueba de restauracion controlada</em> para confirmar firma SHA-256, conteo de incidentes, usuarios y tablas asociadas.</li>
            <li><strong>Recuperacion en Supabase (PostgreSQL):</strong> Usar <em>Supabase Dashboard &gt; Database &gt; Backups</em> (Point-in-Time / Daily Backup) o restaurar el snapshot SQL/JSON en una instancia de pruebas antes de promover a produccion.</li>
            <li><strong>Validacion post-recuperacion:</strong> Confirmar en el panel Monitoreo que Supabase y Realtime responden, validar conteo de reportes en Dashboard y registrar el evento en la bitacora operativa.</li>
          </ol>
          <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', display: 'flex', gap: 18, flexWrap: 'wrap' }}>
            <span><strong>Responsable primario:</strong> {schedule.responsible}</span>
            <span><strong>Respaldo alterno:</strong> Secretaria de Planeacion / Oficina TIC Municipal</span>
            <span><strong>RPO objetivo:</strong> 24 horas · <strong>RTO objetivo:</strong> 2 horas</span>
          </div>
        </div>
      </div>
    </>
  );
}
