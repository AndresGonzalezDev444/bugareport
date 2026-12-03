import { useMemo, useState, useRef, useCallback } from 'react';
import {
  Chart as ChartJS, ArcElement, Tooltip, Legend,
  CategoryScale, LinearScale, BarElement, LineElement,
  PointElement, RadialLinearScale, Title, Filler,
} from 'chart.js';
import { Doughnut, Bar, Line, Radar } from 'react-chartjs-2';
import { CATEGORY_LABELS, CATEGORY_COLOR, SEVERITY_COLOR } from '../utils/statusHelpers.js';
import { calcMetrics } from '../utils/metricsHelpers.js';
import { IconDownload, IconClose, IconCheck, IconRefresh } from '../components/ui/Icons.jsx';

ChartJS.register(
  ArcElement, Tooltip, Legend,
  CategoryScale, LinearScale, BarElement,
  LineElement, PointElement, RadialLinearScale,
  Title, Filler,
);

// ---- Tabs ----
const TABS = [
  'Resumen General',
  'Por categoria',
  'Por severidad',
  'Tiempos SLA',
  'Distribucion Cuadrantes',
  'Tendencia',
  'Comparativo',
];

// IDs de graficas exportables — cada uno es un key de CHART_REFS
const GRAFICAS = [
  { id: 'donut',      label: 'Reportes por Categoria (Donut)' },
  { id: 'barSev',     label: 'Distribucion por Severidad (Barras)' },
  { id: 'barQuad',    label: 'Distribucion por Cuadrante (Barras)' },
  { id: 'line',       label: 'Tendencia ultimos 14 dias (Linea)' },
  { id: 'radar',      label: 'Radar de Severidad' },
  { id: 'stackedBar', label: 'Categorias por Estado (Apilado)' },
  { id: 'barWeek',    label: 'Reportes por dia de semana' },
];

// ---- Helpers visuales ----
function MetricCard({ label, value, sub, accentColor, badge }) {
  return (
    <div className="card" style={{ padding: 20 }}>
      <div style={{ fontSize: '0.6875rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--color-text-muted)', marginBottom: 8 }}>
        {label}
      </div>
      <div style={{ fontFamily: 'Montserrat, sans-serif', fontWeight: 700, fontSize: '1.75rem', color: accentColor || 'var(--color-navy)', lineHeight: 1.2, marginBottom: 6 }}>
        {value}
      </div>
      {badge && (
        <span style={{ display: 'inline-block', background: 'var(--color-success-lighter)', color: 'var(--color-success)', padding: '2px 8px', borderRadius: 'var(--radius-sm)', fontSize: '0.6875rem', fontWeight: 600, marginBottom: 6 }}>
          {badge}
        </span>
      )}
      {sub && <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>{sub}</div>}
    </div>
  );
}

function CardShell({ title, subtitle, children, style }) {
  return (
    <div className="card col-4" style={{ overflow: 'hidden', ...style }}>
      <div className="card-header">
        <div>
          <div className="card-title">{title}</div>
          <div className="card-subtitle">{subtitle}</div>
        </div>
      </div>
      <div className="card-body">{children}</div>
    </div>
  );
}

// ---- Opciones comunes ----
const BASE_BAR_OPTS = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false } },
  scales: {
    x: { grid: { display: false }, border: { display: false } },
    y: { grid: { color: 'rgba(0,0,0,0.05)' }, border: { display: false }, ticks: { precision: 0 } },
  },
};

