import { useState, useMemo, useEffect, useRef } from 'react';
import { StatusBadge, SeverityBadge, CategoryBadge } from '../ui/Badge.jsx';
import { IconSearch, IconFilter, IconLocation, IconClock, IconDotsVertical, IconCamera } from '../ui/Icons.jsx';
import { timeAgo, formatDate, incidentId } from '../../utils/statusHelpers.js';
import { supabase, isSupabaseConfigured } from '../../config/supabase.js';
import { logEvent } from '../../services/systemLogger.js';

const STATUS_OPTS   = [{ v: '', l: 'Todos los estados' }, { v: 'pendiente', l: 'Pendiente' }, { v: 'en_proceso', l: 'En proceso' }, { v: 'resuelto', l: 'Resuelto' }];
const CATEGORY_OPTS = [{ v: '', l: 'Todas las categorías' }, { v: 'hueco_via', l: 'Hueco / Vía' }, { v: 'servicios_publicos', l: 'Serv. Públicos' }, { v: 'comunitario', l: 'Comunitario' }, { v: 'aseo_parques', l: 'Aseo y Parques' }];
const SEVERITY_OPTS = [{ v: '', l: 'Todas las severidades' }, { v: 'critico', l: 'Crítico' }, { v: 'alta', l: 'Alta' }, { v: 'media', l: 'Media' }, { v: 'baja', l: 'Baja' }];
const PAGE_SIZES    = [10, 20, 50];

