// pages/CitizenRequestsPage.jsx - HU12: solicitudes ciudadanas
import { useMemo, useState } from 'react';
import { createStore } from '../services/dataStore.js';
import { useStore } from '../hooks/useStore.js';
import { Field, Modal, SourceTag, Cargando, Vacio, inputStyle, fmtFecha } from './s3ui.jsx';

const store = createStore('citizen_requests', 'citizen_requests');
const evStore = createStore('citizen_request_events', 'citizen_request_events', { ascending: true });

const TIPOS = { peticion: 'Petición', queja: 'Queja', reclamo: 'Reclamo', sugerencia: 'Sugerencia' };
const ESTADOS = { recibida: 'Recibida', en_revision: 'En revisión', respondida: 'Respondida', cerrada: 'Cerrada' };
const ESTADO_BADGE = { recibida: 'badge-pendiente', en_revision: 'badge-en_proceso', respondida: 'badge-resuelto', cerrada: 'badge-baja' };
const EV_LABEL = { respuesta: 'Respuesta', observacion: 'Observación', estado: 'Cambio de estado' };

const EJEMPLOS = [
  { kind: 'peticion', subject: 'Solicitud de poda de árboles en el parque Cabal', body: 'Las ramas de los árboles del parque Cabal están tocando el cableado. Solicito la poda preventiva.' },
  { kind: 'queja', subject: 'Alumbrado público apagado en la carrera 14', body: 'Hace dos semanas las luminarias de la carrera 14 con calle 6 no funcionan y el sector es inseguro de noche.' },
  { kind: 'reclamo', subject: 'Hueco sin reparar reportado hace un mes', body: 'Reporté un hueco frente a la Basílica del Señor de los Milagros y aún no ha sido atendido.' },
  { kind: 'sugerencia', subject: 'Más canecas de reciclaje en el centro histórico', body: 'Sugiero instalar puntos de reciclaje alrededor de la plaza principal y la zona turística.' },
  { kind: 'peticion', subject: 'Limpieza de alcantarillas antes de la temporada de lluvias', body: 'Las alcantarillas del barrio Rosario están tapadas por hojas y residuos; se inundan con cada aguacero.' },
  { kind: 'queja', subject: 'Ruido de obra fuera del horario permitido', body: 'Una construcción cerca del barrio Las Palmas trabaja con maquinaria hasta pasadas las 10 de la noche.' },
];

const vacio = { kind: 'peticion', subject: '', body: '' };

