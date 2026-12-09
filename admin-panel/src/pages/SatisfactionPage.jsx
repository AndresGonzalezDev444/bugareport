// pages/SatisfactionPage.jsx - HU7 admin: estadisticas de satisfaccion
import { useMemo, useState } from 'react';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Tooltip, Legend } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { Link } from 'react-router-dom';
import { createStore } from '../services/dataStore.js';
import { useStore } from '../hooks/useStore.js';
import { SourceTag, Cargando, Vacio, inputStyle, fmtFecha } from './s3ui.jsx';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

const store = createStore('incident_ratings', 'incident_ratings');
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `loc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

const COMENTARIOS = {
  5: ['Atención rápida y el arreglo quedó muy bien.', 'Excelente, gracias por la pronta respuesta.', 'Muy satisfecho con la solución.'],
  4: ['Buen trabajo, aunque tardó un poco.', 'Quedó bien, falta mejorar la señalización.'],
  3: ['Solucionado, pero demoró más de lo esperado.', 'Aceptable.'],
  2: ['La reparación quedó incompleta.'],
  1: ['No se resolvió el problema realmente.'],
};
const NOTAS = [5, 5, 5, 4, 4, 4, 5, 3, 3, 2, 4, 1];

const promedio = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

export default function SatisfactionPage({ incidents = [] }) {
  const { rows, loading, source, reload } = useStore(store);
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');

  const porId = useMemo(() => Object.fromEntries(incidents.map(i => [i.id, i])), [incidents]);

  const datos = useMemo(() => rows.filter(r => {
    const t = new Date(r.created_at).getTime();
    if (desde && t < new Date(`${desde}T00:00:00`).getTime()) return false;
    if (hasta && t > new Date(`${hasta}T23:59:59`).getTime()) return false;
    return true;
  }), [rows, desde, hasta]);

  const stats = useMemo(() => {
    const dist = [1, 2, 3, 4, 5].map(n => datos.filter(r => r.rating === n).length);
    const cats = {};
    datos.forEach(r => {
      const c = porId[r.incident_id]?.category || 'Sin categoría';
      (cats[c] = cats[c] || []).push(r.rating);
    });
    return {
      total: datos.length,
      avg: promedio(datos.map(r => r.rating)),
      dist,
      cats: Object.entries(cats).map(([c, v]) => ({ c, avg: promedio(v), n: v.length })).sort((a, b) => b.avg - a.avg),
    };
  }, [datos, porId]);

  const comentarios = useMemo(
    () => datos.filter(r => r.comment).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 15),
    [datos]);

  const cargarEjemplos = async () => {
    const resueltos = incidents.filter(i => i.status === 'resuelto');
    if (resueltos.length === 0) return;
    const usados = new Set(rows.map(r => `${r.incident_id}|${r.user_id}`));
    for (let k = 0; k < 12; k++) {
      const inc = resueltos[k % resueltos.length];
      const nota = NOTAS[k];
      const opciones = COMENTARIOS[nota];
      const user_id = uuid();
      if (usados.has(`${inc.id}|${user_id}`)) continue;
      const created_at = new Date(Date.now() - (k * 2 + 1) * 86400000).toISOString();
      await store.insert({ incident_id: inc.id, user_id, rating: nota, comment: opciones[k % opciones.length], created_at });
    }
    await reload();
  };

  const chartData = {
    labels: ['1 estrella', '2 estrellas', '3 estrellas', '4 estrellas', '5 estrellas'],
    datasets: [{ label: 'Calificaciones', data: stats.dist, backgroundColor: '#2B5C8F', borderRadius: 4 }],
  };
  const chartOpts = {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
  };

  return (
    <>
      <div className="page-sub-header">
        <div className="page-heading">
          <h1>Satisfacción ciudadana</h1>
          <div className="page-heading-sub">Calificaciones de incidentes resueltos <SourceTag source={source} /></div>
        </div>
        <div className="page-actions">
          <input type="date" style={{ ...inputStyle, width: 150 }} value={desde} onChange={e => setDesde(e.target.value)} title="Desde" />
          <input type="date" style={{ ...inputStyle, width: 150 }} value={hasta} onChange={e => setHasta(e.target.value)} title="Hasta" />
          <button className="btn btn-outline" onClick={cargarEjemplos}>Cargar datos de ejemplo</button>
        </div>
      </div>

      <div className="page-content">
        {loading ? <Cargando /> : stats.total === 0 ? <Vacio>No hay calificaciones en este rango.</Vacio> : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
              <div className="card"><div className="card-header"><div className="card-title">Promedio general</div></div>
                <div style={{ padding: '0 20px 16px', fontSize: '2rem', fontWeight: 700 }}>{stats.avg.toFixed(2)} <span style={{ fontSize: '0.875rem', fontWeight: 400 }}>/ 5</span></div></div>
              <div className="card"><div className="card-header"><div className="card-title">Total de calificaciones</div></div>
                <div style={{ padding: '0 20px 16px', fontSize: '2rem', fontWeight: 700 }}>{stats.total}</div></div>
            </div>

            <div className="card">
              <div className="card-header"><div className="card-title">Distribución de calificaciones</div></div>
              <div style={{ padding: '0 20px 20px', height: 260 }}><Bar data={chartData} options={chartOpts} /></div>
            </div>

            <div className="card">
              <div className="card-header"><div className="card-title">Promedio por categoría</div></div>
              <table className="incidents-table">
                <thead><tr><th>Categoría</th><th style={{ textAlign: 'center' }}>Calificaciones</th><th style={{ textAlign: 'center' }}>Promedio</th></tr></thead>
                <tbody>
                  {stats.cats.map(c => (
                    <tr key={c.c}><td>{c.c}</td><td style={{ textAlign: 'center' }}>{c.n}</td><td style={{ textAlign: 'center' }}>{c.avg.toFixed(2)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card">
              <div className="card-header"><div className="card-title">Últimos comentarios</div></div>
              {comentarios.length === 0 ? <Vacio>Sin comentarios.</Vacio> : (
                <table className="incidents-table">
                  <thead><tr><th>Fecha</th><th>Nota</th><th>Comentario</th><th>Incidente</th></tr></thead>
                  <tbody>
                    {comentarios.map(r => (
                      <tr key={r.id}>
                        <td>{fmtFecha(r.created_at)}</td>
                        <td>{r.rating} / 5</td>
                        <td>{r.comment}</td>
                        <td>{porId[r.incident_id]
                          ? <Link to="/incidentes">{porId[r.incident_id].title}</Link>
                          : String(r.incident_id).slice(0, 8)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
