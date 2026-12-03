import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { HeatLayer } from 'leaflet.heat';
import { CATEGORY_COLOR, SEVERITY_COLOR, CATEGORY_LABELS, STATUS_LABELS, timeAgo } from '../../utils/statusHelpers.js';

// Coordenadas centro de Guadalajara de Buga, Valle del Cauca
const BUGA_CENTER = [3.9001, -76.3000];
const DEFAULT_ZOOM = 14;

function createPinIcon(category, severity) {
  const color = severity === 'critico' || severity === 'alta'
    ? SEVERITY_COLOR[severity]
    : CATEGORY_COLOR[category] || '#7A1E23';

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="28" height="36" viewBox="0 0 28 36">
      <path d="M14 2C8.48 2 4 6.48 4 12c0 7.5 10 22 10 22s10-14.5 10-22C24 6.48 19.52 2 14 2z"
        fill="${color}" stroke="white" stroke-width="2"/>
      <circle cx="14" cy="12" r="4.5" fill="white" opacity="0.85"/>
    </svg>
  `;

  return L.divIcon({
    html: svg,
    className: '',
    iconSize: [28, 36],
    iconAnchor: [14, 36],
    popupAnchor: [0, -38],
  });
}

export default function MapConsole({ incidents = [], onSelectIncident, layer = 'Cuadrantes' }) {
  const mapRef      = useRef(null);
  const mapInstance = useRef(null);
  const markersRef  = useRef([]);
  const heatRef     = useRef(null);
  const clusterRef  = useRef([]);

  useEffect(() => {
    if (mapInstance.current) return;

    mapInstance.current = L.map(mapRef.current, {
      center: BUGA_CENTER,
      zoom: DEFAULT_ZOOM,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(mapInstance.current);

    // Etiqueta de la ciudad
    L.marker(BUGA_CENTER, {
      icon: L.divIcon({
        html: '<div style="background:rgba(19,26,54,0.75);color:white;padding:2px 8px;border-radius:4px;font-family:Inter,sans-serif;font-size:10px;font-weight:700;white-space:nowrap;letter-spacing:0.04em;">GUADALAJARA DE BUGA</div>',
        className: '',
        iconAnchor: [68, 10],
      }),
      interactive: false,
    }).addTo(mapInstance.current);

    return () => {
      mapInstance.current?.remove();
      mapInstance.current = null;
    };
  }, []);

  // Renderizar capa según prop `layer`
  useEffect(() => {
    if (!mapInstance.current) return;

    // Limpiar todo
    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];
    if (heatRef.current) { heatRef.current.remove(); heatRef.current = null; }
    clusterRef.current.forEach(c => c.remove());
    clusterRef.current = [];

    const incValidos = incidents.filter(i => i.latitude && i.longitude);

    if (layer === 'Calor') {
      // Heatmap usando HeatLayer (named export de leaflet.heat v1.x)
      const pts = incValidos.map(i => {
        const intensity = i.severity === 'critico' ? 1 : i.severity === 'alta' ? 0.75 : i.severity === 'media' ? 0.5 : 0.25;
        return [i.latitude, i.longitude, intensity];
      });
      try {
        heatRef.current = new HeatLayer(pts, {
          radius: 35,
          blur: 25,
          minOpacity: 0.4,
          gradient: { 0.2: '#1D4ED8', 0.45: '#16A34A', 0.65: '#D97706', 0.85: '#DC2626', 1.0: '#7F1D1D' },
        });
        heatRef.current.addTo(mapInstance.current);
      } catch (e) {
        renderMarcadores(incValidos);
      }

    } else if (layer === 'Marcadores') {
      // Marcadores con circulos agrupados por cuadrante
      const byQ = {};
      incValidos.forEach(i => {
        const q = i.quadrant || 'Sin asignar';
        if (!byQ[q]) byQ[q] = [];
        byQ[q].push(i);
      });

      Object.entries(byQ).forEach(([q, items]) => {
        const lat = items.reduce((s, i) => s + i.latitude, 0) / items.length;
        const lon = items.reduce((s, i) => s + i.longitude, 0) / items.length;
        const criticos = items.filter(i => i.severity === 'critico').length;
        const color = criticos > 0 ? '#B91C1C' : items.some(i => i.severity === 'alta') ? '#D97706' : '#1D4ED8';

        const circle = L.circleMarker([lat, lon], {
          radius: Math.min(8 + items.length * 2.5, 30),
          fillColor: color,
          color: '#fff',
          weight: 2,
          opacity: 1,
          fillOpacity: 0.8,
        });

        const icon = L.divIcon({
          html: `<div style="font-weight:700;font-size:11px;color:white;text-align:center;line-height:${Math.min(16 + items.length * 5, 60)}px;">${items.length}</div>`,
          className: '',
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });

        circle.bindPopup(`<div style="font-family:Inter,sans-serif;font-size:12px;"><strong>${q}</strong><br/>${items.length} incidentes${criticos > 0 ? `<br/><span style="color:#B91C1C">${criticos} criticos</span>` : ''}</div>`, { maxWidth: 200 });
        circle.addTo(mapInstance.current);
        clusterRef.current.push(circle);

        // Marcadores individuales al hacer click en el cluster
        circle.on('click', () => {
          items.forEach(inc => {
            const m = L.marker([inc.latitude, inc.longitude], { icon: createPinIcon(inc.category, inc.severity) });
            m.on('click', () => onSelectIncident?.(inc));
            m.addTo(mapInstance.current);
            markersRef.current.push(m);
          });
        });
      });

    } else {
      // Cuadrantes — marcadores individuales (default)
      renderMarcadores(incValidos);
    }

    function renderMarcadores(lista) {
      lista.forEach(inc => {
        const icon   = createPinIcon(inc.category, inc.severity);
        const marker = L.marker([inc.latitude, inc.longitude], { icon });

        const popupContent = `
          <div class="pin-popup">
            <div class="pin-popup-title">${inc.title}</div>
            <div class="pin-popup-meta" style="margin-bottom:4px;">
              ${CATEGORY_LABELS[inc.category] || inc.category} · ${STATUS_LABELS[inc.status] || inc.status}
            </div>
            <div class="pin-popup-meta">${inc.quadrant || '—'} · ${timeAgo(inc.created_at)}</div>
          </div>
        `;

        marker.bindPopup(popupContent, { maxWidth: 220 });
        marker.on('click', () => onSelectIncident?.(inc));
        marker.addTo(mapInstance.current);
        markersRef.current.push(marker);
      });
    }

  }, [incidents, onSelectIncident, layer]);

  return (
    <div
      ref={mapRef}
      className="map-wrapper"
      style={{ height: '100%', minHeight: 450, width: '100%', borderRadius: 0 }}
    />
  );
}
