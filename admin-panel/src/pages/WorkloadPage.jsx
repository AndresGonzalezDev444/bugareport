// pages/WorkloadPage.jsx
// HU5 - Control de carga de trabajo del personal con CRUD completo

import { useMemo, useState } from 'react';
import { IconSquad, IconAlert, IconX, IconCheck, IconUser, IconValidate } from '../components/ui/Icons.jsx';
import { loadAssignRules, saveAssignRules, DEFAULT_RULES, suggestAssignment } from '../utils/autoAssign.js';
import { CATEGORY_LABELS, incidentId } from '../utils/statusHelpers.js';

function BarraCarga({ valor, maximo }) {
  const pct = maximo > 0 ? Math.round((valor / maximo) * 100) : 0;
  const color =
    pct >= 80 ? '#BA1A1A' :
    pct >= 50 ? '#86521B' :
    'var(--color-success)';

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
      <div style={{
        flex: 1, height: 6, background: 'var(--border-soft)', borderRadius: 3, overflow: 'hidden',
      }}>
        <div style={{
          height: '100%', width: `${pct}%`, background: color,
          borderRadius: 3, transition: 'width 300ms ease',
        }} />
      </div>
      <span style={{ fontSize: '0.6875rem', fontWeight: 700, color, minWidth: 28, textAlign: 'right' }}>
        {pct}%
      </span>
    </div>
  );
}

const CARGOS_DISPONIBLES = [
  'Ingeniero Civil',
  'Ingeniero de Redes',
  'Tecnico de Campo',
  'Inspector Municipal',
  'Supervisor de Cuadrilla',
  'Gestor Social',
  'Operario de Maquinaria',
  'Coordinador de Zona',
  'Asistente Administrativo',
];

const ESPECIALIDADES = [
  'Vias y Pavimento',
  'Servicios Publicos',
  'Bacheo y Reparacion',
  'Control Comunitario',
  'Aseo Urbano y Parques',
  'Atencion Ciudadana',
  'Equipo Pesado',
  'Logistica y Despacho',
  'Redes Electricas',
  'Acueducto y Alcantarillado',
];

const FORM_VACIO = { nombre: '', cargo: '', especialidad: '', telefono: '' };

