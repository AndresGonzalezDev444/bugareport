// pages/AnnouncementsPage.jsx - HU10: comunicados
import { useMemo, useState } from 'react';
import { createStore } from '../services/dataStore.js';
import { useStore } from '../hooks/useStore.js';
import { Field, Modal, SourceTag, Cargando, Vacio, inputStyle, fmtFecha, toLocalInput, fromLocalInput } from './s3ui.jsx';

const store = createStore('announcements', 'announcements', { orderBy: 'publish_at' });

function estado(a, now) {
  if (new Date(a.publish_at).getTime() > now) return ['Programado', 'badge-en_proceso'];
  if (a.expires_at && new Date(a.expires_at).getTime() < now) return ['Expirado', 'badge-baja'];
  return ['Vigente', 'badge-resuelto'];
}

const vacio = () => ({ title: '', body: '', publish_at: toLocalInput(), expires_at: '', featured: false });

export default function AnnouncementsPage() {
  const { rows, loading, source, add, edit, del } = useStore(store);
  const [form, setForm] = useState(null);
  const [editId, setEditId] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [error, setError] = useState('');

  const lista = useMemo(() => {
    const now = Date.now();
    return rows
      .map(a => ({ ...a, _est: estado(a, now) }))
      .sort((a, b) => (b.featured - a.featured) || String(b.publish_at).localeCompare(String(a.publish_at)));
  }, [rows]);

  const abrir = (a) => {
    setError('');
    setEditId(a ? a.id : null);
    setForm(a ? {
      title: a.title, body: a.body, featured: !!a.featured,
      publish_at: toLocalInput(a.publish_at), expires_at: a.expires_at ? toLocalInput(a.expires_at) : '',
    } : vacio());
  };

  const guardar = async () => {
    if (!form.title.trim() || !form.body.trim()) { setError('El título y el contenido son obligatorios.'); return; }
    const pub = fromLocalInput(form.publish_at) || new Date().toISOString();
    const exp = fromLocalInput(form.expires_at);
    if (exp && new Date(exp) <= new Date(pub)) { setError('La fecha fin debe ser posterior a la publicación.'); return; }
    const data = { title: form.title.trim(), body: form.body.trim(), featured: form.featured, publish_at: pub, expires_at: exp };
    if (editId) await edit(editId, { ...data, updated_at: new Date().toISOString() });
    else await add(data);
    setForm(null);
  };

  return (
    <>
      <div className="page-sub-header">
        <div className="page-heading">
          <h1>Comunicados</h1>
          <div className="page-heading-sub">Publica avisos oficiales para la ciudadanía <SourceTag source={source} /></div>
        </div>
        <div className="page-actions">
          <button className="btn btn-primary" onClick={() => abrir(null)}>Nuevo comunicado</button>
        </div>
      </div>

      <div className="page-content">
        {loading ? <Cargando /> : lista.length === 0 ? <Vacio>No hay comunicados registrados.</Vacio> : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {lista.map(a => (
              <div className="card" key={a.id}>
                <div className="card-header">
                  <div className="card-title">
                    {a.featured && <span className="badge badge-alta" style={{ marginRight: 8 }}>Destacado</span>}
                    {a.title}
                  </div>
                  <span className={`badge ${a._est[1]}`}>{a._est[0]}</span>
                </div>
                <div style={{ padding: '0 20px 16px' }}>
                  <p style={{ margin: '0 0 10px', whiteSpace: 'pre-wrap', fontSize: '0.875rem' }}>{a.body}</p>
                  <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                    Publicación: {fmtFecha(a.publish_at)} · Fin: {a.expires_at ? fmtFecha(a.expires_at) : 'sin fecha fin'}
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                    <button className="btn btn-outline" onClick={() => abrir(a)}>Editar</button>
                    <button className="btn btn-ghost" onClick={() => setConfirm(a)}>Eliminar</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {form && (
        <Modal title={editId ? 'Editar comunicado' : 'Nuevo comunicado'} onClose={() => setForm(null)}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setForm(null)}>Cancelar</button>
            <button className="btn btn-primary" onClick={guardar}>Guardar</button>
          </>}>
          <Field label="Título *">
            <input style={inputStyle} value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
          </Field>
          <Field label="Contenido *">
            <textarea style={{ ...inputStyle, minHeight: 110, resize: 'vertical' }} value={form.body}
              onChange={e => setForm(f => ({ ...f, body: e.target.value }))} />
          </Field>
          <Field label="Fecha de publicación">
            <input type="datetime-local" style={inputStyle} value={form.publish_at}
              onChange={e => setForm(f => ({ ...f, publish_at: e.target.value }))} />
          </Field>
          <Field label="Fecha fin (opcional)">
            <input type="datetime-local" style={inputStyle} value={form.expires_at}
              onChange={e => setForm(f => ({ ...f, expires_at: e.target.value }))} />
          </Field>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.875rem' }}>
            <input type="checkbox" checked={form.featured} onChange={e => setForm(f => ({ ...f, featured: e.target.checked }))} />
            Destacar comunicado
          </label>
          {error && <div style={{ color: 'var(--color-primary-muted)', fontSize: '0.8125rem' }}>{error}</div>}
        </Modal>
      )}

      {confirm && (
        <Modal title="Eliminar comunicado" width={400} onClose={() => setConfirm(null)}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setConfirm(null)}>Cancelar</button>
            <button className="btn btn-primary" onClick={async () => { await del(confirm.id); setConfirm(null); }}>Eliminar</button>
          </>}>
          <div style={{ fontSize: '0.875rem' }}>¿Eliminar el comunicado "{confirm.title}"? Esta acción no se puede deshacer.</div>
        </Modal>
      )}
    </>
  );
}
