import { useState, useMemo } from 'react';
import {
  Chart as ChartJS, ArcElement, Tooltip, Legend,
  CategoryScale, LinearScale, BarElement, LineElement, PointElement, Title, Filler,
} from 'chart.js';
import { Doughnut, Bar, Line } from 'react-chartjs-2';
import IncidentDrawer from '../components/incidents/IncidentDrawer.jsx';
import { StatusBadge } from '../components/ui/Badge.jsx';
import { IconLocation, IconRefresh, IconAlert, IconCheck, IconClock, IconTrend } from '../components/ui/Icons.jsx';
import { SEVERITY_COLOR, CATEGORY_COLOR, CATEGORY_LABELS, STATUS_LABELS, timeAgo, incidentId } from '../utils/statusHelpers.js';
import { calcMetrics } from '../utils/metricsHelpers.js';

ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement, LineElement, PointElement, Title, Filler);

// ---- KPI Card ----
function KpiCard({ label, value, sub, badge, badgeClass, accentColor, icon }) {
  return (
    <div
      className={`kpi-card${accentColor ? ' critical' : ''}`}
      style={accentColor ? { borderLeftColor: accentColor } : {}}
    >
      <div className="kpi-card-top">
        <span className="kpi-label">{label}</span>
        {icon && <img src={icon} alt="" aria-hidden="true" className="kpi-card-icon" />}
      </div>
      <span className="kpi-value">{value}</span>
      {badge != null && <span className={`kpi-badge ${badgeClass}`}>{badge}</span>}
      {sub && <div className="kpi-sub">{sub}</div>}
    </div>
  );
}

// ---- Mini stat row ----
function MiniStat({ label, value, color }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--color-border)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0 }} />
        <span style={{ fontSize: '0.78rem', color: 'var(--color-text-main)' }}>{label}</span>
      </div>
      <span style={{ fontFamily: 'Montserrat,sans-serif', fontWeight: 700, fontSize: '0.9rem', color: color }}>{value}</span>
    </div>
  );
}

// ---- Barra de progreso ----
function ProgressBar({ label, value, max, color }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
        <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>{label}</span>
        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-main)' }}>{value} <span style={{ color: 'var(--color-text-muted)', fontWeight: 400 }}>({pct}%)</span></span>
      </div>
      <div style={{ height: 6, background: 'var(--color-border)', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 4, transition: 'width 600ms ease' }} />
      </div>
    </div>
  );
}