export default function WorkloadPage({ staff, assignments, agregarStaff, desactivarStaff, actualizarStaff, incidents = [], onAsignar, onRegistrarAccion }) {
  const [vista, setVista]               = useState('personal'); // 'personal' | 'auto'
  const [rules, setRules]               = useState(loadAssignRules);
  const [overrideSel, setOverrideSel]   = useState({});
  const [autoMsg, setAutoMsg]           = useState('');
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editando, setEditando]         = useState(null); // null = nuevo, objeto = editar
  const [form, setForm]                 = useState(FORM_VACIO);
  const [errForm, setErrForm]           = useState('');
  const [confirmDelete, setConfirmDelete] = useState(null); // id del miembro a eliminar

  // Calcular carga por miembro usando el assignments del store
  const cargas = useMemo(() => {
    // assignments = { [incidentId]: [{ staffId, assignedAt }] }
    const totalPorStaff = {};
    Object.values(assignments || {}).forEach(asigs => {
      asigs.forEach(a => {
        totalPorStaff[a.staffId] = (totalPorStaff[a.staffId] || 0) + 1;
      });
    });

    return staff
      .filter(s => s.activo)
      .map(miembro => ({
        miembro,
        totalAsignados: totalPorStaff[miembro.id] || 0,
      }))
      .sort((a, b) => b.totalAsignados - a.totalAsignados);
  }, [staff, assignments]);

  const maxCarga          = cargas.reduce((m, c) => Math.max(m, c.totalAsignados), 0);
  const totalAsignaciones = cargas.reduce((s, c) => s + c.totalAsignados, 0);
  const staffActivo       = staff.filter(s => s.activo).length;

  // Incidentes sin asignar con propuesta inteligente (HU2)
  const sinAsignar = useMemo(() => {
    return (incidents || [])
      .filter(i => i.status !== 'resuelto' && (!assignments?.[i.id] || assignments[i.id].length === 0))
      .map(inc => ({ inc, sug: suggestAssignment(inc, staff, assignments, rules) }));
  }, [incidents, staff, assignments, rules]);

  function updateRule(id, patch) {
    setRules(prev => {
      const next = prev.map(r => (r.id === id ? { ...r, ...patch } : r));
      saveAssignRules(next);
      return next;
    });
  }

  function ejecutarUna(inc, sug) {
    const chosenId = overrideSel[inc.id] || sug?.staff?.id;
    if (!chosenId) return;
    const chosen = staff.find(s => s.id === chosenId);
    const modified = overrideSel[inc.id] && overrideSel[inc.id] !== sug?.staff?.id;
    const just = modified
      ? `Asignacion ajustada por coordinador a ${chosen?.nombre} (${chosen?.cargo}); sugerencia inicial: ${sug?.staff?.nombre || 'ninguna'}.`
      : (sug?.justification || 'Asignacion automatica por reglas.');
    onAsignar?.(inc.id, chosenId, modified ? 'Coordinador' : 'Auto-Reglas', just);
    onRegistrarAccion?.(inc.id, {
      action: 'asignacion_inteligente',
      newValue: chosen ? `${chosen.nombre} (${chosen.cargo})` : chosenId,
      adminName: 'Admin',
      notes: just,
    });
    setAutoMsg(`Asignado ${incidentId(inc.id)} a ${chosen?.nombre || chosenId}.`);
    setTimeout(() => setAutoMsg(''), 3500);
  }

  function ejecutarLote() {
    let localAsigs = { ...(assignments || {}) };
    let count = 0;
    sinAsignar.forEach(({ inc }) => {
      const sug = suggestAssignment(inc, staff, localAsigs, rules);
      const chosenId = overrideSel[inc.id] || sug?.staff?.id;
      if (!chosenId) return;
      const chosen = staff.find(s => s.id === chosenId);
      const just = sug?.justification || 'Asignacion automatica en lote.';
      onAsignar?.(inc.id, chosenId, 'Auto-Reglas', just);
      onRegistrarAccion?.(inc.id, {
        action: 'asignacion_inteligente',
        newValue: chosen ? `${chosen.nombre} (${chosen.cargo})` : chosenId,
        adminName: 'Admin',
        notes: just,
      });
      localAsigs = { ...localAsigs, [inc.id]: [{ staffId: chosenId }] };
      count++;
    });
    setAutoMsg(`Se ejecutaron ${count} asignacion(es) automaticas con balanceo de carga.`);
    setTimeout(() => setAutoMsg(''), 4000);
  }

  // ── CRUD ──────────────────────────────────────────────────────
  function abrirNuevo() {
    setEditando(null);
    setForm(FORM_VACIO);
    setErrForm('');
    setModalAbierto(true);
  }

  function abrirEditar(miembro) {
    setEditando(miembro);
    setForm({
      nombre:       miembro.nombre       || '',
      cargo:        miembro.cargo        || '',
      especialidad: miembro.especialidad || '',
      telefono:     miembro.telefono     || '',
    });
    setErrForm('');
    setModalAbierto(true);
  }

  function cerrarModal() {
    setModalAbierto(false);
    setEditando(null);
    setErrForm('');
  }

  function handleGuardar() {
    if (!form.nombre.trim()) { setErrForm('El nombre es obligatorio.'); return; }
    if (!form.cargo.trim())  { setErrForm('El cargo es obligatorio.');  return; }

    if (editando) {
      actualizarStaff?.(editando.id, { ...form, nombre: form.nombre.trim() });
    } else {
      agregarStaff?.({ ...form, nombre: form.nombre.trim() });
    }
    cerrarModal();
  }

  function handleEliminar(id) {
    desactivarStaff?.(id);
    setConfirmDelete(null);
  }

  return (
    <>
      <div className="page-sub-header">
        <div className="page-heading">
          <h1>Control de Personal</h1>
          <div className="page-heading-sub">Carga de trabajo y gestion del equipo municipal</div>
        </div>
        <div className="page-actions">
          <button className="btn btn-primary" onClick={abrirNuevo}>
            <IconSquad size={13} />
            Agregar miembro
          </button>
        </div>
      </div>

      <div className="page-content">
        {/* Tabs Personal / Asignacion automatica HU2 */}
        <div style={{ display: 'flex', gap: 6, marginBottom: 16, borderBottom: '1px solid var(--border-soft)' }}>
          {[
            { id: 'personal', label: 'Personal y carga' },
            { id: 'auto',     label: `Asignacion inteligente (${sinAsignar.length} sin asignar)` },
          ].map(t => (
            <button
              key={t.id}
              onClick={() => setVista(t.id)}
              style={{
                padding: '8px 16px', border: 'none', cursor: 'pointer', fontSize: '0.8125rem', fontWeight: 700,
                background: vista === t.id ? 'rgba(91,5,16,0.08)' : 'transparent',
                color: vista === t.id ? 'var(--color-primary)' : 'var(--color-text-muted)',
                borderBottom: vista === t.id ? '2px solid var(--color-primary)' : '2px solid transparent',
                borderRadius: '6px 6px 0 0',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {vista === 'auto' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {autoMsg && (
              <div style={{ padding: '10px 14px', background: '#DCFCE7', color: '#166534', borderRadius: 8, fontSize: '0.82rem', fontWeight: 600 }}>
                {autoMsg}
              </div>
            )}

            {/* Reglas configurables */}
            <div className="card" style={{ overflow: 'hidden' }}>
              <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div className="card-title">Reglas de asignacion automatica</div>
                  <div className="card-subtitle">Define la entidad, especialidades preferidas y tope de carga por categoria</div>
                </div>
                <button className="btn btn-ghost" style={{ fontSize: '0.75rem' }} onClick={() => { setRules(DEFAULT_RULES); saveAssignRules(DEFAULT_RULES); }}>
                  Restaurar reglas
                </button>
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Categoria</th>
                    <th>Entidad responsable</th>
                    <th>Especialidades</th>
                    <th style={{ width: 110 }}>Carga max.</th>
                    <th style={{ width: 90 }}>Activa</th>
                  </tr>
                </thead>
                <tbody>
                  {rules.map(r => (
                    <tr key={r.id}>
                      <td style={{ fontWeight: 700 }}>{CATEGORY_LABELS[r.category] || r.category}</td>
                      <td>
                        <input
                          value={r.entity}
                          onChange={e => updateRule(r.id, { entity: e.target.value })}
                          style={{ width: '100%', padding: '5px 8px', fontSize: '0.8rem', border: '1px solid var(--border-medium)', borderRadius: 6 }}
                        />
                      </td>
                      <td style={{ fontSize: '0.76rem', color: 'var(--color-text-muted)' }}>{(r.specialties || []).join(', ')}</td>
                      <td>
                        <input
                          type="number" min={1} max={30} value={r.maxLoad}
                          onChange={e => updateRule(r.id, { maxLoad: Number(e.target.value) || 1 })}
                          style={{ width: 70, padding: '4px 8px', fontSize: '0.8rem', border: '1px solid var(--border-medium)', borderRadius: 6 }}
                        />
                      </td>
                      <td>
                        <input type="checkbox" checked={r.enabled !== false} onChange={e => updateRule(r.id, { enabled: e.target.checked })} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Propuestas de asignacion para incidentes sin asignar */}
            <div className="card" style={{ overflow: 'hidden' }}>
              <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div>
                  <div className="card-title">Propuestas de asignacion ({sinAsignar.length})</div>
                  <div className="card-subtitle">El coordinador puede aceptar, ajustar o ejecutar todas las asignaciones con su justificacion</div>
                </div>
                {sinAsignar.length > 0 && (
                  <button className="btn btn-primary" onClick={ejecutarLote}>
                    <IconValidate size={13} /> Ejecutar asignacion automatica ({sinAsignar.length})
                  </button>
                )}
              </div>
              {sinAsignar.length === 0 ? (
                <div className="empty-state" style={{ padding: 40 }}>
                  <div className="empty-state-title">Todos los incidentes activos tienen responsable asignado</div>
                </div>
              ) : (
                <div>
                  {sinAsignar.map(({ inc, sug }) => (
                    <div key={inc.id} style={{ padding: '12px 18px', borderBottom: '1px solid var(--border-soft)', display: 'grid', gridTemplateColumns: '1fr 220px 110px', gap: 14, alignItems: 'center' }}>
                      <div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 3 }}>
                          <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-primary)' }}>{incidentId(inc.id)}</span>
                          <span style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--color-navy)' }}>{inc.title}</span>
                          <span style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)' }}>{inc.quadrant || 'Sin asignar'}</span>
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--color-text-muted)', lineHeight: 1.4 }}>
                          {sug ? sug.justification : 'Sin personal activo disponible'}
                        </div>
                      </div>
                      <select
                        className="select-filter"
                        value={overrideSel[inc.id] ?? sug?.staff?.id ?? ''}
                        onChange={e => setOverrideSel(p => ({ ...p, [inc.id]: e.target.value }))}
                        style={{ fontSize: '0.78rem' }}
                      >
                        {staff.filter(s => s.activo !== false).map(s => (
                          <option key={s.id} value={s.id}>{s.nombre} — {s.cargo}</option>
                        ))}
                      </select>
                      <button className="btn btn-outline" style={{ fontSize: '0.76rem' }} onClick={() => ejecutarUna(inc, sug)} disabled={!sug && !overrideSel[inc.id]}>
                        Asignar
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {vista === 'personal' && <>

        {/* KPIs */}
        <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: 20 }}>
          <div className="kpi-card">
            <div className="kpi-card-top">
              <span className="kpi-label">Personal activo</span>
              <IconSquad size={16} style={{ color: 'var(--color-navy)', opacity: 0.4 }} />
            </div>
            <span className="kpi-value">{staffActivo}</span>
            <div className="kpi-sub">{staff.length} en total ({staff.length - staffActivo} inactivos)</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-card-top">
              <span className="kpi-label">Total asignaciones</span>
            </div>
            <span className="kpi-value">{totalAsignaciones}</span>
            <div className="kpi-sub">Reportes con responsable asignado</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-card-top">
              <span className="kpi-label">Mayor carga</span>
              <IconAlert size={14} style={{ color: maxCarga > 5 ? '#BA1A1A' : 'var(--color-text-muted)' }} />
            </div>
            <span className="kpi-value">{cargas[0]?.miembro.nombre.split(' ')[0] || '—'}</span>
            <div className="kpi-sub">
              {cargas[0]?.totalAsignados > 0
                ? `${cargas[0].totalAsignados} reportes asignados`
                : 'Sin asignaciones aun'}
            </div>
          </div>
        </div>

        {/* Tabla de personal con carga */}
        <div className="card" style={{ overflow: 'hidden', marginBottom: 16 }}>
          <div className="card-header">
            <div>
              <div className="card-title">Carga de trabajo por miembro</div>
              <div className="card-subtitle">Las asignaciones se hacen desde el drawer de cada incidente</div>
            </div>
          </div>

          {cargas.length === 0 ? (
            <div className="empty-state" style={{ padding: 48 }}>
              <IconSquad size={32} className="empty-state-icon" />
              <div className="empty-state-title">Sin personal activo</div>
              <div className="empty-state-sub">Agrega miembros usando el boton superior</div>
            </div>
          ) : (
            <div>
              {cargas.map(({ miembro, totalAsignados }) => (
                <div
                  key={miembro.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '220px 1fr 60px 72px',
                    alignItems: 'center',
                    gap: 20,
                    padding: '14px 20px',
                    borderBottom: '1px solid var(--border-soft)',
                  }}
                >
                  {/* Info del miembro */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{
                      width: 36, height: 36, borderRadius: '50%',
                      background: 'var(--color-navy)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                    }}>
                      <span style={{ fontFamily: 'Montserrat, sans-serif', fontWeight: 700, fontSize: '0.75rem', color: 'white' }}>
                        {miembro.nombre.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                      </span>
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.8125rem', color: 'var(--color-navy)' }}>
                        {miembro.nombre}
                      </div>
                      <div style={{ fontSize: '0.6875rem', color: 'var(--color-text-muted)' }}>
                        {miembro.cargo}
                      </div>
                      {miembro.especialidad && (
                        <div style={{ fontSize: '0.5625rem', color: 'var(--color-text-muted)', fontStyle: 'italic', marginTop: 1 }}>
                          {miembro.especialidad}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Barra de carga */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <BarraCarga valor={totalAsignados} maximo={Math.max(maxCarga, 1)} />
                    <div style={{ fontSize: '0.5625rem', color: 'var(--color-text-muted)' }}>
                      {totalAsignados === 0
                        ? 'Sin reportes asignados'
                        : `${totalAsignados} asignacion${totalAsignados > 1 ? 'es' : ''} activa${totalAsignados > 1 ? 's' : ''}`
                      }
                    </div>
                  </div>

                  {/* Contador */}
                  <div style={{ textAlign: 'center' }}>
                    <span style={{
                      fontFamily: 'Montserrat, sans-serif', fontWeight: 700, fontSize: '1.25rem',
                      color: totalAsignados === 0 ? 'var(--color-text-muted)'
                        : totalAsignados >= maxCarga && maxCarga > 0 ? '#BA1A1A'
                        : 'var(--color-navy)',
                    }}>
                      {totalAsignados}
                    </span>
                    <div style={{ fontSize: '0.5625rem', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      reportes
                    </div>
                  </div>

                  {/* Acciones */}
                  <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                    <button
                      className="btn btn-ghost btn-icon"
                      title="Editar miembro"
                      onClick={() => abrirEditar(miembro)}
                    >
                      <IconUser size={13} />
                    </button>
                    <button
                      className="btn btn-ghost btn-icon"
                      title="Desactivar miembro"
                      onClick={() => setConfirmDelete(miembro.id)}
                      style={{ color: 'var(--color-danger)' }}
                    >
                      <IconX size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Personal inactivo */}
        {staff.filter(s => !s.activo).length > 0 && (
          <div className="card" style={{ overflow: 'hidden' }}>
            <div className="card-header">
              <div>
                <div className="card-title">Personal inactivo</div>
                <div className="card-subtitle">Miembros desactivados — no aparecen en asignaciones</div>
              </div>
            </div>
            <div>
              {staff.filter(s => !s.activo).map(miembro => (
                <div key={miembro.id} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 20px', borderBottom: '1px solid var(--border-soft)',
                  opacity: 0.6,
                }}>
                  <div>
                    <span style={{ fontWeight: 600, fontSize: '0.8125rem', color: 'var(--color-text-dark)' }}>
                      {miembro.nombre}
                    </span>
                    <span style={{ fontSize: '0.6875rem', color: 'var(--color-text-muted)', marginLeft: 8 }}>
                      {miembro.cargo}
                    </span>
                  </div>
                  <button
                    className="btn btn-outline"
                    style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                    onClick={() => actualizarStaff?.(miembro.id, { activo: true })}
                  >
                    Reactivar
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
        </>}
      </div>

      {/* ── Modal CRUD ── */}
      {modalAbierto && (
        <>
          <div
            className="drawer-overlay"
            onClick={cerrarModal}
            style={{ zIndex: 900 }}
          />
          <div style={{
            position: 'fixed', top: '50%', left: '50%',
            transform: 'translate(-50%, -50%)',
            width: 460, background: 'var(--bg-card)',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--border-medium)',
            boxShadow: '0 16px 48px rgba(0,0,0,0.22)',
            zIndex: 1000, padding: 28,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
              <div style={{ fontFamily: 'Montserrat, sans-serif', fontWeight: 700, fontSize: '1rem', color: 'var(--color-navy)' }}>
                {editando ? 'Editar miembro del personal' : 'Agregar nuevo miembro'}
              </div>
              <button className="btn btn-ghost btn-icon" onClick={cerrarModal}>
                <IconX size={14} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Nombre */}
              <div>
                <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
                  Nombre completo *
                </label>
                <input
                  type="text"
                  value={form.nombre}
                  onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))}
                  placeholder="Ej. Carlos Restrepo"
                  style={{
                    width: '100%', boxSizing: 'border-box',
                    padding: '8px 12px', fontSize: '0.875rem',
                    border: '1px solid var(--border-medium)',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-input, var(--bg-header))',
                    color: 'var(--color-text-dark)',
                    outline: 'none',
                    fontFamily: 'Inter, sans-serif',
                  }}
                />
              </div>

              {/* Cargo */}
              <div>
                <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
                  Cargo *
                </label>
                <select
                  value={form.cargo}
                  onChange={e => setForm(f => ({ ...f, cargo: e.target.value }))}
                  className="select-filter"
                  style={{ width: '100%', fontSize: '0.875rem', padding: '8px 12px' }}
                >
                  <option value="">Seleccionar cargo...</option>
                  {CARGOS_DISPONIBLES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>

              {/* Especialidad */}
              <div>
                <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
                  Especialidad
                </label>
                <select
                  value={form.especialidad}
                  onChange={e => setForm(f => ({ ...f, especialidad: e.target.value }))}
                  className="select-filter"
                  style={{ width: '100%', fontSize: '0.875rem', padding: '8px 12px' }}
                >
                  <option value="">Seleccionar especialidad...</option>
                  {ESPECIALIDADES.map(e => <option key={e} value={e}>{e}</option>)}
                </select>
              </div>

              {/* Telefono */}
              <div>
                <label style={{ display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
                  Telefono / Celular
                </label>
                <input
                  type="tel"
                  value={form.telefono}
                  onChange={e => setForm(f => ({ ...f, telefono: e.target.value }))}
                  placeholder="Ej. 311 234 5678"
                  style={{
                    width: '100%', boxSizing: 'border-box',
                    padding: '8px 12px', fontSize: '0.875rem',
                    border: '1px solid var(--border-medium)',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-input, var(--bg-header))',
                    color: 'var(--color-text-dark)',
                    outline: 'none',
                    fontFamily: 'Inter, sans-serif',
                  }}
                />
              </div>

              {/* Error */}
              {errForm && (
                <div style={{ fontSize: '0.75rem', color: 'var(--color-danger)', fontWeight: 600 }}>
                  {errForm}
                </div>
              )}
            </div>

            {/* Botones */}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 24 }}>
              <button className="btn btn-ghost" onClick={cerrarModal}>
                Cancelar
              </button>
              <button className="btn btn-primary" onClick={handleGuardar}>
                <IconCheck size={13} />
                {editando ? 'Guardar cambios' : 'Agregar miembro'}
              </button>
            </div>
          </div>
        </>
      )}

      {/* ── Confirmacion de desactivacion ── */}
      {confirmDelete && (
        <>
          <div className="drawer-overlay" onClick={() => setConfirmDelete(null)} style={{ zIndex: 900 }} />
          <div style={{
            position: 'fixed', top: '50%', left: '50%',
            transform: 'translate(-50%, -50%)',
            width: 360, background: 'var(--bg-card)',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--border-medium)',
            boxShadow: '0 16px 48px rgba(0,0,0,0.22)',
            zIndex: 1000, padding: 24,
            textAlign: 'center',
          }}>
            <div style={{ fontFamily: 'Montserrat, sans-serif', fontWeight: 700, fontSize: '0.9375rem', color: 'var(--color-navy)', marginBottom: 10 }}>
              Desactivar miembro
            </div>
            <div style={{ fontSize: '0.8125rem', color: 'var(--color-text-muted)', marginBottom: 20, lineHeight: 1.6 }}>
              El miembro no aparecera en nuevas asignaciones. Las asignaciones existentes se mantienen.
              Esta accion se puede revertir desde la seccion de personal inactivo.
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button className="btn btn-ghost" onClick={() => setConfirmDelete(null)}>Cancelar</button>
              <button className="btn btn-danger" onClick={() => handleEliminar(confirmDelete)}>
                Desactivar
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