export default function CitizenRequestsPage() {
  const { rows, loading, source, add, edit, reload } = useStore(store);
  const ev = useStore(evStore);
  const [fTipo, setFTipo] = useState('');
  const [fEstado, setFEstado] = useState('');
  const [q, setQ] = useState('');
  const [selId, setSelId] = useState(null);
  const [nuevo, setNuevo] = useState(null);
  const [error, setError] = useState('');
  const [nota, setNota] = useState({ kind: 'respuesta', text: '' });
  const [nuevoEstado, setNuevoEstado] = useState('');

  const lista = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows.filter(r =>
      (!fTipo || r.kind === fTipo) && (!fEstado || r.status === fEstado) &&
      (!t || `${r.subject} ${r.body}`.toLowerCase().includes(t)));
  }, [rows, fTipo, fEstado, q]);

  const sel = rows.find(r => r.id === selId) || null;
  const eventos = useMemo(
    () => ev.rows.filter(e => e.request_id === selId).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))),
    [ev.rows, selId]);

  const cargarEjemplos = async () => {
    for (const e of EJEMPLOS) await store.insert({ ...e, status: 'recibida' });
    await reload();
  };

  const registrarManual = async () => {
    if (!nuevo.subject.trim() || !nuevo.body.trim()) { setError('El asunto y el detalle son obligatorios.'); return; }
    const r = await add({ kind: nuevo.kind, subject: nuevo.subject.trim(), body: nuevo.body.trim(), status: 'recibida' });
    await evStore.insert({ request_id: r.id, kind: 'estado', status: 'recibida', note: 'Solicitud registrada manualmente', author: 'Admin' });
    await ev.reload();
    setNuevo(null);
    setSelId(r.id);
  };

  const guardarEvento = async () => {
    if (!nota.text.trim()) return;
    await evStore.insert({ request_id: sel.id, kind: nota.kind, note: nota.text.trim(), author: 'Admin' });
    if (nota.kind === 'respuesta' && sel.status === 'recibida') {
      await evStore.insert({ request_id: sel.id, kind: 'estado', status: 'respondida', note: 'Estado actualizado al responder', author: 'Admin' });
      await edit(sel.id, { status: 'respondida', updated_at: new Date().toISOString() });
    }
    await ev.reload();
    setNota(n => ({ ...n, text: '' }));
  };

  const cambiarEstado = async () => {
    if (!nuevoEstado || nuevoEstado === sel.status) return;
    await evStore.insert({ request_id: sel.id, kind: 'estado', status: nuevoEstado, note: `Estado: ${ESTADOS[sel.status]} a ${ESTADOS[nuevoEstado]}`, author: 'Admin' });
    await edit(sel.id, { status: nuevoEstado, updated_at: new Date().toISOString() });
    await ev.reload();
    setNuevoEstado('');
  };

  return (
    <>
      <div className="page-sub-header">
        <div className="page-heading">
          <h1>Solicitudes ciudadanas</h1>
          <div className="page-heading-sub">Peticiones, quejas, reclamos y sugerencias <SourceTag source={source} /></div>
        </div>
        <div className="page-actions">
          <button className="btn btn-outline" onClick={cargarEjemplos}>Cargar datos de ejemplo</button>
          <button className="btn btn-primary" onClick={() => { setError(''); setNuevo({ ...vacio }); }}>Registrar solicitud manual</button>
        </div>
      </div>

      <div className="page-content">
        <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
          <input style={{ ...inputStyle, width: 260 }} placeholder="Buscar solicitud..." value={q} onChange={e => setQ(e.target.value)} />
          <select className="select-filter" value={fTipo} onChange={e => setFTipo(e.target.value)}>
            <option value="">Todos los tipos</option>
            {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select className="select-filter" value={fEstado} onChange={e => setFEstado(e.target.value)}>
            <option value="">Todos los estados</option>
            {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: sel ? 'minmax(0,1fr) minmax(0,1fr)' : '1fr', gap: 16, alignItems: 'start' }}>
          <div className="card">
            {loading ? <Cargando /> : lista.length === 0 ? <Vacio>No hay solicitudes. Puedes cargar datos de ejemplo o registrar una manual.</Vacio> : (
              <table className="incidents-table">
                <thead><tr><th>Asunto</th><th>Tipo</th><th>Estado</th><th>Fecha</th></tr></thead>
                <tbody>
                  {lista.map(r => (
                    <tr key={r.id} onClick={() => { setSelId(r.id); setNuevoEstado(''); }} style={{ cursor: 'pointer', background: r.id === selId ? 'var(--border-soft)' : undefined }}>
                      <td>{r.subject}</td>
                      <td>{TIPOS[r.kind] || r.kind}</td>
                      <td><span className={`badge ${ESTADO_BADGE[r.status] || ''}`}>{ESTADOS[r.status] || r.status}</span></td>
                      <td>{fmtFecha(r.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {sel && (
            <div className="card">
              <div className="card-header">
                <div className="card-title">{sel.subject}</div>
                <button className="btn btn-ghost" onClick={() => setSelId(null)}>Cerrar</button>
              </div>
              <div style={{ padding: '0 20px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                  {TIPOS[sel.kind] || sel.kind} · <span className={`badge ${ESTADO_BADGE[sel.status] || ''}`}>{ESTADOS[sel.status] || sel.status}</span> · {fmtFecha(sel.created_at)}
                </div>
                <p style={{ margin: 0, fontSize: '0.875rem', whiteSpace: 'pre-wrap' }}>{sel.body}</p>

                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.8125rem', marginBottom: 8 }}>Historial</div>
                  {eventos.length === 0 ? <div style={{ fontSize: '0.8125rem', color: 'var(--color-text-muted)' }}>Sin eventos registrados.</div> : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {eventos.map(e => (
                        <div key={e.id} style={{ borderLeft: '3px solid var(--border-medium)', paddingLeft: 10, fontSize: '0.8125rem' }}>
                          <div style={{ fontWeight: 600 }}>{EV_LABEL[e.kind] || e.kind}{e.status ? ` - ${ESTADOS[e.status] || e.status}` : ''}</div>
                          {e.note && <div style={{ whiteSpace: 'pre-wrap' }}>{e.note}</div>}
                          <div style={{ color: 'var(--color-text-muted)', fontSize: '0.6875rem' }}>{e.author || 'Sistema'} · {fmtFecha(e.created_at)}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <select className="select-filter" value={nota.kind} onChange={e => setNota(n => ({ ...n, kind: e.target.value }))}>
                    <option value="respuesta">Respuesta al ciudadano</option>
                    <option value="observacion">Observación interna</option>
                  </select>
                  <textarea style={{ ...inputStyle, minHeight: 70, resize: 'vertical' }} placeholder="Escribe la respuesta u observación..."
                    value={nota.text} onChange={e => setNota(n => ({ ...n, text: e.target.value }))} />
                  <div><button className="btn btn-primary" onClick={guardarEvento} disabled={!nota.text.trim()}>Registrar</button></div>
                </div>

                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <select className="select-filter" value={nuevoEstado} onChange={e => setNuevoEstado(e.target.value)}>
                    <option value="">Cambiar estado...</option>
                    {Object.entries(ESTADOS).filter(([k]) => k !== sel.status).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <button className="btn btn-outline" onClick={cambiarEstado} disabled={!nuevoEstado}>Aplicar</button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {nuevo && (
        <Modal title="Registrar solicitud manual" onClose={() => setNuevo(null)}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setNuevo(null)}>Cancelar</button>
            <button className="btn btn-primary" onClick={registrarManual}>Registrar</button>
          </>}>
          <Field label="Tipo">
            <select className="select-filter" style={{ width: '100%' }} value={nuevo.kind} onChange={e => setNuevo(n => ({ ...n, kind: e.target.value }))}>
              {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="Asunto *">
            <input style={inputStyle} value={nuevo.subject} onChange={e => setNuevo(n => ({ ...n, subject: e.target.value }))} />
          </Field>
          <Field label="Detalle *">
            <textarea style={{ ...inputStyle, minHeight: 100, resize: 'vertical' }} value={nuevo.body} onChange={e => setNuevo(n => ({ ...n, body: e.target.value }))} />
          </Field>
          {error && <div style={{ color: 'var(--color-primary-muted)', fontSize: '0.8125rem' }}>{error}</div>}
        </Modal>
      )}
    </>
  );
}