export default function IncidentTable({ incidents = [], onSelectIncident, serverSide = false }) {
  const [search,   setSearch]   = useState('');
  const [debSearch, setDebSearch] = useState('');
  const [status,   setStatus]   = useState('');
  const [category, setCategory] = useState('');
  const [severity, setSeverity] = useState('');
  const [quadrant, setQuadrant] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo,   setDateTo]   = useState('');
  const [sortCol,  setSortCol]  = useState('created_at');
  const [sortAsc,  setSortAsc]  = useState(false);

  // HU4: paginacion y consultas optimizadas en BD
  const [page, setPage]         = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [dbRows, setDbRows]     = useState(null);
  const [dbTotal, setDbTotal]   = useState(0);
  const [dbLoading, setDbLoading] = useState(false);
  const [queryMode, setQueryMode] = useState('local'); // 'db' | 'local'
  const reqIdRef = useRef(0);

  // Debounce busqueda para evitar solicitudes innecesarias al servidor
  useEffect(() => {
    const t = setTimeout(() => { setDebSearch(search.trim()); setPage(1); }, 280);
    return () => clearTimeout(t);
  }, [search]);

  // Reiniciar a pagina 1 al cambiar filtros o tamano de pagina
  useEffect(() => { setPage(1); }, [status, category, severity, quadrant, dateFrom, dateTo, pageSize, sortCol, sortAsc]);

  // Consulta paginada y filtrada directamente en Supabase (HU4)
  useEffect(() => {
    if (!serverSide || !isSupabaseConfigured || !supabase) {
      setDbRows(null);
      setQueryMode('local');
      return;
    }
    const myId = ++reqIdRef.current;
    let cancelled = false;

    async function fetchPage() {
      setDbLoading(true);
      try {
        const from = (page - 1) * pageSize;
        const to   = from + pageSize - 1;
        let q = supabase
          .from('incidents')
          .select(
            'id, user_id, category, severity, title, description, latitude, longitude, photo_url, status, quadrant, address, created_at, updated_at, admin_notes',
            { count: 'exact' }
          );

        if (status)   q = q.eq('status', status);
        if (category) q = q.eq('category', category);
        if (severity) q = q.eq('severity', severity);
        if (quadrant === 'Sin asignar') {
          q = q.or('quadrant.is.null,quadrant.eq.,quadrant.eq.Sin asignar');
        } else if (quadrant) {
          q = q.eq('quadrant', quadrant);
        }
        if (dateFrom) q = q.gte('created_at', `${dateFrom}T00:00:00`);
        if (dateTo)   q = q.lte('created_at', `${dateTo}T23:59:59`);
        if (debSearch) {
          const safe = debSearch.replace(/[%_,]/g, '');
          if (safe) q = q.or(`title.ilike.%${safe}%,address.ilike.%${safe}%`);
        }

        const validCol = ['id', 'title', 'category', 'severity', 'status', 'quadrant', 'created_at'].includes(sortCol)
          ? sortCol : 'created_at';
        const { data, count, error } = await q.order(validCol, { ascending: sortAsc }).range(from, to);

        if (cancelled || myId !== reqIdRef.current) return;
        if (error) throw error;

        // Combinar reporter si ya estaba en memoria para evitar JOIN extra
        const reporterById = new Map(incidents.map(i => [i.id, i.reporter || i.perfiles_ciudadanos || null]));
        setDbRows((data || []).map(r => ({ ...r, reporter: reporterById.get(r.id) || null })));
        setDbTotal(count ?? (data?.length || 0));
        setQueryMode('db');
      } catch (err) {
        if (!cancelled && myId === reqIdRef.current) {
          setDbRows(null);
          setQueryMode('local');
          logEvent({ component: 'incidents-table', operation: 'db_paginate', level: 'warn', message: err.message });
        }
      } finally {
        if (!cancelled && myId === reqIdRef.current) setDbLoading(false);
      }
    }

    fetchPage();
    return () => { cancelled = true; };
  }, [serverSide, page, pageSize, debSearch, status, category, severity, quadrant, dateFrom, dateTo, sortCol, sortAsc, incidents.length]);

  function clearFilters() {
    setSearch(''); setDebSearch(''); setStatus(''); setCategory(''); setSeverity('');
    setQuadrant(''); setDateFrom(''); setDateTo(''); setPage(1);
  }

  function toggleSort(col) {
    if (sortCol === col) setSortAsc(a => !a);
    else { setSortCol(col); setSortAsc(false); }
  }

  // Filtrado y paginacion local (modo demo o respaldo)
  const localFiltered = useMemo(() => {
    if (queryMode === 'db' && dbRows !== null) return [];
    let result = [...incidents];
    if (debSearch) {
      const s = debSearch.toLowerCase();
      result = result.filter(i =>
        i.title?.toLowerCase().includes(s) ||
        i.address?.toLowerCase().includes(s) ||
        incidentId(i.id).toLowerCase().includes(s)
      );
    }
    if (status)   result = result.filter(i => i.status   === status);
    if (category) result = result.filter(i => i.category === category);
    if (severity) result = result.filter(i => i.severity === severity);
    if (quadrant === 'Sin asignar') {
      result = result.filter(i => !i.quadrant || i.quadrant === 'Sin asignar');
    } else if (quadrant) {
      result = result.filter(i => i.quadrant === quadrant);
    }
    if (dateFrom) result = result.filter(i => new Date(i.created_at) >= new Date(dateFrom + 'T00:00:00'));
    if (dateTo)   result = result.filter(i => new Date(i.created_at) <= new Date(dateTo   + 'T23:59:59'));

    result.sort((a, b) => {
      let va = a[sortCol] ?? '', vb = b[sortCol] ?? '';
      if (typeof va === 'string') va = va.toLowerCase();
      if (typeof vb === 'string') vb = vb.toLowerCase();
      if (va < vb) return sortAsc ? -1 :  1;
      if (va > vb) return sortAsc ?  1 : -1;
      return 0;
    });
    return result;
  }, [queryMode, dbRows, incidents, debSearch, status, category, severity, quadrant, dateFrom, dateTo, sortCol, sortAsc]);

  const totalCount = queryMode === 'db' && dbRows !== null ? dbTotal : localFiltered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage   = Math.min(page, totalPages);
  const pageRows   = queryMode === 'db' && dbRows !== null
    ? dbRows
    : localFiltered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const rangeStart = totalCount === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd   = Math.min(safePage * pageSize, totalCount);

  function SortArrow({ col }) {
    if (sortCol !== col) return <span style={{ opacity: 0.25, fontSize: '0.6rem' }}>↕</span>;
    return <span style={{ fontSize: '0.6rem', color: 'var(--color-primary)' }}>{sortAsc ? '↑' : '↓'}</span>;
  }

  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      {/* Toolbar */}
      <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-soft)', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', background: 'var(--bg-header)' }}>
        <div className="search-input" style={{ flex: '1 1 200px' }}>
          <IconSearch size={13} style={{ color: 'var(--color-text-muted)' }} />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar por título, dirección o REP-ID..."
          />
        </div>
        <select className="select-filter" value={status}   onChange={e => setStatus(e.target.value)}>
          {STATUS_OPTS.map(o   => <option key={o.v} value={o.v}>{o.l}</option>)}
        </select>
        <select className="select-filter" value={category} onChange={e => setCategory(e.target.value)}>
          {CATEGORY_OPTS.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
        </select>
        <select className="select-filter" value={severity} onChange={e => setSeverity(e.target.value)}>
          {SEVERITY_OPTS.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
        </select>
        <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="select-filter" title="Fecha desde" style={{ fontSize: '0.8rem' }} />
        <input type="date" value={dateTo}   onChange={e => setDateTo(e.target.value)}   className="select-filter" title="Fecha hasta" style={{ fontSize: '0.8rem' }} />
        <select className="select-filter" value={quadrant} onChange={e => setQuadrant(e.target.value)}>
          <option value="">Todos los cuadrantes</option>
          {Array.from({ length: 14 }, (_, i) => {
            const q = `Q-${String(i + 1).padStart(2, '0')}`;
            return <option key={q} value={q}>{q}</option>;
          })}
          <option value="Sin asignar">Sin asignar</option>
        </select>
        {(search || status || category || severity || quadrant || dateFrom || dateTo) && (
          <button className="btn btn-ghost" onClick={clearFilters} style={{ fontSize: '0.75rem', padding: '5px 10px', whiteSpace: 'nowrap' }}>
            Limpiar filtros
          </button>
        )}
        <span style={{ fontSize: '0.6875rem', color: 'var(--color-text-muted)', marginLeft: 'auto', whiteSpace: 'nowrap' }}>
          {dbLoading ? 'Consultando...' : `${totalCount} reporte${totalCount === 1 ? '' : 's'}`}
          {queryMode === 'db' && ' · consulta BD'}
        </span>
      </div>

      {/* Tabla */}
      <div style={{ overflowX: 'auto' }}>
        <table className="incidents-table">
          <thead>
            <tr>
              <th onClick={() => toggleSort('id')}         style={{ width: 90 }}>ID <SortArrow col="id" /></th>
              <th onClick={() => toggleSort('title')}      style={{ minWidth: 220 }}>Título <SortArrow col="title" /></th>
              <th onClick={() => toggleSort('category')}   style={{ width: 130 }}>Categoría <SortArrow col="category" /></th>
              <th onClick={() => toggleSort('severity')}   style={{ width: 90 }}>Severidad <SortArrow col="severity" /></th>
              <th onClick={() => toggleSort('status')}     style={{ width: 110 }}>Estado <SortArrow col="status" /></th>
              <th onClick={() => toggleSort('quadrant')}   style={{ width: 78 }}>Cuadr. <SortArrow col="quadrant" /></th>
              <th onClick={() => toggleSort('created_at')} style={{ width: 110 }}>Reportado <SortArrow col="created_at" /></th>
              <th style={{ width: 36 }}></th>
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 && !dbLoading && (
              <tr>
                <td colSpan={8}>
                  <div className="empty-state">
                    <IconFilter size={28} className="empty-state-icon" />
                    <div className="empty-state-title">Sin resultados</div>
                    <div className="empty-state-sub">Ajusta los filtros para ver incidentes</div>
                  </div>
                </td>
              </tr>
            )}
            {pageRows.map(inc => (
              <tr key={inc.id} onClick={() => onSelectIncident?.(inc)}>
                <td>
                  <span className="incident-id">{incidentId(inc.id)}</span>
                </td>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {inc.photo_url ? (
                      <img
                        src={inc.photo_url}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        style={{ width: 34, height: 34, borderRadius: 6, objectFit: 'cover', flexShrink: 0, background: 'var(--bg-header)' }}
                        onError={e => { e.currentTarget.style.display = 'none'; }}
                      />
                    ) : (
                      <div style={{ width: 34, height: 34, borderRadius: 6, background: 'var(--bg-header)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: 'var(--color-text-muted)' }}>
                        <IconCamera size={12} />
                      </div>
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div className="incident-title">{inc.title}</div>
                      {inc.address && (
                        <div className="incident-location" style={{ display: 'flex', alignItems: 'center', gap: 3, marginTop: 2 }}>
                          <IconLocation size={10} />
                          {inc.address}
                        </div>
                      )}
                    </div>
                  </div>
                </td>
                <td><CategoryBadge category={inc.category} /></td>
                <td><SeverityBadge severity={inc.severity} /></td>
                <td><StatusBadge   status={inc.status} /></td>
                <td>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-navy)' }}>
                    {inc.quadrant || '—'}
                  </span>
                </td>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: '0.6875rem', color: 'var(--color-text-muted)' }}>
                    <IconClock size={10} />
                    {timeAgo(inc.created_at)}
                  </div>
                  <div style={{ fontSize: '0.625rem', color: 'var(--color-text-muted)', marginTop: 1 }}>
                    {formatDate(inc.created_at)}
                  </div>
                </td>
                <td onClick={e => e.stopPropagation()}>
                  <button className="btn btn-ghost btn-icon" onClick={() => onSelectIncident?.(inc)}>
                    <IconDotsVertical size={13} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Paginacion (HU4) */}
      <div style={{
        padding: '10px 16px', borderTop: '1px solid var(--border-soft)', background: 'var(--bg-header)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
          <span>Mostrando {rangeStart}–{rangeEnd} de {totalCount}</span>
          <select
            className="select-filter"
            value={pageSize}
            onChange={e => setPageSize(Number(e.target.value))}
            style={{ fontSize: '0.75rem', padding: '3px 8px' }}
          >
            {PAGE_SIZES.map(n => <option key={n} value={n}>{n} por pagina</option>)}
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button className="btn btn-outline" style={{ fontSize: '0.75rem', padding: '4px 10px' }} disabled={safePage <= 1 || dbLoading} onClick={() => setPage(1)}>
            Primera
          </button>
          <button className="btn btn-outline" style={{ fontSize: '0.75rem', padding: '4px 10px' }} disabled={safePage <= 1 || dbLoading} onClick={() => setPage(p => Math.max(1, p - 1))}>
            Anterior
          </button>
          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-navy)', padding: '0 8px' }}>
            Pagina {safePage} / {totalPages}
          </span>
          <button className="btn btn-outline" style={{ fontSize: '0.75rem', padding: '4px 10px' }} disabled={safePage >= totalPages || dbLoading} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>
            Siguiente
          </button>
          <button className="btn btn-outline" style={{ fontSize: '0.75rem', padding: '4px 10px' }} disabled={safePage >= totalPages || dbLoading} onClick={() => setPage(totalPages)}>
            Ultima
          </button>
        </div>
      </div>
    </div>
  );
}
