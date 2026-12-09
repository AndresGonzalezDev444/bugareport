// pages/InterventionsPage.jsx - HU9: intervenciones urbanas
import { useMemo, useState } from 'react';
import { createStore } from '../services/dataStore.js';
import { useStore } from '../hooks/useStore.js';
import { Field, Modal, SourceTag, Cargando, Vacio, inputStyle, fmtFecha, toLocalInput, fromLocalInput, QUADRANTS } from './s3ui.jsx';

const store = createStore('interventions', 'interventions', { orderBy: 'starts_at' });

const TIPOS = { mantenimiento: 'Mantenimiento', cierre_vial: 'Cierre vial', obra: 'Obra', otro: 'Otro' };
const LIBRE = '__libre__';

function fase(i, now) {
  if (new Date(i.ends_at).getTime() < now) return 'finalizadas';
  if (new Date(i.starts_at).getTime() > now) return 'proximas';
  return 'vigentes';
}
const FASE_BADGE = { vigentes: ['Vigente', 'badge-resuelto'], proximas: ['Próxima', 'badge-en_proceso'], finalizadas: ['Finalizada', 'badge-baja'] };

const vacio = () => {
  const ini = new Date(); const fin = new Date(Date.now() + 86400000);
  return { title: '', description: '', kind: 'mantenimiento', sectorSel: 'Q-01', sectorLibre: '', starts_at: toLocalInput(ini), ends_at: toLocalInput(fin), published: false };
};

