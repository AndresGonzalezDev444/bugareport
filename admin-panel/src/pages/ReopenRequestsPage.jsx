// pages/ReopenRequestsPage.jsx - HU8 admin: solicitudes de reapertura
import { useMemo, useState } from 'react';
import { createStore } from '../services/dataStore.js';
import { useStore } from '../hooks/useStore.js';
import { Field, Modal, SourceTag, Cargando, Vacio, inputStyle, fmtFecha } from './s3ui.jsx';

const store = createStore('reopen_requests', 'reopen_requests');

const ESTADO = { pendiente: ['Pendiente', 'badge-pendiente'], aprobada: ['Aprobada', 'badge-resuelto'], rechazada: ['Rechazada', 'badge-critico'] };
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `loc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

const JUSTIFICACIONES = [
  'El problema volvió a aparecer a los pocos días de la reparación; la vía quedó igual que antes.',
  'La solución fue provisional y el daño se extendió. Adjunto fotos recientes.',
];

export default function ReopenRequestsPage({ incidents = [], updateStatus, onRegistrarAccion }) {
  const { rows, loading, source, edit, reload } = useStore(store);
  const [dec, setDec] = useState(null); // { req, tipo, nota }
  const [error, setError] = useState('');
  const [filtro, setFiltro] = useState('');

  const porId = useMemo(() => Object.fromEntries(incidents.map(i => [i.id, i])), [incidents]);
  const pendientes = rows.filter(r => r.status === 'pendiente').length;
  const lista = rows.filter(r => !filtro || r.status === filtro);

  const cargarEjemplo = async () => {
    const ocupados = new Set(rows.filter(r => r.status === 'pendiente').map(r => r.incident_id));
    const candidatos = incidents.filter(i => i.status === 'resuelto' && !ocupados.has(i.id)).slice(0, 2);
    for (let k = 0; k < candidatos.length; k++) {
      await store.insert({
        incident_id: candidatos[k].id, user_id: uuid(), justification: JUSTIFICACIONES[k],
        evidence_urls: candidatos[k].photo_url ? [candidatos[k].photo_url] : [], status: 'pendiente',
      });
    }
    await reload();
  };

  const decidir = async () => {
    const { req, tipo, nota } = dec;
    if (tipo === 'rechazar' && !nota.trim()) { setError('La nota es obligatoria para rechazar.'); return; }
    const aprobar = tipo === 'aprobar';
    if (aprobar) await updateStatus?.(req.incident_id, 'en_proceso');
    await onRegistrarAccion?.(req.incident_id, {
      action: aprobar ? 'reapertura_aprobada' : 'reapertura_rechazada',
      oldValue: 'resuelto', newValue: aprobar ? 'en_proceso' : 'resuelto', notes: nota.trim(),
    });
    await edit(req.id, {
      status: aprobar ? 'aprobada' : 'rechazada', admin_note: nota.trim(),
      decided_by: 'Admin', decided_at: new Date().toISOString(),
    });
    setDec(null);
  };

  return (
    <>
      <div className="page-sub-header">
        <div className="page-heading">
          <h1>Solicitudes de reapertura</h1>
          <div className="page-heading-sub">
            Pendientes: <strong>{pendientes}</strong> · <SourceTag source={source} />
          </div>
        </div>
        <div className="page-actions">
          <select className="select-filter" value={filtro} onChange={e => setFiltro(e.target.value)}>
            <option value="">Todos los estados</option>
            {Object.entries(ESTADO).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}
          </select>
          <button className="btn btn-outline" onClick={cargarEjemplo}>Cargar ejemplo</button>
        </div>
      </div>

      <div className="page-content">
        {loading ? <Cargando /> : lista.length === 0 ? <Vacio>No hay solicitudes de reapertura.</Vacio> : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {lista.map(r => {
              const inc = porId[r.incident_id];
              const [txt, cls] = ESTADO[r.status] || [r.status, ''];
              const evid = Array.isArray(r.evidence_urls) ? r.evidence_urls : [];
              return (
                <div className="card" key={r.id}>
                  <div className="card-header">
                    <div className="card-title">{inc ? inc.title : `Incidente ${String(r.incident_id).slice(0, 8)}`}</div>
                    <span className={`badge ${cls}`}>{txt}</span>
                  </div>
                  <div style={{ padding: '0 20px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {inc && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                        Categoría: {inc.category} · Estado actual: {inc.status} · Cuadrante: {inc.quadrant || 'sin asignar'}
                      </div>
                    )}
                    <div style={{ fontSize: '0.875rem', whiteSpace: 'pre-wrap' }}>
                      <strong>Justificación: </strong>{r.justification}
                    </div>
                    {evid.length > 0 && (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {evid.map((u, k) => (
                          <a key={k} href={u} target="_blank" rel="noreferrer">
                            <img src={u} alt={`Evidencia ${k + 1}`} style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--border-medium)' }} />
                          </a>
                        ))}
                      </div>
                    )}
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>Solicitada: {fmtFecha(r.created_at)}</div>
                    {r.status !== 'pendiente' && (
                      <div style={{ fontSize: '0.8125rem' }}>
                        {r.decided_by || 'Admin'} · {fmtFecha(r.decided_at)}{r.admin_note ? ` · ${r.admin_note}` : ''}
                      </div>
                    )}
                    {r.status === 'pendiente' && (
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button className="btn btn-primary" onClick={() => { setError(''); setDec({ req: r, tipo: 'aprobar', nota: '' }); }}>Aprobar</button>
                        <button className="btn btn-outline" onClick={() => { setError(''); setDec({ req: r, tipo: 'rechazar', nota: '' }); }}>Rechazar</button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {dec && (
        <Modal title={dec.tipo === 'aprobar' ? 'Aprobar reapertura' : 'Rechazar reapertura'} width={440} onClose={() => setDec(null)}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setDec(null)}>Cancelar</button>
            <button className="btn btn-primary" onClick={decidir}>Confirmar</button>
          </>}>
          <div style={{ fontSize: '0.875rem' }}>
            {dec.tipo === 'aprobar' ? 'El incidente volverá al estado "en proceso".' : 'El incidente seguirá resuelto.'}
          </div>
          <Field label={dec.tipo === 'rechazar' ? 'Nota *' : 'Nota (opcional)'}>
            <textarea style={{ ...inputStyle, minHeight: 90, resize: 'vertical' }} value={dec.nota}
              onChange={e => setDec(d => ({ ...d, nota: e.target.value }))} />
          </Field>
          {error && <div style={{ color: 'var(--color-primary-muted)', fontSize: '0.8125rem' }}>{error}</div>}
        </Modal>
      )}
    </>
  );
}
