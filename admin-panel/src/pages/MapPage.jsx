import { useState, useMemo } from 'react';
import MapConsole from '../components/map/MapConsole.jsx';
import IncidentDrawer from '../components/incidents/IncidentDrawer.jsx';
import CameraPanel from '../components/map/CameraPanel.jsx';
import { IconRefresh, IconCamera, IconChart, IconLocation, IconAlert } from '../components/ui/Icons.jsx';
import { CATEGORY_LABELS, STATUS_LABELS } from '../utils/statusHelpers.js';

const LAYERS = ['Cuadrantes', 'Calor', 'Marcadores'];

function StatBadge({ label, value, color }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      background: 'var(--color-bg-card)', borderRadius: 'var(--radius-md)',
      padding: '10px 14px', minWidth: 70, flex: 1,
    }}>
      <div style={{ fontFamily: 'Montserrat, sans-serif', fontWeight: 700, fontSize: '1.4rem', color: color || 'var(--color-navy)', lineHeight: 1.1 }}>{value}</div>
      <div style={{ fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--color-text-muted)', marginTop: 3, fontWeight: 600, textAlign: 'center' }}>{label}</div>
    </div>
  );
}

export default function MapPage({
  incidents, loading, updateStatus, updateQuadrant,
  onRegistrarAccion, getHistorial, onAsignar, onRemoverAsignacion, getAsignaciones, staff, assignments, allIncidents,
}) {
  const [selected,       setSelected]       = useState(null);
  const [layer,          setLayer]          = useState('Cuadrantes');
  const [sidePanel,      setSidePanel]      = useState('stats'); // 'stats' | 'cameras' | null
  const [filterCat,      setFilterCat]      = useState('');
  const [filterStatus,   setFilterStatus]   = useState('');

  const inc = incidents || [];

  // Stats computed
  const stats = useMemo(() => {
    const total      = inc.length;
    const pendiente  = inc.filter(i => i.status === 'pendiente').length;
    const enProceso  = inc.filter(i => i.status === 'en_proceso').length;
    const resuelto   = inc.filter(i => i.status === 'resuelto').length;
    const critico    = inc.filter(i => i.severity === 'critico').length;
    const hoy        = inc.filter(i => {
      const d = new Date(i.created_at);
      const n = new Date();
      return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
    }).length;
    // Top quadrant
    const qMap = {};
    inc.forEach(i => { if (i.quadrant) qMap[i.quadrant] = (qMap[i.quadrant] || 0) + 1; });
    const topQ = Object.entries(qMap).sort((a, b) => b[1] - a[1])[0];
    return { total, pendiente, enProceso, resuelto, critico, hoy, topQ };
  }, [inc]);

  // Filtered incidents for map
  const incidentesMapa = useMemo(() => {
    let r = inc;
    if (filterCat)    r = r.filter(i => i.category === filterCat);
    if (filterStatus) r = r.filter(i => i.status   === filterStatus);
    return r;
  }, [inc, filterCat, filterStatus]);

  // Recent incidents list (last 6)
  const recientes = useMemo(() =>
    [...inc].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 6),
  [inc]);

  const SEVERITY_DOT = { critico: '#B91C1C', alta: '#D97706', media: '#1D4ED8', baja: '#15803D' };

  return (
    <>
      {/* Header */}
      <div className="page-sub-header">
        <div className="page-heading">
          <h1>Mapa en vivo — Centro de Operaciones</h1>
          <div className="page-heading-sub">Guadalajara de Buga · Q-01 a Q-14 · {inc.length} incidentes activos</div>
        </div>
        <div className="page-actions" style={{ gap: 6 }}>
          {/* Filtros rápidos */}
          <select className="select-filter" value={filterCat} onChange={e => setFilterCat(e.target.value)} style={{ fontSize: '0.78rem' }}>
            <option value="">Todas las categorias</option>
            <option value="hueco_via">Huecos en via</option>
            <option value="servicios_publicos">Servicios publicos</option>
            <option value="aseo_parques">Aseo y parques</option>
            <option value="comunitario">Comunitario</option>
          </select>
          <select className="select-filter" value={filterStatus} onChange={e => setFilterStatus(e.target.value)} style={{ fontSize: '0.78rem' }}>
            <option value="">Todos los estados</option>
            <option value="pendiente">Pendiente</option>
            <option value="en_proceso">En proceso</option>
            <option value="resuelto">Resuelto</option>
          </select>

          {/* Capas del mapa */}
          <div className="filter-tabs">
            {LAYERS.map(l => (
              <button key={l} className={`filter-tab${layer === l ? ' active' : ''}`} onClick={() => setLayer(l)}>{l}</button>
            ))}
          </div>

          {/* Paneles laterales */}
          <button
            className={`btn ${sidePanel === 'stats' ? 'btn-primary' : 'btn-outline'}`}
            style={{ gap: 5, fontSize: '0.78rem', padding: '5px 10px' }}
            onClick={() => setSidePanel(p => p === 'stats' ? null : 'stats')}
          >
            <IconChart size={13} />
            Estadisticas
          </button>
          <button
            className={`btn ${sidePanel === 'cameras' ? 'btn-primary' : 'btn-outline'}`}
            style={{ gap: 5, fontSize: '0.78rem', padding: '5px 10px' }}
            onClick={() => setSidePanel(p => p === 'cameras' ? null : 'cameras')}
          >
            <IconCamera size={13} />
            Camaras IP
          </button>
        </div>
      </div>

      {/* Body: mapa + panel lateral */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden', position: 'relative' }}>

        {/* Mapa principal */}
        <div style={{ flex: 1, position: 'relative', minWidth: 0 }}>
          {loading ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 500 }}>
              <span className="loading-spinner" />
            </div>
          ) : (
            <MapConsole
              incidents={incidentesMapa}
              onSelectIncident={setSelected}
              layer={layer}
              style={{ height: 'calc(100vh - 130px)', borderRadius: 0 }}
            />
          )}
        </div>

        {/* Panel lateral */}
        {sidePanel === 'stats' && (
          <div style={{
            width: 300, background: 'var(--color-bg)', borderLeft: '1px solid var(--color-border)',
            display: 'flex', flexDirection: 'column', overflow: 'hidden',
            flexShrink: 0,
          }}>
            {/* KPIs */}
            <div style={{ padding: '14px 14px 8px', borderBottom: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--color-text-muted)', fontWeight: 700, marginBottom: 10 }}>Resumen operativo</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <StatBadge label="Total" value={stats.total} />
                <StatBadge label="Hoy" value={stats.hoy} color="var(--color-primary)" />
                <StatBadge label="Criticos" value={stats.critico} color="#B91C1C" />
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                <StatBadge label="Pendientes" value={stats.pendiente} color="#D97706" />
                <StatBadge label="En proceso" value={stats.enProceso} color="#1D4ED8" />
                <StatBadge label="Resueltos" value={stats.resuelto} color="#15803D" />
              </div>
              {stats.topQ && (
                <div style={{ marginTop: 10, fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>
                  Cuadrante mas activo: <strong style={{ color: 'var(--color-primary)' }}>{stats.topQ[0]}</strong> ({stats.topQ[1]} reportes)
                </div>
              )}
            </div>

            {/* Lista de incidentes recientes */}
            <div style={{ padding: '10px 14px 6px', borderBottom: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--color-text-muted)', fontWeight: 700, marginBottom: 8 }}>Incidentes recientes</div>
            </div>
            <div style={{ flex: 1, overflowY: 'auto' }}>
              {recientes.map(inc => (
                <button
                  key={inc.id}
                  onClick={() => setSelected(inc)}
                  style={{
                    width: '100%', textAlign: 'left', border: 'none', background: 'transparent',
                    padding: '9px 14px', cursor: 'pointer', borderBottom: '1px solid var(--color-border)',
                    transition: 'background 120ms',
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--color-bg-card)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ width: 7, height: 7, borderRadius: '50%', background: SEVERITY_DOT[inc.severity] || '#888', marginTop: 5, flexShrink: 0 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{inc.title}</div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)', marginTop: 2 }}>
                        {CATEGORY_LABELS[inc.category] || inc.category} · {inc.quadrant || '—'}
                      </div>
                      <div style={{ display: 'inline-block', marginTop: 3, padding: '1px 6px', borderRadius: 4, fontSize: '0.6rem', fontWeight: 600,
                        background: inc.status === 'resuelto' ? 'rgba(21,128,61,0.12)' : inc.status === 'en_proceso' ? 'rgba(29,78,216,0.12)' : 'rgba(217,119,6,0.12)',
                        color: inc.status === 'resuelto' ? '#15803D' : inc.status === 'en_proceso' ? '#1D4ED8' : '#D97706',
                      }}>
                        {STATUS_LABELS[inc.status] || inc.status}
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {/* Leyenda capas */}
            <div style={{ padding: '10px 14px', borderTop: '1px solid var(--color-border)', background: 'var(--color-bg-card)' }}>
              <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--color-text-muted)', fontWeight: 700, marginBottom: 7 }}>Leyenda de marcadores</div>
              {[
                { label: 'Critico', color: '#B91C1C' },
                { label: 'Alta', color: '#D97706' },
                { label: 'Media', color: '#1D4ED8' },
                { label: 'Baja', color: '#15803D' },
              ].map(({ label, color }) => (
                <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 4 }}>
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: color }} />
                  <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>Severidad {label}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {sidePanel === 'cameras' && (
          <div style={{
            width: 340, background: 'var(--color-bg)', borderLeft: '1px solid var(--color-border)',
            display: 'flex', flexDirection: 'column', overflow: 'hidden', flexShrink: 0,
          }}>
            <CameraPanel />
          </div>
        )}
      </div>

      {/* Drawer del incidente — z-index alto para sobreponer el mapa */}
      {selected && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1200 }}>
          <IncidentDrawer
            incident={selected}
            onClose={() => setSelected(null)}
            onUpdateStatus={updateStatus}
            onUpdateQuadrant={updateQuadrant}
            onRegistrarAccion={onRegistrarAccion}
            getHistorial={getHistorial}
            onAsignar={onAsignar}
            onRemoverAsignacion={onRemoverAsignacion}
            getAsignaciones={getAsignaciones}
            staff={staff}
            assignments={assignments}
            allIncidents={allIncidents || incidents}
          />
        </div>
      )}
    </>
  );
}