export default function InterventionsPage() {
  const { rows, loading, source, add, edit, del } = useStore(store);
  const [filtro, setFiltro] = useState('todas');
  const [form, setForm] = useState(null);
  const [editId, setEditId] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [error, setError] = useState('');

  const lista = useMemo(() => {
    const now = Date.now();
    return rows.map(i => ({ ...i, _fase: fase(i, now) }))
      .filter(i => filtro === 'todas' || i._fase === filtro)
      .sort((a, b) => String(b.starts_at).localeCompare(String(a.starts_at)));
  }, [rows, filtro]);

  const abrir = (i) => {
    setError('');
    setEditId(i ? i.id : null);
    if (!i) { setForm(vacio()); return; }
    const enLista = QUADRANTS.includes(i.sector);
    setForm({
      title: i.title, description: i.description || '', kind: i.kind,
      sectorSel: enLista ? i.sector : LIBRE, sectorLibre: enLista ? '' : i.sector,
      starts_at: toLocalInput(i.starts_at), ends_at: toLocalInput(i.ends_at), published: !!i.published,
    });
  };

  const guardar = async () => {
    const sector = form.sectorSel === LIBRE ? form.sectorLibre.trim() : form.sectorSel;
    if (!form.title.trim() || !sector) { setError('El título y el sector son obligatorios.'); return; }
    const ini = fromLocalInput(form.starts_at); const fin = fromLocalInput(form.ends_at);
    if (!ini || !fin || new Date(fin) <= new Date(ini)) { setError('El fin debe ser posterior al inicio.'); return; }
    const data = { title: form.title.trim(), description: form.description.trim(), kind: form.kind, sector, starts_at: ini, ends_at: fin, published: form.published };
    if (editId) await edit(editId, data); else await add(data);
    setForm(null);
  };

  return (
    <>
      <div className="page-sub-header">
        <div className="page-heading">
          <h1>Intervenciones urbanas</h1>
          <div className="page-heading-sub">Mantenimientos, cierres viales y obras programadas <SourceTag source={source} /></div>
        </div>
        <div className="page-actions">
          <select className="select-filter" value={filtro} onChange={e => setFiltro(e.target.value)}>
            <option value="todas">Todas</option>
            <option value="vigentes">Vigentes</option>
            <option value="proximas">Próximas</option>
            <option value="finalizadas">Finalizadas</option>
          </select>
          <button className="btn btn-primary" onClick={() => abrir(null)}>Nueva intervención</button>
        </div>
      </div>

      <div className="page-content">
        {loading ? <Cargando /> : lista.length === 0 ? <Vacio>No hay intervenciones para este filtro.</Vacio> : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {lista.map(i => (
              <div className="card" key={i.id}>
                <div className="card-header">
                  <div className="card-title">{i.title}</div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <span className={`badge ${FASE_BADGE[i._fase][1]}`}>{FASE_BADGE[i._fase][0]}</span>
                    <span className={`badge ${i.published ? 'badge-resuelto' : 'badge-pendiente'}`}>{i.published ? 'Publicada' : 'Borrador'}</span>
                  </div>
                </div>
                <div style={{ padding: '0 20px 16px' }}>
                  {i.description && <p style={{ margin: '0 0 10px', fontSize: '0.875rem', whiteSpace: 'pre-wrap' }}>{i.description}</p>}
                  <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                    {TIPOS[i.kind] || i.kind} · Sector {i.sector} · {fmtFecha(i.starts_at)} a {fmtFecha(i.ends_at)}
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                    {!i.published && <button className="btn btn-primary" onClick={() => edit(i.id, { published: true })}>Publicar aviso</button>}
                    <button className="btn btn-outline" onClick={() => abrir(i)}>Editar</button>
                    <button className="btn btn-ghost" onClick={() => setConfirm(i)}>Eliminar</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {form && (
        <Modal title={editId ? 'Editar intervención' : 'Nueva intervención'} onClose={() => setForm(null)}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setForm(null)}>Cancelar</button>
            <button className="btn btn-primary" onClick={guardar}>Guardar</button>
          </>}>
          <Field label="Título *">
            <input style={inputStyle} value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
          </Field>
          <Field label="Descripción">
            <textarea style={{ ...inputStyle, minHeight: 80, resize: 'vertical' }} value={form.description}
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
          </Field>
          <Field label="Tipo">
            <select className="select-filter" style={{ width: '100%' }} value={form.kind} onChange={e => setForm(f => ({ ...f, kind: e.target.value }))}>
              {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="Sector *">
            <select className="select-filter" style={{ width: '100%' }} value={form.sectorSel} onChange={e => setForm(f => ({ ...f, sectorSel: e.target.value }))}>
              {QUADRANTS.map(q => <option key={q} value={q}>{q}</option>)}
              <option value={LIBRE}>Otro (texto libre)</option>
            </select>
            {form.sectorSel === LIBRE && (
              <input style={{ ...inputStyle, marginTop: 8 }} placeholder="Barrio o sector" value={form.sectorLibre}
                onChange={e => setForm(f => ({ ...f, sectorLibre: e.target.value }))} />
            )}
          </Field>
          <Field label="Inicio">
            <input type="datetime-local" style={inputStyle} value={form.starts_at} onChange={e => setForm(f => ({ ...f, starts_at: e.target.value }))} />
          </Field>
          <Field label="Fin">
            <input type="datetime-local" style={inputStyle} value={form.ends_at} onChange={e => setForm(f => ({ ...f, ends_at: e.target.value }))} />
          </Field>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.875rem' }}>
            <input type="checkbox" checked={form.published} onChange={e => setForm(f => ({ ...f, published: e.target.checked }))} />
            Publicado
          </label>
          {error && <div style={{ color: 'var(--color-primary-muted)', fontSize: '0.8125rem' }}>{error}</div>}
        </Modal>
      )}

      {confirm && (
        <Modal title="Eliminar intervención" width={400} onClose={() => setConfirm(null)}
          footer={<>
            <button className="btn btn-ghost" onClick={() => setConfirm(null)}>Cancelar</button>
            <button className="btn btn-primary" onClick={async () => { await del(confirm.id); setConfirm(null); }}>Eliminar</button>
          </>}>
          <div style={{ fontSize: '0.875rem' }}>¿Eliminar la intervención "{confirm.title}"?</div>
        </Modal>
      )}
    </>
  );
}