export default function Dashboard({
  incidents, loading, updateStatus, updateQuadrant, refetch,
  onRegistrarAccion, getHistorial, onAsignar, onRemoverAsignacion, getAsignaciones, staff, assignments, allIncidents,
}) {
  const [selectedId, setSelectedId] = useState(null);

  const selectedIncident = selectedId
    ? (incidents.find(i => i.id === selectedId) ?? null)
    : null;

  const m = calcMetrics(incidents);

  // --- Ultimos 7 dias para grafica de linea ---
  const lineData = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      return d;
    });
    const counts = days.map(day => {
      const str = day.toDateString();
      return incidents.filter(inc => new Date(inc.created_at).toDateString() === str).length;
    });
    const labels = days.map(d => d.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric' }));
    return { labels, counts };
  }, [incidents]);

  // --- Top cuadrantes (top 6) ---
  const topQ = useMemo(() => {
    return Object.entries(m.byQuadrant)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [m.byQuadrant]);

  // --- Incidentes recientes ---
  const recent = useMemo(() =>
    [...incidents].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 7),
  [incidents]);

  // ---- Chart configs ----
  const donutData = {
    labels: Object.keys(m.byCategory).map(k => CATEGORY_LABELS[k] || k),
    datasets: [{
      data: Object.values(m.byCategory),
      backgroundColor: Object.keys(m.byCategory).map(k => CATEGORY_COLOR[k]),
      borderWidth: 3,
      borderColor: '#FFFFFF',
      hoverBorderWidth: 4,
    }],
  };
  const donutOpts = {
    responsive: true,
    maintainAspectRatio: true,
    cutout: '68%',
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${ctx.parsed}` } },
    },
  };

  const lineChartData = {
    labels: lineData.labels,
    datasets: [{
      label: 'Reportes',
      data: lineData.counts,
      borderColor: '#5B0510',
      backgroundColor: 'rgba(91,5,16,0.08)',
      tension: 0.4,
      fill: true,
      pointBackgroundColor: '#5B0510',
      pointRadius: 4,
      pointHoverRadius: 6,
    }],
  };
  const lineOpts = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { display: false }, border: { display: false }, ticks: { font: { size: 10 } } },
      y: { grid: { color: 'rgba(0,0,0,0.05)' }, border: { display: false }, ticks: { precision: 0, font: { size: 10 } } },
    },
  };

  const barQData = {
    labels: topQ.map(([q]) => q),
    datasets: [{
      label: 'Reportes',
      data: topQ.map(([, n]) => n),
      backgroundColor: topQ.map((_, i) => `rgba(91,5,16,${0.9 - i * 0.1})`),
      borderRadius: 5,
      borderSkipped: false,
    }],
  };
  const barQOpts = {
    responsive: true,
    maintainAspectRatio: false,
    indexAxis: 'y',
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { color: 'rgba(0,0,0,0.05)' }, border: { display: false }, ticks: { precision: 0, font: { size: 10 } } },
      y: { grid: { display: false }, border: { display: false }, ticks: { font: { size: 10 } } },
    },
  };

  const hoyBadge      = m.reportesHoy > 0  ? `+${m.reportesHoy} hoy`           : 'Sin reportes hoy';
  const criticosBadge = m.criticosHoy > 0  ? `+${m.criticosHoy} hoy`           : 'Sin criticos hoy';
  const promedioBadge = m.promedioHrs != null ? `${m.promedioHrs} hrs promedio` : 'Sin datos';

  return (
    <div className="page-content">
      {/* ROW 1 — KPI Cards */}
      <div className="kpi-grid">
        <KpiCard
          label="Total reportes"
          value={m.total}
          badge={hoyBadge}
          badgeClass="green"
          sub="Registrados en el sistema"
          icon="/assets/images/reportes-icon.svg"
        />
        <KpiCard
          label="Pendientes"
          value={m.pendientes}
          badge={`${m.enProceso} en proceso`}
          badgeClass="blue"
          sub="Sin validar o sin cuadrilla asignada"
          icon="/assets/images/revision-icon.svg"
        />
        <KpiCard
          label="Criticos"
          value={m.criticos}
          badge={criticosBadge}
          badgeClass="red"
          sub="Prioridad inmediata de despacho"
          icon="/assets/images/alert-icon.svg"
        />
        <KpiCard
          label="Resueltos"
          value={m.resueltos}
          badge={promedioBadge}
          badgeClass="green"
          sub="Cerrados con verificacion ciudadana"
          icon="/assets/images/resueltos-icon.svg"
        />
      </div>

      {/* ROW 2 — Grafica linea + Donut categoria + Estados */}
      <div className="bento-grid">

        {/* Linea: reportes ultimos 7 dias */}
        <div className="bento-col-8">
          <div className="card" style={{ overflow: 'hidden' }}>
            <div className="card-header">
              <div>
                <div className="card-title">Reportes — Ultimos 7 dias</div>
                <div className="card-subtitle">Volumen diario de incidentes recibidos</div>
              </div>
              <button className="btn btn-ghost btn-icon" title="Actualizar" onClick={refetch}>
                <IconRefresh size={13} />
              </button>
            </div>
            <div className="card-body" style={{ padding: '8px 16px 16px' }}>
              <div style={{ height: 160 }}>
                <Line data={lineChartData} options={lineOpts} />
              </div>
            </div>
          </div>
        </div>

        {/* Donut: por categoria */}
        <div className="bento-col-4">
          <div className="card" style={{ overflow: 'hidden', height: '100%' }}>
            <div className="card-header">
              <div>
                <div className="card-title">Por categoria</div>
                <div className="card-subtitle">Distribucion tematica</div>
              </div>
            </div>
            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <div style={{ position: 'relative', width: 120, height: 120 }}>
                {m.total > 0
                  ? <Doughnut data={donutData} options={donutOpts} />
                  : <div style={{ width: 120, height: 120, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-muted)', fontSize: '0.75rem' }}>Sin datos</div>
                }
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', flexDirection: 'column' }}>
                  <div style={{ fontFamily: 'Montserrat,sans-serif', fontWeight: 700, fontSize: '1.4rem', color: 'var(--color-navy)', lineHeight: 1 }}>{m.total}</div>
                  <div style={{ fontSize: '0.55rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--color-text-muted)' }}>Total</div>
                </div>
              </div>
              <div style={{ width: '100%' }}>
                {Object.entries(m.byCategory).map(([cat, count]) => (
                  <div key={cat} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '3px 0', borderBottom: '1px solid var(--color-border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <div style={{ width: 7, height: 7, borderRadius: '50%', background: CATEGORY_COLOR[cat], flexShrink: 0 }} />
                      <span style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)' }}>{CATEGORY_LABELS[cat]}</span>
                    </div>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-text-main)' }}>{count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ROW 3 — Barras cuadrante + Estados + Recientes */}
      <div className="bento-grid">

        {/* Barras horizontales por cuadrante */}
        <div className="bento-col-4">
          <div className="card" style={{ overflow: 'hidden' }}>
            <div className="card-header">
              <div>
                <div className="card-title">Top cuadrantes</div>
                <div className="card-subtitle">Zonas con mayor concentracion</div>
              </div>
            </div>
            <div className="card-body" style={{ padding: '8px 16px 16px' }}>
              {topQ.length > 0 ? (
                <div style={{ height: 180 }}>
                  <Bar data={barQData} options={barQOpts} />
                </div>
              ) : (
                <div className="empty-state">
                  <div className="empty-state-title">Sin datos</div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Estado y severidad en barras de progreso */}
        <div className="bento-col-4">
          <div className="card" style={{ overflow: 'hidden' }}>
            <div className="card-header">
              <div>
                <div className="card-title">Progreso operativo</div>
                <div className="card-subtitle">Estado y severidad de incidentes</div>
              </div>
            </div>
            <div className="card-body">
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--color-text-muted)', fontWeight: 700, marginBottom: 8 }}>Por estado</div>
                <ProgressBar label="Pendientes"  value={m.pendientes} max={m.total} color="#D97706" />
                <ProgressBar label="En proceso"  value={m.enProceso}  max={m.total} color="#1D4ED8" />
                <ProgressBar label="Resueltos"   value={m.resueltos}  max={m.total} color="#15803D" />
              </div>
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--color-text-muted)', fontWeight: 700, marginBottom: 8 }}>Por severidad</div>
                <ProgressBar label="Critico" value={m.bySeverity.critico} max={m.total} color="#B91C1C" />
                <ProgressBar label="Alta"    value={m.bySeverity.alta}    max={m.total} color="#D97706" />
                <ProgressBar label="Media"   value={m.bySeverity.media}   max={m.total} color="#1D4ED8" />
                <ProgressBar label="Baja"    value={m.bySeverity.baja}    max={m.total} color="#15803D" />
              </div>
              <div style={{ padding: '10px 0 0', borderTop: '1px solid var(--color-border)', display: 'flex', gap: 16 }}>
                <div>
                  <div style={{ fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--color-text-muted)' }}>Tasa resolucion</div>
                  <div style={{ fontFamily: 'Montserrat,sans-serif', fontWeight: 700, fontSize: '1.4rem', color: 'var(--color-success)' }}>{m.tasaValidacion}%</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--color-text-muted)' }}>Tiempo prom. SLA</div>
                  <div style={{ fontFamily: 'Montserrat,sans-serif', fontWeight: 700, fontSize: '1.4rem', color: 'var(--color-navy)' }}>{m.promedioHrs != null ? `${m.promedioHrs}h` : '—'}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Lista incidentes recientes */}
        <div className="bento-col-4">
          <div className="card" style={{ overflow: 'hidden' }}>
            <div className="card-header" style={{ padding: '14px 16px' }}>
              <div>
                <div className="card-title" style={{ fontSize: '0.9375rem' }}>Incidentes recientes</div>
                <div className="card-subtitle">
                  {loading ? 'Cargando...' : `${incidents.length} reportes en total`}
                </div>
              </div>
              <button className="btn btn-ghost btn-icon" title="Actualizar" onClick={refetch}>
                <IconRefresh size={13} />
              </button>
            </div>
            <div className="recent-list">
              {!loading && recent.length === 0 && (
                <div className="empty-state">
                  <div className="empty-state-title">Sin incidentes</div>
                  <div className="empty-state-sub">Los reportes ciudadanos apareceran aqui en tiempo real</div>
                </div>
              )}
              {recent.map(inc => (
                <div
                  key={inc.id}
                  className={`recent-item${selectedId === inc.id ? ' selected' : ''}`}
                  onClick={() => setSelectedId(inc.id)}
                >
                  <div
                    className="recent-item-color"
                    style={{ background: SEVERITY_COLOR[inc.severity] || 'var(--color-primary)' }}
                  />
                  <div className="recent-item-info">
                    <div className="recent-item-id">{incidentId(inc.id)}</div>
                    <div className="recent-item-title">{inc.title}</div>
                    <div className="recent-item-loc">
                      <IconLocation size={9} />
                      {inc.quadrant || 'Sin cuadrante'} &middot; {inc.address?.split(',')[0] || 'Sin direccion'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                    <StatusBadge status={inc.status} />
                    <span className="recent-item-time">{timeAgo(inc.created_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Drawer — position fixed para sobreponer cualquier elemento */}
      {selectedIncident && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1200 }}>
          <IncidentDrawer
            incident={selectedIncident}
            onClose={() => setSelectedId(null)}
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
    </div>
  );
}