export default function MetricsPage({ incidents, refetch }) {
  const [activeTab,    setActiveTab]    = useState('Resumen General');
  const [periodoDesde, setPeriodoDesde] = useState('');
  const [periodoHasta, setPeriodoHasta] = useState('');
  const [filtroSector, setFiltroSector] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');
  const [showExport,   setShowExport]   = useState(false);
  const [selGraficas,  setSelGraficas]  = useState(() =>
    Object.fromEntries(GRAFICAS.map(g => [g.id, true]))
  );
  const [exportando, setExportando] = useState(false);

  // Refs para los charts de react-chartjs-2
  const chartRefs = useRef({});
  const setChartRef = useCallback((id) => (el) => { if (el) chartRefs.current[id] = el; }, []);

  // ---- Filtrar ----
  const incidentesFiltrados = useMemo(() => {
    let r = incidents || [];
    if (periodoDesde) r = r.filter(i => new Date(i.created_at) >= new Date(periodoDesde + 'T00:00:00'));
    if (periodoHasta) r = r.filter(i => new Date(i.created_at) <= new Date(periodoHasta + 'T23:59:59'));
    if (filtroSector) r = r.filter(i => i.quadrant === filtroSector);
    if (filtroEstado) r = r.filter(i => i.status   === filtroEstado);
    return r;
  }, [incidents, periodoDesde, periodoHasta, filtroSector, filtroEstado]);

  const m = useMemo(() => calcMetrics(incidentesFiltrados), [incidentesFiltrados]);

  const hayFiltros = periodoDesde || periodoHasta || filtroSector || filtroEstado;
  function limpiarFiltros() { setPeriodoDesde(''); setPeriodoHasta(''); setFiltroSector(''); setFiltroEstado(''); }

  // ---- Tendencia 14 dias ----
  const tendencia = useMemo(() => {
    const days = Array.from({ length: 14 }, (_, i) => {
      const d = new Date(); d.setDate(d.getDate() - (13 - i)); return d;
    });
    return {
      labels:    days.map(d => d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })),
      pendiente: days.map(d => incidentesFiltrados.filter(i => new Date(i.created_at).toDateString() === d.toDateString() && i.status === 'pendiente').length),
      enProceso: days.map(d => incidentesFiltrados.filter(i => new Date(i.created_at).toDateString() === d.toDateString() && i.status === 'en_proceso').length),
      resuelto:  days.map(d => incidentesFiltrados.filter(i => new Date(i.created_at).toDateString() === d.toDateString() && i.status === 'resuelto').length),
    };
  }, [incidentesFiltrados]);

  // ---- Tabla cruzada categoria x estado ----
  const catXest = useMemo(() => {
    const cats = ['hueco_via', 'servicios_publicos', 'aseo_parques', 'comunitario'];
    const ests  = ['pendiente', 'en_proceso', 'resuelto'];
    return cats.map(cat => ({
      cat,
      row:   ests.map(est => incidentesFiltrados.filter(i => i.category === cat && i.status === est).length),
      total: incidentesFiltrados.filter(i => i.category === cat).length,
    }));
  }, [incidentesFiltrados]);

  // ---- SLA por categoria ----
  const slaData = useMemo(() => {
    const cats = ['hueco_via', 'servicios_publicos', 'aseo_parques', 'comunitario'];
    return cats.map(cat => {
      const total    = incidentesFiltrados.filter(i => i.category === cat).length;
      const resuelto = incidentesFiltrados.filter(i => i.category === cat && i.status === 'resuelto').length;
      return { cat, pct: total > 0 ? Math.round((resuelto / total) * 100) : 0, resuelto, total };
    });
  }, [incidentesFiltrados]);

  // ---- Reportes por dia de semana ----
  const porDiaSemana = useMemo(() => {
    const dias = ['Dom', 'Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sab'];
    const counts = [0, 0, 0, 0, 0, 0, 0];
    incidentesFiltrados.forEach(i => {
      const d = new Date(i.created_at).getDay();
      counts[d] = (counts[d] || 0) + 1;
    });
    return { labels: dias, data: counts };
  }, [incidentesFiltrados]);

  // ---- Charts config ----
  const donutData = {
    labels: Object.keys(m.byCategory).map(k => CATEGORY_LABELS[k] || k),
    datasets: [{
      data: Object.values(m.byCategory),
      backgroundColor: Object.keys(m.byCategory).map(k => CATEGORY_COLOR[k]),
      borderWidth: 3, borderColor: '#FFFFFF', hoverBorderWidth: 4,
    }],
  };
  const donutOpts = {
    responsive: true, maintainAspectRatio: true, cutout: '68%',
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${ctx.parsed} (${m.total > 0 ? Math.round(ctx.parsed / m.total * 100) : 0}%)` } },
    },
  };

  const barSevData = {
    labels: ['Critico', 'Alta', 'Media', 'Baja'],
    datasets: [{
      label: 'Incidentes',
      data: [m.bySeverity.critico, m.bySeverity.alta, m.bySeverity.media, m.bySeverity.baja],
      backgroundColor: [SEVERITY_COLOR.critico, SEVERITY_COLOR.alta, SEVERITY_COLOR.media, SEVERITY_COLOR.baja],
      borderRadius: 6, borderSkipped: false,
    }],
  };

  const quadrantEntries = Object.entries(m.byQuadrant).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const barQuadData = {
    labels: quadrantEntries.map(([q]) => q),
    datasets: [{
      label: 'Reportes',
      data: quadrantEntries.map(([, n]) => n),
      backgroundColor: 'rgba(91,5,16,0.75)',
      borderRadius: 5, borderSkipped: false,
    }],
  };

  const lineData = {
    labels: tendencia.labels,
    datasets: [
      { label: 'Pendiente', data: tendencia.pendiente, borderColor: '#D97706', backgroundColor: 'rgba(217,119,6,0.08)', tension: 0.4, fill: true, pointRadius: 3 },
      { label: 'En proceso', data: tendencia.enProceso, borderColor: '#1D4ED8', backgroundColor: 'rgba(29,78,216,0.08)', tension: 0.4, fill: true, pointRadius: 3 },
      { label: 'Resuelto',   data: tendencia.resuelto,  borderColor: '#15803D', backgroundColor: 'rgba(21,128,61,0.08)', tension: 0.4, fill: true, pointRadius: 3 },
    ],
  };
  const lineOpts = {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { position: 'bottom', labels: { font: { size: 10 }, boxWidth: 12, padding: 12 } } },
    scales: {
      x: { grid: { display: false }, border: { display: false }, ticks: { font: { size: 9 } } },
      y: { grid: { color: 'rgba(0,0,0,0.05)' }, border: { display: false }, ticks: { precision: 0, font: { size: 9 } } },
    },
  };

  // ---- Radar severidad ----
  const radarData = {
    labels: ['Critico', 'Alta', 'Media', 'Baja'],
    datasets: [{
      label: 'Incidentes',
      data: [m.bySeverity.critico, m.bySeverity.alta, m.bySeverity.media, m.bySeverity.baja],
      backgroundColor: 'rgba(91,5,16,0.15)',
      borderColor: '#5B0510',
      pointBackgroundColor: '#5B0510',
      borderWidth: 2, pointRadius: 4,
    }],
  };
  const radarOpts = {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      r: {
        ticks: { stepSize: 1, font: { size: 9 }, color: '#888' },
        grid:  { color: 'rgba(0,0,0,0.08)' },
        pointLabels: { font: { size: 11, weight: '600' }, color: '#374151' },
      },
    },
  };

  // ---- Stacked bar: categorias por estado ----
  const stackedBarData = {
    labels: Object.keys(m.byCategory).map(k => CATEGORY_LABELS[k] || k),
    datasets: [
      { label: 'Pendiente', data: catXest.map(r => r.row[0]), backgroundColor: '#D97706', borderRadius: 4 },
      { label: 'En proceso', data: catXest.map(r => r.row[1]), backgroundColor: '#1D4ED8', borderRadius: 4 },
      { label: 'Resuelto',   data: catXest.map(r => r.row[2]), backgroundColor: '#15803D', borderRadius: 4 },
    ],
  };
  const stackedBarOpts = {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { position: 'bottom', labels: { font: { size: 10 }, boxWidth: 12, padding: 10 } } },
    scales: {
      x: { stacked: true, grid: { display: false }, border: { display: false } },
      y: { stacked: true, grid: { color: 'rgba(0,0,0,0.05)' }, border: { display: false }, ticks: { precision: 0 } },
    },
  };

  // ---- Bar: reportes por dia de semana ----
  const barWeekData = {
    labels: porDiaSemana.labels,
    datasets: [{
      label: 'Reportes',
      data: porDiaSemana.data,
      backgroundColor: porDiaSemana.data.map((_, i) =>
        i === 0 || i === 6 ? 'rgba(91,5,16,0.4)' : 'rgba(91,5,16,0.75)'
      ),
      borderRadius: 6, borderSkipped: false,
    }],
  };
  const barWeekOpts = {
    ...BASE_BAR_OPTS,
    plugins: {
      ...BASE_BAR_OPTS.plugins,
      tooltip: { callbacks: { label: ctx => ` ${ctx.parsed.y} reporte(s)` } },
    },
  };

  const cuadrantesDisponibles = Object.keys(m.byQuadrant).sort();

  // ---- EXPORTACION via chart refs (toBase64Image) + jsPDF ----
  async function exportarJPG() {
    setExportando(true);
    try {
      const { default: html2canvas } = await import('html2canvas');
      const selIds = GRAFICAS.filter(g => selGraficas[g.id]).map(g => g.id);
      if (!selIds.length) return;

      // Construir contenedor off-screen con imagenes de los charts
      const contenedor = document.createElement('div');
      contenedor.style.cssText = 'background:#fff;padding:28px;display:flex;flex-direction:column;gap:18px;width:960px;position:fixed;left:-9999px;top:0;';

      const titulo = document.createElement('div');
      titulo.style.cssText = 'font-family:Montserrat,sans-serif;font-weight:700;font-size:20px;color:#131a36;padding-bottom:12px;border-bottom:3px solid #5B0510;margin-bottom:4px;';
      titulo.textContent = `Metricas BugaReport — ${new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' })}`;
      contenedor.appendChild(titulo);

      for (const id of selIds) {
        const chartInst = chartRefs.current[id];
        if (!chartInst) continue;
        // toBase64Image() es el metodo de react-chartjs-2 / Chart.js
        const dataUrl = typeof chartInst.toBase64Image === 'function'
          ? chartInst.toBase64Image('image/png', 1)
          : null;
        if (!dataUrl) continue;

        const wrapper = document.createElement('div');
        wrapper.style.cssText = 'border:1px solid #eee;border-radius:8px;overflow:hidden;background:#fff;padding:12px;';

        const lbl = document.createElement('div');
        lbl.style.cssText = 'font-family:Inter,sans-serif;font-size:11px;font-weight:600;color:#374151;margin-bottom:8px;text-transform:uppercase;letter-spacing:0.04em;';
        lbl.textContent = GRAFICAS.find(g => g.id === id)?.label || id;
        wrapper.appendChild(lbl);

        const img = document.createElement('img');
        img.src = dataUrl;
        img.style.cssText = 'width:100%;height:auto;display:block;';
        wrapper.appendChild(img);
        contenedor.appendChild(wrapper);
      }

      document.body.appendChild(contenedor);
      const canvas = await html2canvas(contenedor, { scale: 2, useCORS: true, backgroundColor: '#fff' });
      document.body.removeChild(contenedor);

      const link = document.createElement('a');
      link.download = `metricas-bugareport-${Date.now()}.jpg`;
      link.href = canvas.toDataURL('image/jpeg', 0.92);
      link.click();
    } finally { setExportando(false); setShowExport(false); }
  }

  async function exportarPDF() {
    setExportando(true);
    try {
      const { jsPDF } = await import('jspdf');
      const selIds = GRAFICAS.filter(g => selGraficas[g.id]).map(g => g.id);
      if (!selIds.length) return;

      const pdf    = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
      const pageW  = pdf.internal.pageSize.getWidth();
      const pageH  = pdf.internal.pageSize.getHeight();
      const margin = 14;
      let curY = margin;

      // Header
      pdf.setFillColor(91, 5, 16); pdf.rect(0, 0, pageW, 22, 'F');
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(14); pdf.setTextColor(255, 255, 255);
      pdf.text('BugaReport — Metricas Operativas', margin, 10);
      pdf.setFontSize(8); pdf.setFont('helvetica', 'normal');
      pdf.text(`Generado: ${new Date().toLocaleString('es-CO')}  |  Alcaldia Municipal de Guadalajara de Buga`, margin, 17);
      curY = 30;

      for (const id of selIds) {
        const chartInst = chartRefs.current[id];
        if (!chartInst) continue;

        const dataUrl = typeof chartInst.toBase64Image === 'function'
          ? chartInst.toBase64Image('image/png', 1)
          : null;
        if (!dataUrl) continue;

        // Crear imagen temporal para obtener dimensiones reales
        const tmpImg = new window.Image();
        await new Promise(res => { tmpImg.onload = res; tmpImg.src = dataUrl; });

        const ratio = tmpImg.naturalWidth / tmpImg.naturalHeight;
        const imgW  = pageW - margin * 2;
        const imgH  = Math.min(imgW / ratio, 80); // max 80mm de alto por chart

        // Etiqueta encima del chart
        const labelText = GRAFICAS.find(g => g.id === id)?.label || id;
        pdf.setFontSize(8); pdf.setTextColor(100, 100, 100); pdf.setFont('helvetica', 'bold');
        const labelH = 6;
        if (curY + labelH + imgH + 4 > pageH - margin) { pdf.addPage(); curY = margin; }
        pdf.text(labelText.toUpperCase(), margin, curY + 4);
        curY += labelH;

        pdf.addImage(dataUrl, 'PNG', margin, curY, imgW, imgH);
        curY += imgH + 10;
      }

      // Numeracion de paginas
      const totalPages = pdf.internal.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        pdf.setPage(p);
        pdf.setFontSize(7); pdf.setTextColor(160, 160, 160); pdf.setFont('helvetica', 'normal');
        pdf.text(`Pagina ${p} de ${totalPages}  —  BugaReport Civic Console v1.0`, margin, pageH - 6);
      }

      pdf.save(`metricas-bugareport-${Date.now()}.pdf`);
    } finally { setExportando(false); setShowExport(false); }
  }

  function toggleGrafica(id) { setSelGraficas(prev => ({ ...prev, [id]: !prev[id] })); }

  // ---- Render helpers ----
  const isTab = (...tabs) => tabs.includes(activeTab);

  return (
    <>
      {/* Header */}
      <div className="page-sub-header">
        <div className="page-heading">
          <h1>Metricas y Analisis Operativo</h1>
          <div className="page-heading-sub">Indicadores en tiempo real — incidentes ciudadanos Guadalajara de Buga</div>
        </div>
        <div className="page-actions" style={{ flexWrap: 'wrap', gap: 8 }}>
          <input type="date" value={periodoDesde} onChange={e => setPeriodoDesde(e.target.value)} className="select-filter" title="Desde" style={{ fontSize: '0.8rem' }} />
          <input type="date" value={periodoHasta} onChange={e => setPeriodoHasta(e.target.value)} className="select-filter" title="Hasta" style={{ fontSize: '0.8rem' }} />
          <select className="select-filter" value={filtroSector} onChange={e => setFiltroSector(e.target.value)}>
            <option value="">Sector: Todos</option>
            {cuadrantesDisponibles.map(q => <option key={q} value={q}>{q}</option>)}
          </select>
          <select className="select-filter" value={filtroEstado} onChange={e => setFiltroEstado(e.target.value)}>
            <option value="">Estado: Todos</option>
            <option value="pendiente">Pendiente</option>
            <option value="en_proceso">En proceso</option>
            <option value="resuelto">Resuelto</option>
          </select>
          {hayFiltros && <button className="btn btn-ghost" onClick={limpiarFiltros} style={{ fontSize: '0.75rem', padding: '5px 10px' }}>Limpiar filtros</button>}
          <button className="btn btn-outline" style={{ background: 'var(--color-purple-light)', borderColor: 'var(--color-purple)' }} onClick={refetch}>
            <span className="live-dot" style={{ width: 7, height: 7 }} />
            Actualizar
          </button>
          <button className="btn btn-primary" style={{ gap: 6 }} onClick={() => setShowExport(true)}>
            <IconDownload size={13} />
            Exportar graficas
          </button>
        </div>
      </div>

      <div className="page-content">
        {hayFiltros && (
          <div style={{ marginBottom: 12, padding: '7px 14px', background: 'var(--color-purple-light)', borderRadius: 'var(--radius-md)', fontSize: '0.75rem', color: 'var(--color-purple)', fontWeight: 600 }}>
            Mostrando {incidentesFiltrados.length} de {incidents?.length || 0} reportes — filtros activos
          </div>
        )}

        {/* Tabs */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', marginBottom: 2 }}>
          {TABS.map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                padding: '6px 14px', borderRadius: '8px 8px 0 0', border: 'none',
                background: activeTab === tab ? 'rgba(255,218,216,0.2)' : 'transparent',
                borderBottom: activeTab === tab ? '2px solid var(--color-primary)' : '2px solid transparent',
                color: activeTab === tab ? 'var(--color-primary)' : 'var(--color-text-main)',
                fontWeight: activeTab === tab ? 600 : 500, fontSize: '0.75rem',
                cursor: 'pointer', transition: 'all 150ms', fontFamily: 'Inter,sans-serif',
              }}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* KPI fila 1 — aparece en Resumen y SLA */}
        {isTab('Resumen General', 'Tiempos SLA') && (
          <div id="g-kpis" className="kpi-grid">
            <MetricCard label="Tiempo medio resolucion" value={m.promedioHrs != null ? `${m.promedioHrs} hrs` : '—'} badge={m.promedioHrs != null ? 'Calculado' : undefined} sub={m.resueltos > 0 ? `Basado en ${m.resueltos} resueltos` : 'Sin incidentes resueltos'} accentColor="var(--color-success)" />
            <MetricCard label="Cuadrante mayor frecuencia" value={m.topQuadrant} sub={m.topQuadrantCount > 0 ? `${m.topQuadrantPct}% del total — ${m.topQuadrantCount} reportes` : 'Sin datos'} accentColor="var(--color-primary-muted)" />
            <MetricCard label="Tasa de validacion" value={`${m.tasaValidacion}%`} badge={m.tasaValidacion >= 80 ? 'En objetivo' : m.tasaValidacion > 0 ? 'En proceso' : undefined} sub={`${m.validados} de ${m.total} validados`} accentColor="var(--color-navy)" />
            <MetricCard label="Incidentes validados" value={m.validados} sub={`${m.enProceso} en proceso · ${m.resueltos} resueltos`} accentColor="var(--color-success-mid)" />
          </div>
        )}

        {/* KPI fila 2 — aparece solo en Resumen */}
        {isTab('Resumen General') && (
          <div className="kpi-grid">
            <MetricCard label="Total incidentes" value={m.total} sub={`${m.pendientes} pendientes · ${m.criticos} criticos`} />
            <MetricCard label="Reportados hoy" value={m.reportesHoy} sub="Incidentes registrados en el dia" accentColor="var(--color-primary)" />
            <MetricCard label="Criticos hoy" value={m.criticosHoy} sub="Prioridad inmediata" accentColor="#B91C1C" />
            <MetricCard label="Pendientes sin asignar" value={m.pendientes} sub={`${m.total > 0 ? Math.round(m.pendientes / m.total * 100) : 0}% del total`} accentColor="#D97706" />
          </div>
        )}

        <div className="metrics-grid">

          {/* Donut categoria */}
          {isTab('Resumen General', 'Por categoria') && (
            <CardShell title="Reportes por Categoria" subtitle="Distribucion tematica de incidencias">
              <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', padding: '20px 0' }}>
                <div style={{ width: 200, height: 200 }}>
                  {m.total > 0
                    ? <Doughnut ref={setChartRef('donut')} data={donutData} options={donutOpts} />
                    : <div style={{ width: 200, height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-muted)', fontSize: '0.75rem' }}>Sin datos</div>}
                </div>
                <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', textAlign: 'center', pointerEvents: 'none' }}>
                  <div style={{ fontFamily: 'Montserrat,sans-serif', fontWeight: 700, fontSize: '1.75rem', color: 'var(--color-navy)' }}>{m.total}</div>
                  <div style={{ fontSize: '0.6875rem', fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: 'var(--color-text-muted)' }}>REPORTES</div>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {Object.entries(m.byCategory).map(([cat, count]) => (
                  <div key={cat} className="legend-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div className="legend-dot" style={{ background: CATEGORY_COLOR[cat] }} />
                      <span className="legend-label">{CATEGORY_LABELS[cat]}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className="legend-count">{count}</span>
                      <span className="legend-pct">{m.total > 0 ? Math.round(count / m.total * 100) : 0}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </CardShell>
          )}

          {/* Bar severidad */}
          {isTab('Resumen General', 'Por severidad') && (
            <CardShell title="Distribucion por Severidad" subtitle="Urgencia de los reportes activos">
              <div style={{ height: 220 }}>
                <Bar ref={setChartRef('barSev')} data={barSevData} options={BASE_BAR_OPTS} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 16 }}>
                {Object.entries(m.bySeverity).map(([sev, count]) => (
                  <div key={sev} className="legend-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div className="legend-dot" style={{ background: SEVERITY_COLOR[sev] }} />
                      <span className="legend-label" style={{ textTransform: 'capitalize' }}>{sev}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <span className="legend-count" style={{ fontWeight: 700 }}>{count}</span>
                      <span className="legend-pct">{m.total > 0 ? Math.round(count / m.total * 100) : 0}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </CardShell>
          )}

          {/* Bar cuadrantes */}
          {isTab('Resumen General', 'Distribucion Cuadrantes') && (
            <CardShell title="Distribucion por Cuadrante" subtitle="Concentracion territorial Q-01 a Q-14">
              {quadrantEntries.length > 0
                ? <div style={{ height: 260 }}><Bar ref={setChartRef('barQuad')} data={barQuadData} options={{ ...BASE_BAR_OPTS, indexAxis: 'y' }} /></div>
                : <div className="empty-state"><div className="empty-state-title">Sin datos de cuadrantes</div></div>
              }
            </CardShell>
          )}

          {/* Tendencia 14 dias */}
          {isTab('Resumen General', 'Tendencia') && (
            <div className="card col-4" style={{ overflow: 'hidden', gridColumn: isTab('Tendencia') ? '1 / -1' : undefined }}>
              <div className="card-header"><div><div className="card-title">Tendencia — Ultimos 14 dias</div><div className="card-subtitle">Volumen de incidentes por estado por dia</div></div></div>
              <div className="card-body">
                <div style={{ height: isTab('Tendencia') ? 320 : 220 }}>
                  <Line ref={setChartRef('line')} data={lineData} options={lineOpts} />
                </div>
              </div>
            </div>
          )}

          {/* Tabla cruzada cat x estado */}
          {isTab('Por categoria', 'Resumen General') && (
            <div className="card col-4" style={{ overflow: 'hidden', gridColumn: isTab('Por categoria') ? '1 / -1' : undefined }}>
              <div className="card-header"><div><div className="card-title">Categoria x Estado</div><div className="card-subtitle">Tabla cruzada de incidentes</div></div></div>
              <div className="card-body" style={{ padding: 0 }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                  <thead>
                    <tr style={{ background: 'var(--color-bg-card)' }}>
                      <th style={{ padding: '10px 14px', textAlign: 'left', fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--color-text-muted)', fontWeight: 700, borderBottom: '1px solid var(--color-border)' }}>Categoria</th>
                      {['Pendiente', 'En proceso', 'Resuelto'].map(e => (
                        <th key={e} style={{ padding: '10px 14px', textAlign: 'center', fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--color-text-muted)', fontWeight: 700, borderBottom: '1px solid var(--color-border)' }}>{e}</th>
                      ))}
                      <th style={{ padding: '10px 14px', textAlign: 'center', fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--color-navy)', fontWeight: 700, borderBottom: '1px solid var(--color-border)' }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {catXest.map(({ cat, row, total }, idx) => (
                      <tr key={cat} style={{ background: idx % 2 === 0 ? 'transparent' : 'var(--color-bg-card)' }}>
                        <td style={{ padding: '9px 14px', display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid var(--color-border)' }}>
                          <div style={{ width: 8, height: 8, borderRadius: '50%', background: CATEGORY_COLOR[cat], flexShrink: 0 }} />
                          <span style={{ fontWeight: 500 }}>{CATEGORY_LABELS[cat]}</span>
                        </td>
                        <td style={{ padding: '9px 14px', textAlign: 'center', borderBottom: '1px solid var(--color-border)', color: '#D97706', fontWeight: 600 }}>{row[0]}</td>
                        <td style={{ padding: '9px 14px', textAlign: 'center', borderBottom: '1px solid var(--color-border)', color: '#1D4ED8', fontWeight: 600 }}>{row[1]}</td>
                        <td style={{ padding: '9px 14px', textAlign: 'center', borderBottom: '1px solid var(--color-border)', color: '#15803D', fontWeight: 600 }}>{row[2]}</td>
                        <td style={{ padding: '9px 14px', textAlign: 'center', borderBottom: '1px solid var(--color-border)', fontWeight: 700, color: 'var(--color-navy)' }}>{total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SLA por categoria */}
          {isTab('Tiempos SLA', 'Resumen General') && (
            <CardShell title="Cumplimiento SLA por Categoria" subtitle="Porcentaje de incidentes resueltos">
              {slaData.map(({ cat, pct, resuelto, total }) => (
                <div key={cat} style={{ marginBottom: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <div style={{ width: 8, height: 8, borderRadius: '50%', background: CATEGORY_COLOR[cat] }} />
                      <span style={{ fontSize: '0.75rem', color: 'var(--color-text-main)', fontWeight: 500 }}>{CATEGORY_LABELS[cat]}</span>
                    </div>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: pct >= 60 ? '#15803D' : pct >= 30 ? '#D97706' : '#B91C1C' }}>{pct}%</span>
                  </div>
                  <div style={{ height: 8, background: 'var(--color-border)', borderRadius: 6, overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: pct >= 60 ? '#15803D' : pct >= 30 ? '#D97706' : '#B91C1C', borderRadius: 6, transition: 'width 600ms ease' }} />
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)', marginTop: 3 }}>{resuelto} resueltos de {total} totales</div>
                </div>
              ))}
            </CardShell>
          )}

          {/* SLA detail card */}
          {isTab('Tiempos SLA') && (
            <div className="card col-4" style={{ overflow: 'hidden', gridColumn: '1 / -1' }}>
              <div className="card-header"><div><div className="card-title">Detalle Tiempos SLA</div><div className="card-subtitle">Tiempo desde reporte hasta resolucion</div></div></div>
              <div className="card-body">
                {m.promedioHrs != null ? (
                  <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontSize: '0.6875rem', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Promedio general</div>
                      <div style={{ fontFamily: 'Montserrat,sans-serif', fontWeight: 700, fontSize: '2rem', color: 'var(--color-success)' }}>{m.promedioHrs} hrs</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.6875rem', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Incidentes resueltos</div>
                      <div style={{ fontFamily: 'Montserrat,sans-serif', fontWeight: 700, fontSize: '2rem', color: 'var(--color-navy)' }}>{m.resueltos}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.6875rem', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>En proceso</div>
                      <div style={{ fontFamily: 'Montserrat,sans-serif', fontWeight: 700, fontSize: '2rem', color: 'var(--color-warning)' }}>{m.enProceso}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.6875rem', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Tasa resolucion global</div>
                      <div style={{ fontFamily: 'Montserrat,sans-serif', fontWeight: 700, fontSize: '2rem', color: m.tasaValidacion >= 60 ? 'var(--color-success)' : '#D97706' }}>{m.tasaValidacion}%</div>
                    </div>
                  </div>
                ) : (
                  <div className="empty-state"><div className="empty-state-title">Sin incidentes resueltos</div><div className="empty-state-sub">Los tiempos SLA se calculan cuando existan reportes cerrados</div></div>
                )}
              </div>
            </div>
          )}

          {/* ---- TAB: COMPARATIVO — graficas nuevas ---- */}

          {/* Radar severidad */}
          {isTab('Comparativo', 'Por severidad') && (
            <CardShell title="Radar de Severidad" subtitle="Distribucion de urgencia en cuatro ejes">
              <div style={{ height: 260 }}>
                <Radar ref={setChartRef('radar')} data={radarData} options={radarOpts} />
              </div>
            </CardShell>
          )}

          {/* Stacked bar categorias x estado */}
          {isTab('Comparativo', 'Por categoria') && (
            <div className="card col-4" style={{ overflow: 'hidden', gridColumn: isTab('Comparativo') ? 'span 2' : undefined }}>
              <div className="card-header"><div><div className="card-title">Categorias por Estado (Apilado)</div><div className="card-subtitle">Composicion de estados dentro de cada categoria</div></div></div>
              <div className="card-body">
                <div style={{ height: 260 }}>
                  <Bar ref={setChartRef('stackedBar')} data={stackedBarData} options={stackedBarOpts} />
                </div>
              </div>
            </div>
          )}

          {/* Bar reportes por dia de semana */}
          {isTab('Comparativo', 'Tendencia') && (
            <CardShell title="Reportes por Dia de Semana" subtitle="Patron semanal de incidencias ciudadanas">
              <div style={{ height: 240 }}>
                <Bar ref={setChartRef('barWeek')} data={barWeekData} options={barWeekOpts} />
              </div>
              <div style={{ marginTop: 10, fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>
                Fin de semana (Dom/Sab) en color mas tenue — menor actividad esperada
              </div>
            </CardShell>
          )}

          {/* KPIs comparativo: estado actual vs hace 7 dias */}
          {isTab('Comparativo') && (
            <div className="card col-4" style={{ overflow: 'hidden', gridColumn: '1 / -1' }}>
              <div className="card-header"><div><div className="card-title">Resumen Comparativo de Eficiencia</div><div className="card-subtitle">Indicadores de desempeno operacional consolidados</div></div></div>
              <div className="card-body">
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 16 }}>
                  {[
                    { label: 'Total reportes', value: m.total, color: 'var(--color-navy)' },
                    { label: 'Resueltos',       value: m.resueltos, color: '#15803D' },
                    { label: 'En proceso',      value: m.enProceso, color: '#1D4ED8' },
                    { label: 'Pendientes',      value: m.pendientes, color: '#D97706' },
                    { label: 'Criticos',        value: m.criticos,  color: '#B91C1C' },
                    { label: 'Tasa resolucion', value: `${m.tasaValidacion}%`, color: m.tasaValidacion >= 60 ? '#15803D' : '#D97706' },
                    { label: 'Prom. hrs resolucion', value: m.promedioHrs ? `${m.promedioHrs}h` : '—', color: 'var(--color-success)' },
                    { label: 'Reportes hoy',   value: m.reportesHoy, color: 'var(--color-primary)' },
                  ].map(({ label, value, color }) => (
                    <div key={label} style={{ padding: '14px 16px', background: 'var(--color-bg-card)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
                      <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--color-text-muted)', fontWeight: 700, marginBottom: 6 }}>{label}</div>
                      <div style={{ fontFamily: 'Montserrat,sans-serif', fontWeight: 700, fontSize: '1.5rem', color }}>{value}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Modal exportacion */}
      {showExport && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={() => setShowExport(false)}
        >
          <div
            style={{ background: '#ffffff', borderRadius: 'var(--radius-lg)', padding: 28, width: 480, maxWidth: '92vw', boxShadow: '0 24px 80px rgba(0,0,0,0.35)', border: '1px solid #e5e7eb' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20 }}>
              <div>
                <div style={{ fontFamily: 'Montserrat,sans-serif', fontWeight: 700, fontSize: '1rem', color: '#131a36' }}>Exportar graficas</div>
                <div style={{ fontSize: '0.75rem', color: '#6b7280', marginTop: 4 }}>
                  Selecciona las graficas a exportar. Las graficas deben estar visibles en pantalla para poder capturarse.
                </div>
              </div>
              <button onClick={() => setShowExport(false)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#6b7280', display: 'flex', padding: 4 }}>
                <IconClose size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
              {GRAFICAS.map(g => (
                <label
                  key={g.id}
                  onClick={() => toggleGrafica(g.id)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer',
                    padding: '9px 12px', borderRadius: 8,
                    border: `1.5px solid ${selGraficas[g.id] ? '#5B0510' : '#e5e7eb'}`,
                    background: selGraficas[g.id] ? '#fdf2f2' : '#f9fafb',
                    transition: 'all 150ms',
                  }}
                >
                  <div style={{
                    width: 18, height: 18, borderRadius: 5, flexShrink: 0,
                    border: `2px solid ${selGraficas[g.id] ? '#5B0510' : '#d1d5db'}`,
                    background: selGraficas[g.id] ? '#5B0510' : '#fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    transition: 'all 150ms',
                  }}>
                    {selGraficas[g.id] && <IconCheck size={11} style={{ color: '#fff' }} />}
                  </div>
                  <span style={{ fontSize: '0.82rem', color: '#374151', fontWeight: selGraficas[g.id] ? 600 : 400 }}>{g.label}</span>
                </label>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
              <button className="btn btn-ghost" style={{ fontSize: '0.73rem', padding: '4px 10px' }} onClick={() => setSelGraficas(Object.fromEntries(GRAFICAS.map(g => [g.id, true])))}>Seleccionar todo</button>
              <button className="btn btn-ghost" style={{ fontSize: '0.73rem', padding: '4px 10px' }} onClick={() => setSelGraficas(Object.fromEntries(GRAFICAS.map(g => [g.id, false])))}>Limpiar</button>
            </div>

            <div style={{ padding: '10px 12px', background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 8, marginBottom: 16, fontSize: '0.74rem', color: '#92400e' }}>
              Para mejores resultados, navega al tab que contiene la grafica antes de exportar. Las graficas se capturan del canvas activo en pantalla.
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                className="btn btn-primary"
                style={{ flex: 1, gap: 6 }}
                disabled={exportando || !Object.values(selGraficas).some(Boolean)}
                onClick={exportarJPG}
              >
                <IconDownload size={13} />{exportando ? 'Exportando...' : 'Descargar JPG'}
              </button>
              <button
                className="btn btn-outline"
                style={{ flex: 1, gap: 6 }}
                disabled={exportando || !Object.values(selGraficas).some(Boolean)}
                onClick={exportarPDF}
              >
                <IconDownload size={13} />{exportando ? 'Exportando...' : 'Descargar PDF'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
