import { useState, useMemo } from 'react';
import { jsPDF } from 'jspdf';
import { IconDownload, IconCheck, IconLocation, IconCamera, IconFilter, IconAlert } from '../components/ui/Icons.jsx';
import { StatusBadge, SeverityBadge, CategoryBadge } from '../components/ui/Badge.jsx';
import { CATEGORY_COLOR, SEVERITY_COLOR, formatDate, incidentId } from '../utils/statusHelpers.js';
import { queryIncidents, toCSVRows } from '../utils/queryService.js';

const CATEGORY_LABEL_MAP = {
  hueco_via: 'Hueco / Via',
  servicios_publicos: 'Serv. Publicos',
  comunitario: 'Comunitario',
  aseo_parques: 'Aseo y Parques',
};

const STATUS_LABEL_MAP = {
  pendiente: 'Pendiente',
  en_proceso: 'En proceso',
  resuelto: 'Resuelto',
};

const SEVERITY_LABEL_MAP = {
  critico: 'CRITICO',
  alta: 'ALTA',
  media: 'MEDIA',
  baja: 'BAJA',
};

// ---- Convierte imagen URL a base64 para incluirla en el PDF ----
async function toBase64(url) {
  try {
    const res  = await fetch(url, { mode: 'cors' });
    const blob = await res.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror  = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

// ---- Genera el numero oficial del informe ----
function generarNumeroInforme() {
  const now  = new Date();
  const yyyy = now.getFullYear();
  const mm   = String(now.getMonth() + 1).padStart(2, '0');
  const seq  = String(Math.floor(Math.random() * 9000) + 1000);
  return `BR-${yyyy}-${mm}-${seq}`;
}

export default function ReportsPage({ incidents }) {
  const [selected,        setSelected]        = useState(new Set());
  const [incluyeImagenes, setIncluyeImagenes] = useState(true);
  const [generando,       setGenerando]       = useState(false);

  // Filtros
  const [filtroDesde,     setFiltroDesde]     = useState('');
  const [filtroHasta,     setFiltroHasta]     = useState('');
  const [filtroCategoria, setFiltroCategoria] = useState('');
  const [filtroEstado,    setFiltroEstado]    = useState('');
  const [filtroCuadrante, setFiltroCuadrante] = useState('');

  const validated = useMemo(
    () => incidents.filter(i => i.status === 'en_proceso' || i.status === 'resuelto'),
    [incidents]
  );

  const filtrados = useMemo(() => queryIncidents(validated, {
    categoria:  filtroCategoria,
    estado:     filtroEstado,
    cuadrante:  filtroCuadrante,
    fechaDesde: filtroDesde,
    fechaHasta: filtroHasta,
  }), [validated, filtroCategoria, filtroEstado, filtroCuadrante, filtroDesde, filtroHasta]);

  const hayFiltros = filtroDesde || filtroHasta || filtroCategoria || filtroEstado || filtroCuadrante;
  function limpiarFiltros() { setFiltroDesde(''); setFiltroHasta(''); setFiltroCategoria(''); setFiltroEstado(''); setFiltroCuadrante(''); }

  const periodoLabel = useMemo(() => {
    if (filtroDesde && filtroHasta) return `${filtroDesde} al ${filtroHasta}`;
    if (filtroDesde) return `Desde ${filtroDesde}`;
    if (filtroHasta) return `Hasta ${filtroHasta}`;
    return new Date().toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
  }, [filtroDesde, filtroHasta]);

  function toggleSelect(id) {
    setSelected(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  }
  function toggleAll() {
    setSelected(selected.size === filtrados.length ? new Set() : new Set(filtrados.map(i => i.id)));
  }

  const selectedIncidents = filtrados.filter(i => selected.has(i.id));
  const cuadrantesDisponibles = [...new Set(validated.map(i => i.quadrant).filter(Boolean))].sort();

  // ---- Exportar CSV ----
  function exportCSV() {
    const rows = toCSVRows(selectedIncidents);
    const csv  = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = `bugareport_incidentes_${Date.now()}.csv`;
    a.click(); URL.revokeObjectURL(url);
  }

  // ---- Generar PDF Oficial ----
  async function generatePDF() {
    if (selectedIncidents.length === 0) return;
    setGenerando(true);

    try {
      const doc         = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW       = 210;
      const pageH       = 297;
      const margin      = 18;
      const colW        = pageW - margin * 2;
      const numInforme  = generarNumeroInforme();
      const fechaGen    = new Date().toLocaleDateString('es-CO', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      const horaGen     = new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });

      // ════════════════════════════════════════
      // PAGINA 1 — PORTADA / ENCABEZADO OFICIAL
      // ════════════════════════════════════════

      // Banda superior gobierno
      doc.setFillColor(19, 26, 54);
      doc.rect(0, 0, pageW, 8, 'F');
      doc.setFillColor(91, 5, 16);
      doc.rect(0, 8, pageW, 4, 'F');

      // Logo alcaldia (si existe, se carga como img; si no, texto)
      let logoData = null;
      try {
        logoData = await toBase64('/assets/images/logo-alcaldia-buga.png');
      } catch { /* sin logo */ }

      if (logoData) {
        doc.addImage(logoData, 'PNG', margin, 16, 22, 22);
      }

      // Encabezado institucional
      const headerX = logoData ? margin + 26 : margin;
      doc.setTextColor(19, 26, 54);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text('REPUBLICA DE COLOMBIA', headerX, 22);
      doc.setFontSize(10);
      doc.text('ALCALDIA MUNICIPAL DE GUADALAJARA DE BUGA', headerX, 28);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(80, 80, 80);
      doc.text('Secretaria de Infraestructura y Servicios Publicos', headerX, 33);
      doc.text('NIT: 890.303.040-7  |  alcaldia@guadalajaradebuga-valle.gov.co', headerX, 38);
      doc.text('Calle 7 No. 13-33 Palacio Municipal  |  Tel: (602) 228-5050  |  Buga, Valle del Cauca', headerX, 43);

      // Linea divisora
      doc.setDrawColor(91, 5, 16);
      doc.setLineWidth(0.8);
      doc.line(margin, 48, pageW - margin, 48);

      // Logo BugaReport (derecha)
      let bugaLogoData = null;
      try {
        bugaLogoData = await toBase64('/assets/images/logo-buga-report.png');
      } catch { /* sin logo */ }
      if (bugaLogoData) {
        doc.addImage(bugaLogoData, 'PNG', pageW - margin - 22, 15, 20, 20);
      }

      // Titulo del informe
      doc.setFillColor(240, 244, 255);
      doc.rect(margin, 52, colW, 28, 'F');
      doc.setDrawColor(91, 5, 16);
      doc.setLineWidth(0.5);
      doc.rect(margin, 52, colW, 28, 'S');

      doc.setTextColor(91, 5, 16);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text('INFORME OFICIAL DE INCIDENTES URBANOS', margin + colW / 2, 62, { align: 'center' });
      doc.setFontSize(10);
      doc.setTextColor(19, 26, 54);
      doc.text('Sistema BugaReport — Plataforma de Reporte Ciudadano', margin + colW / 2, 69, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 100, 100);
      doc.text(`Periodo: ${periodoLabel}  |  Generado: ${fechaGen} a las ${horaGen}`, margin + colW / 2, 76, { align: 'center' });

      // Ficha tecnica del informe
      let y = 86;
      const fichaItems = [
        ['Numero de Informe:',      numInforme],
        ['Fecha de Generacion:',    `${fechaGen}`],
        ['Hora de Generacion:',     horaGen],
        ['Periodo Analizado:',      periodoLabel],
        ['Total Incidentes:',       String(selectedIncidents.length)],
        ['Dependencia Emisora:',    'Secretaria de Infraestructura y Servicios Publicos'],
        ['Municipio:',              'Guadalajara de Buga, Valle del Cauca, Colombia'],
        ['Departamento:',           'Valle del Cauca'],
        ['Contacto Institucional:', 'alcaldia@guadalajaradebuga-valle.gov.co'],
      ];

      doc.setFontSize(8.5);
      fichaItems.forEach(([label, value], idx) => {
        const bg = idx % 2 === 0 ? [248, 248, 252] : [255, 255, 255];
        doc.setFillColor(...bg);
        doc.rect(margin, y, colW, 6.5, 'F');
        doc.setTextColor(80, 80, 80);
        doc.setFont('helvetica', 'bold');
        doc.text(label, margin + 2, y + 4.5);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(19, 26, 54);
        doc.text(value, margin + 60, y + 4.5);
        doc.setDrawColor(230, 230, 235);
        doc.setLineWidth(0.1);
        doc.line(margin, y + 6.5, margin + colW, y + 6.5);
        y += 6.5;
      });

      // ---- Marco Legal ----
      y += 6;
      doc.setFillColor(19, 26, 54);
      doc.rect(margin, y, colW, 7, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text('FUNDAMENTO JURIDICO Y NORMATIVO', margin + 3, y + 5);
      y += 7;

      const leyes = [
        ['Ley 1757 de 2015',    'Estatuto de la participacion democratica y ciudadana. Ampara el derecho ciudadano a reportar fallas en servicios publicos y al uso de plataformas digitales de participacion.'],
        ['Ley 1437 de 2011',    'Codigo de Procedimiento Administrativo y de lo Contencioso Administrativo (CPACA). Regula la obligacion de las entidades de dar tramite a las solicitudes y PQR ciudadanas.'],
        ['Ley 594 de 2000',     'Ley General de Archivos. Establece la obligatoriedad de conservar los documentos publicos, incluidos los informes digitales con firma de responsable.'],
        ['Ley 1341 de 2009',    'Regula el uso de tecnologias de la informacion y las comunicaciones (TIC) en la gestion publica municipal.'],
        ['Ley 489 de 1998',     'Establece los principios de eficiencia, economía y celeridad de la funcion administrativa, aplicables al tramite de los reportes ciudadanos.'],
        ['Decreto 2150 de 1995','Supresion de tramites y procedimientos. Permite el uso de medios electronicos para el reporte y seguimiento de solicitudes ciudadanas ante entidades publicas.'],
        ['Ley 80 de 1993',      'Estatuto General de Contratacion. Los informes generados por BugaReport sirven como soporte para contratos de mantenimiento y obra publica.'],
        ['Acuerdo Municipal',   'El presente sistema opera bajo acuerdo del Concejo Municipal de Guadalajara de Buga para la gestion digital de incidentes urbanos.'],
      ];

      doc.setFontSize(7.5);
      leyes.forEach(([norma, desc], idx) => {
        if (y > pageH - 30) { doc.addPage(); y = 20; }
        const bg = idx % 2 === 0 ? [252, 252, 255] : [255, 255, 255];
        const textLines = doc.splitTextToSize(desc, colW - 44);
        const rowH = Math.max(8, textLines.length * 4 + 4);
        doc.setFillColor(...bg);
        doc.rect(margin, y, colW, rowH, 'F');
        doc.setTextColor(91, 5, 16);
        doc.setFont('helvetica', 'bold');
        doc.text(norma, margin + 2, y + 5);
        doc.setTextColor(60, 60, 60);
        doc.setFont('helvetica', 'normal');
        doc.text(textLines, margin + 44, y + 5);
        doc.setDrawColor(230, 230, 235);
        doc.setLineWidth(0.1);
        doc.line(margin, y + rowH, margin + colW, y + rowH);
        y += rowH;
      });

      // ════════════════════════════════════════
      // PAGINA 2+ — CUERPO DEL INFORME
      // ════════════════════════════════════════
      doc.addPage();

      // Encabezado paginas internas
      function encabezadoPagina(numPag) {
        doc.setFillColor(19, 26, 54);
        doc.rect(0, 0, pageW, 10, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.text('BugaReport — INFORME OFICIAL  |  Alcaldia Municipal de Guadalajara de Buga', margin, 7);
        doc.setFont('helvetica', 'normal');
        doc.text(`No. ${numInforme}  |  Pag. ${numPag}`, pageW - margin, 7, { align: 'right' });
        doc.setFillColor(91, 5, 16);
        doc.rect(0, 10, pageW, 1.5, 'F');
      }
      encabezadoPagina(2);
      y = 18;

      // Titulo seccion incidentes
      doc.setTextColor(91, 5, 16);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text(`RELACION DETALLADA DE INCIDENTES (${selectedIncidents.length})`, margin, y);
      y += 5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 100, 100);
      doc.text(`El presente informe comprende ${selectedIncidents.length} incidente(s) urbano(s) registrado(s) en la plataforma BugaReport durante el periodo ${periodoLabel}, con coordenadas GPS verificables, fotografia georreferenciada y estado de seguimiento actualizado al ${fechaGen}.`, margin, y, { maxWidth: colW });
      y += 10;

      // ---- Tabla de incidentes ----
      const cols = [
        { label: 'ID',         w: 20 },
        { label: 'Titulo',     w: 50 },
        { label: 'Categoria',  w: 28 },
        { label: 'Severidad',  w: 20 },
        { label: 'Estado',     w: 22 },
        { label: 'Cuadrante',  w: 20 },
        { label: 'GPS',        w: 30 },
        { label: 'Fecha',      w: 22 },
      ];
      const totalW = cols.reduce((s, c) => s + c.w, 0);

      doc.setFillColor(19, 26, 54);
      doc.rect(margin, y, totalW, 7, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(7);
      doc.setFont('helvetica', 'bold');
      let cx = margin;
      cols.forEach(col => { doc.text(col.label, cx + 2, y + 5); cx += col.w; });
      y += 7;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      selectedIncidents.forEach((inc, idx) => {
        if (y > 265) {
          doc.addPage();
          encabezadoPagina(doc.internal.getNumberOfPages());
          y = 18;
        }
        const bg = idx % 2 === 0 ? [255, 255, 255] : [248, 248, 252];
        doc.setFillColor(...bg);
        doc.rect(margin, y, totalW, 7, 'F');
        doc.setTextColor(19, 26, 54);

        const sevColor = { critico: [185, 28, 28], alta: [217, 119, 6], media: [29, 78, 216], baja: [21, 128, 61] };
        const sc = sevColor[inc.severity] || [100, 100, 100];

        const values = [
          incidentId(inc.id),
          (inc.title || '').substring(0, 26),
          CATEGORY_LABEL_MAP[inc.category] || inc.category || '',
          SEVERITY_LABEL_MAP[inc.severity] || inc.severity || '',
          STATUS_LABEL_MAP[inc.status] || inc.status || '',
          inc.quadrant || '—',
          `${inc.latitude?.toFixed(4) ?? '—'}, ${inc.longitude?.toFixed(4) ?? '—'}`,
          formatDate(inc.created_at),
        ];

        cx = margin;
        values.forEach((val, vi) => {
          if (vi === 3) doc.setTextColor(...sc);
          else doc.setTextColor(19, 26, 54);
          doc.text(String(val), cx + 2, y + 5);
          cx += cols[vi].w;
        });

        doc.setDrawColor(230, 230, 235);
        doc.setLineWidth(0.1);
        doc.line(margin, y + 7, margin + totalW, y + 7);
        y += 7;
      });

      // ════════════════════════════════════════
      // FICHAS DETALLADAS + FOTOS (opcional)
      // ════════════════════════════════════════
      for (const inc of selectedIncidents) {
        doc.addPage();
        encabezadoPagina(doc.internal.getNumberOfPages());
        y = 18;

        // Titulo ficha
        doc.setFillColor(240, 244, 255);
        doc.rect(margin, y, colW, 10, 'F');
        doc.setDrawColor(91, 5, 16);
        doc.setLineWidth(0.5);
        doc.rect(margin, y, colW, 10, 'S');
        doc.setTextColor(91, 5, 16);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.text(`FICHA DE INCIDENTE: ${incidentId(inc.id)}`, margin + 3, y + 7);
        y += 14;

        const sevColor2 = { critico: [185, 28, 28], alta: [217, 119, 6], media: [29, 78, 216], baja: [21, 128, 61] };
        const sc2 = sevColor2[inc.severity] || [100, 100, 100];

        const fichaDetalle = [
          ['Titulo:', inc.title || '—'],
          ['Descripcion:', inc.description || 'Sin descripcion registrada.'],
          ['Categoria:', CATEGORY_LABEL_MAP[inc.category] || inc.category || '—'],
          ['Severidad:', SEVERITY_LABEL_MAP[inc.severity] || inc.severity || '—'],
          ['Estado actual:', STATUS_LABEL_MAP[inc.status] || inc.status || '—'],
          ['Cuadrante asignado:', inc.quadrant || 'Sin asignar'],
          ['Direccion reportada:', inc.address || 'Sin direccion'],
          ['Coordenadas GPS:', `Lat ${inc.latitude?.toFixed(6) ?? '—'}, Lon ${inc.longitude?.toFixed(6) ?? '—'}`],
          ['Fecha de reporte:', formatDate(inc.created_at)],
          ['Ultima actualizacion:', formatDate(inc.updated_at)],
          ['Notas administrativas:', inc.admin_notes || 'Sin notas administrativas.'],
        ];

        doc.setFontSize(8);
        fichaDetalle.forEach(([label, value], idx) => {
          if (y > 250) { doc.addPage(); encabezadoPagina(doc.internal.getNumberOfPages()); y = 18; }
          const bg3 = idx % 2 === 0 ? [248, 248, 252] : [255, 255, 255];
          const textLines = doc.splitTextToSize(String(value), colW - 50);
          const rowH = Math.max(7, textLines.length * 4 + 3);
          doc.setFillColor(...bg3);
          doc.rect(margin, y, colW, rowH, 'F');
          doc.setFont('helvetica', 'bold');
          doc.setTextColor(80, 80, 80);
          doc.text(label, margin + 2, y + 5);
          doc.setFont('helvetica', 'normal');
          if (label === 'Severidad:') doc.setTextColor(...sc2);
          else doc.setTextColor(19, 26, 54);
          doc.text(textLines, margin + 50, y + 5);
          doc.setDrawColor(230, 230, 235);
          doc.setLineWidth(0.1);
          doc.line(margin, y + rowH, margin + colW, y + rowH);
          y += rowH;
        });

        // Foto del incidente
        if (incluyeImagenes && inc.photo_url) {
          y += 5;
          if (y > 220) { doc.addPage(); encabezadoPagina(doc.internal.getNumberOfPages()); y = 18; }
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.5);
          doc.setTextColor(19, 26, 54);
          doc.text('EVIDENCIA FOTOGRAFICA', margin, y);
          y += 4;
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7);
          doc.setTextColor(100, 100, 100);
          doc.text(`Fotografia georreferenciada capturada por el ciudadano reportante en campo. Fecha: ${formatDate(inc.created_at)}`, margin, y, { maxWidth: colW });
          y += 5;

          const imgData = await toBase64(inc.photo_url);
          if (imgData) {
            const maxW = colW;
            const maxH = 80;
            try {
              doc.addImage(imgData, 'JPEG', margin, y, maxW, maxH);
              doc.setDrawColor(200, 200, 200);
              doc.setLineWidth(0.3);
              doc.rect(margin, y, maxW, maxH, 'S');
              y += maxH + 4;
              doc.setFontSize(6.5);
              doc.setTextColor(140, 140, 140);
              doc.text(`Fuente: BugaReport | URL origen: ${inc.photo_url.substring(0, 80)}`, margin, y);
              y += 5;
            } catch { /* si falla la imagen, omitir */ }
          } else {
            doc.setFontSize(7);
            doc.setTextColor(185, 28, 28);
            doc.text('[No fue posible cargar la imagen por politicas CORS del servidor de origen]', margin, y);
            y += 6;
          }
        }
      }

      // ════════════════════════════════════════
      // PAGINA FINAL — FIRMAS Y CERTIFICACION
      // ════════════════════════════════════════
      doc.addPage();
      encabezadoPagina(doc.internal.getNumberOfPages());
      y = 25;

      doc.setFillColor(240, 244, 255);
      doc.rect(margin, y, colW, 12, 'F');
      doc.setDrawColor(91, 5, 16);
      doc.setLineWidth(0.5);
      doc.rect(margin, y, colW, 12, 'S');
      doc.setTextColor(91, 5, 16);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('CERTIFICACION Y FIRMAS RESPONSABLES', margin + colW / 2, y + 8, { align: 'center' });
      y += 18;

      doc.setTextColor(60, 60, 60);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      const certText = `El presente informe, identificado con el numero ${numInforme}, ha sido generado de manera automatica a traves de la plataforma digital BugaReport de la Alcaldia Municipal de Guadalajara de Buga, el dia ${fechaGen} a las ${horaGen}. Los datos consignados corresponden a registros oficiales validados por el sistema y por los funcionarios responsables de cada dependencia. Este documento tiene validez juridica en el marco de la Ley 1437 de 2011 (CPACA) y la Ley 1757 de 2015, y puede ser utilizado como soporte ante organismos de control, contratistas, medios de comunicacion y ciudadania en general.`;
      const certLines = doc.splitTextToSize(certText, colW);
      doc.text(certLines, margin, y);
      y += certLines.length * 4.5 + 12;

      // Firmas
      const firmas = [
        { cargo: 'Secretario(a) de Infraestructura y Servicios Publicos', nombre: '_________________________________' },
        { cargo: 'Responsable de Sistemas de Informacion', nombre: '_________________________________' },
        { cargo: 'Revisado y Aprobado por', nombre: '_________________________________' },
      ];

      const firmaW = (colW - 20) / 3;
      firmas.forEach((firma, idx) => {
        const fx = margin + idx * (firmaW + 10);
        doc.setDrawColor(100, 100, 100);
        doc.setLineWidth(0.5);
        doc.line(fx, y + 20, fx + firmaW, y + 20);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(19, 26, 54);
        const cargoLines = doc.splitTextToSize(firma.cargo, firmaW);
        doc.text(cargoLines, fx, y + 24);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(80, 80, 80);
        doc.text('Firma y Sello', fx, y + 24 + cargoLines.length * 4);
      });

      y += 55;

      // Lugar y fecha
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(19, 26, 54);
      doc.text('Lugar y Fecha de Expedicion:', margin, y);
      doc.setFont('helvetica', 'normal');
      doc.text(`Guadalajara de Buga, Valle del Cauca, Colombia — ${fechaGen}`, margin + 56, y);
      y += 8;

      // Sello de autenticidad
      doc.setFillColor(248, 252, 248);
      doc.setDrawColor(21, 128, 61);
      doc.setLineWidth(0.5);
      doc.rect(margin, y, colW, 20, 'FD');
      doc.setTextColor(21, 128, 61);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text('DOCUMENTO OFICIAL — ALCALDIA MUNICIPAL DE GUADALAJARA DE BUGA', margin + colW / 2, y + 7, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text(`Informe No. ${numInforme} | BugaReport Civic Console v1.0 | NIT Alcaldia: 890.303.040-7`, margin + colW / 2, y + 13, { align: 'center' });
      doc.setFontSize(7);
      doc.setTextColor(80, 80, 80);
      doc.text('Para verificar la autenticidad de este documento comuniquese al correo: alcaldia@guadalajaradebuga-valle.gov.co', margin + colW / 2, y + 18, { align: 'center' });
      y += 25;

      // Banda pie de pagina final
      doc.setFillColor(19, 26, 54);
      doc.rect(0, pageH - 10, pageW, 10, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.text('Alcaldia Municipal de Guadalajara de Buga  |  Secretaria de Infraestructura y Servicios Publicos  |  bugareport.gov.co', pageW / 2, pageH - 4.5, { align: 'center' });

      // Numeracion todas las paginas
      const totalPags = doc.internal.getNumberOfPages();
      for (let p = 2; p <= totalPags; p++) {
        doc.setPage(p);
        doc.setFillColor(19, 26, 54);
        doc.rect(0, pageH - 7, pageW, 7, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        doc.text(`Informe No. ${numInforme}  |  Alcaldia Municipal de Guadalajara de Buga  |  Pagina ${p} de ${totalPags}`, pageW / 2, pageH - 2.5, { align: 'center' });
      }

      doc.save(`BugaReport_Informe_Oficial_${numInforme}.pdf`);
    } finally {
      setGenerando(false);
    }
  }

  return (
    <>
      <div className="page-sub-header">
        <div className="page-heading">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h1>Coleccion de Evidencias y Generacion de Informes</h1>
            <span style={{ background: 'var(--color-success-lighter)', color: 'var(--color-success)', padding: '3px 10px', borderRadius: 'var(--radius-pill)', fontSize: '0.6875rem', fontWeight: 600 }}>
              Validez Juridica
            </span>
          </div>
          <div className="page-heading-sub">
            Genera informes oficiales con soporte legal, coordenadas GPS, fotografia y firmas — para emision ante entidades y organismos de control
          </div>
        </div>
        <div className="page-actions" style={{ gap: 8 }}>
          {/* Toggle imagenes */}
          <label style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer', fontSize: '0.78rem', color: 'var(--color-text-muted)', userSelect: 'none' }}>
            <div
              onClick={() => setIncluyeImagenes(p => !p)}
              style={{ width: 34, height: 18, borderRadius: 10, background: incluyeImagenes ? 'var(--color-success)' : 'var(--color-border)', position: 'relative', transition: 'background 200ms', cursor: 'pointer', flexShrink: 0 }}
            >
              <div style={{ position: 'absolute', top: 2, left: incluyeImagenes ? 16 : 2, width: 14, height: 14, borderRadius: '50%', background: '#fff', transition: 'left 200ms', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
            </div>
            Incluir fotos
          </label>
          <button className="btn btn-outline" onClick={exportCSV} disabled={selected.size === 0}>
            <IconDownload size={13} />
            Exportar CSV
          </button>
          <button className="btn btn-primary" onClick={generatePDF} disabled={selected.size === 0 || generando} style={{ gap: 6 }}>
            <IconDownload size={13} />
            {generando ? 'Generando PDF...' : 'Generar Informe PDF Oficial'}
          </button>
        </div>
      </div>

      <div className="page-content" style={{ flex: 1 }}>
        {/* Info legal rapida */}
        <div style={{ marginBottom: 12, padding: '10px 14px', background: 'rgba(21,128,61,0.06)', border: '1px solid rgba(21,128,61,0.2)', borderRadius: 'var(--radius-md)', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <IconAlert size={13} style={{ color: '#15803D', marginTop: 2, flexShrink: 0 }} />
          <div style={{ fontSize: '0.72rem', color: '#166534', lineHeight: 1.6 }}>
            El PDF generado incluye: encabezado institucional, numero de informe unico, marco legal (Ley 1757/2015, CPACA, Ley 594/2000), ficha detallada por incidente, coordenadas GPS, fotografia georreferenciada (si activa), y pagina de firmas con sello de autenticidad. Formato Arial 12 equivalente — apto para emision oficial ante organismos de control y contratistas.
          </div>
        </div>

        {/* Filtros */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14, padding: '10px 14px', background: 'var(--bg-header)', border: '1px solid var(--border-soft)', borderRadius: 'var(--radius-md)' }}>
          <IconFilter size={13} style={{ color: 'var(--color-text-muted)' }} />
          <input type="date" value={filtroDesde} onChange={e => setFiltroDesde(e.target.value)} className="select-filter" title="Fecha desde" style={{ fontSize: '0.8rem' }} />
          <input type="date" value={filtroHasta} onChange={e => setFiltroHasta(e.target.value)} className="select-filter" title="Fecha hasta" style={{ fontSize: '0.8rem' }} />
          <select className="select-filter" value={filtroCategoria} onChange={e => setFiltroCategoria(e.target.value)}>
            <option value="">Todas las categorias</option>
            {Object.entries(CATEGORY_LABEL_MAP).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select className="select-filter" value={filtroEstado} onChange={e => setFiltroEstado(e.target.value)}>
            <option value="">Todos los estados</option>
            <option value="en_proceso">En proceso</option>
            <option value="resuelto">Resuelto</option>
          </select>
          <select className="select-filter" value={filtroCuadrante} onChange={e => setFiltroCuadrante(e.target.value)}>
            <option value="">Todos los cuadrantes</option>
            {cuadrantesDisponibles.map(q => <option key={q} value={q}>{q}</option>)}
          </select>
          {hayFiltros && <button className="btn btn-ghost" onClick={limpiarFiltros} style={{ fontSize: '0.75rem', padding: '5px 10px' }}>Limpiar</button>}
          <span style={{ marginLeft: 'auto', fontSize: '0.6875rem', color: 'var(--color-text-muted)' }}>
            {filtrados.length} de {validated.length} validados
          </span>
        </div>

        <div className="evidence-layout">
          {/* Panel lista */}
          <div className="evidence-list-panel">
            <div className="evidence-list-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <div
                  className={`evidence-checkbox${selected.size === filtrados.length && filtrados.length > 0 ? ' checked' : ''}`}
                  onClick={toggleAll}
                  style={{ cursor: 'pointer' }}
                >
                  {selected.size === filtrados.length && filtrados.length > 0 && <IconCheck size={11} style={{ color: 'white' }} />}
                </div>
                <span style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--color-navy)' }}>
                  Reportes seleccionados ({selected.size})
                </span>
              </div>
              <span style={{ fontSize: '0.6875rem', color: 'var(--color-primary)', fontWeight: 600 }}>{periodoLabel}</span>
            </div>

            <div className="evidence-list-filter">
              <span style={{ color: 'var(--color-text-muted)', fontSize: '0.75rem' }}>Filtro: Validados para Despacho</span>
              <span style={{ color: 'var(--color-primary)', fontWeight: 600, fontSize: '0.75rem' }}>{selected.size}/{filtrados.length} seleccionados</span>
            </div>

            <div className="evidence-list-body">
              {filtrados.length === 0 && (
                <div className="empty-state">
                  <IconCamera size={24} className="empty-state-icon" />
                  <div className="empty-state-title">Sin incidentes validados</div>
                  <div className="empty-state-sub">Valida reportes desde la seccion Incidentes o ajusta los filtros</div>
                </div>
              )}
              {filtrados.map(inc => (
                <div
                  key={inc.id}
                  className={`evidence-card${selected.has(inc.id) ? ' selected' : ''}`}
                  onClick={() => toggleSelect(inc.id)}
                >
                  <div className={`evidence-checkbox${selected.has(inc.id) ? ' checked' : ''}`} style={{ marginTop: 0, flexShrink: 0 }}>
                    {selected.has(inc.id) && <IconCheck size={11} style={{ color: 'white' }} />}
                  </div>
                  <div style={{ position: 'relative', flexShrink: 0 }}>
                    {inc.photo_url
                      ? <img src={inc.photo_url} alt="" className="evidence-thumb" />
                      : <div className="evidence-thumb-placeholder"><IconCamera size={18} style={{ color: 'var(--color-text-muted)', opacity: 0.4 }} /></div>
                    }
                    <div style={{ position: 'absolute', top: 2, left: 2, background: SEVERITY_COLOR[inc.severity] || 'var(--color-primary)', color: 'white', padding: '1px 5px', borderRadius: 3, fontSize: '0.5rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                      {inc.severity?.toUpperCase()}
                    </div>
                  </div>
                  <div className="evidence-info">
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span className="evidence-rep">{incidentId(inc.id)}</span>
                      <span style={{ fontSize: '0.625rem', color: 'var(--color-text-muted)' }}>{formatDate(inc.created_at)}</span>
                    </div>
                    <div className="evidence-title">{inc.title}</div>
                    <div className="evidence-loc"><IconLocation size={9} />{inc.quadrant || '—'} · {inc.address?.split(',')[0] || '—'}</div>
                    <div className="evidence-gps">GPS: {inc.latitude?.toFixed(4)}, {inc.longitude?.toFixed(4)}</div>
                    <div style={{ marginTop: 4 }}><StatusBadge status={inc.status} /></div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Panel preview */}
          <div className="report-preview-panel">
            <div className="card-header" style={{ borderRadius: 'var(--radius-lg) var(--radius-lg) 0 0' }}>
              <div>
                <div className="card-title">Vista previa del informe oficial</div>
                <div className="card-subtitle">
                  {selected.size > 0 ? `${selected.size} incidente${selected.size > 1 ? 's' : ''} incluido${selected.size > 1 ? 's' : ''}` : 'Selecciona incidentes para previsualizar'}
                </div>
              </div>
            </div>

            <div style={{ flex: 1, overflow: 'auto', padding: 24 }}>
              {selected.size === 0 ? (
                <div className="empty-state" style={{ paddingTop: 60 }}>
                  <IconDownload size={32} className="empty-state-icon" />
                  <div className="empty-state-title">Informe vacio</div>
                  <div className="empty-state-sub">Selecciona incidentes validados para generar el informe PDF oficial</div>
                </div>
              ) : (
                <div>
                  {/* Simulacion encabezado institucional */}
                  <div style={{ border: '2px solid #131a36', borderRadius: 10, overflow: 'hidden', marginBottom: 18 }}>
                    <div style={{ background: '#131a36', padding: '8px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ color: '#fff', fontFamily: 'Montserrat,sans-serif', fontWeight: 700, fontSize: '0.75rem', letterSpacing: '0.05em' }}>REPUBLICA DE COLOMBIA</div>
                      <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.65rem' }}>BugaReport</div>
                    </div>
                    <div style={{ background: '#5B0510', height: 3 }} />
                    <div style={{ padding: '12px 16px', background: '#f8faff' }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                        <img src="/assets/images/logo-alcaldia-buga.png" alt="" style={{ width: 36, height: 36, objectFit: 'contain', flexShrink: 0 }} onError={e => { e.target.style.display = 'none'; }} />
                        <div>
                          <div style={{ fontFamily: 'Montserrat,sans-serif', fontWeight: 700, fontSize: '0.82rem', color: '#131a36' }}>ALCALDIA MUNICIPAL DE GUADALAJARA DE BUGA</div>
                          <div style={{ fontSize: '0.68rem', color: '#5B0510', fontWeight: 600 }}>Secretaria de Infraestructura y Servicios Publicos</div>
                          <div style={{ fontSize: '0.63rem', color: '#6b7280', marginTop: 2 }}>NIT 890.303.040-7  |  alcaldia@guadalajaradebuga-valle.gov.co  |  Tel: (602) 228-5050</div>
                          <div style={{ fontSize: '0.63rem', color: '#6b7280' }}>Calle 7 No. 13-33 Palacio Municipal, Guadalajara de Buga, Valle del Cauca, Colombia</div>
                        </div>
                        <img src="/assets/images/logo-buga-report.png" alt="" style={{ width: 32, height: 32, objectFit: 'contain', marginLeft: 'auto', flexShrink: 0 }} onError={e => { e.target.style.display = 'none'; }} />
                      </div>
                    </div>
                  </div>

                  {/* Titulo informe */}
                  <div style={{ textAlign: 'center', marginBottom: 16, padding: '12px 0', border: '1px solid var(--color-border)', borderRadius: 8, background: 'rgba(91,5,16,0.03)' }}>
                    <div style={{ fontFamily: 'Montserrat,sans-serif', fontWeight: 700, fontSize: '0.95rem', color: '#5B0510', letterSpacing: '0.03em' }}>INFORME OFICIAL DE INCIDENTES URBANOS</div>
                    <div style={{ fontSize: '0.72rem', color: '#6b7280', marginTop: 4 }}>Sistema BugaReport — Periodo: {periodoLabel}</div>
                    <div style={{ fontSize: '0.68rem', color: '#9ca3af', marginTop: 2 }}>Generado: {new Date().toLocaleDateString('es-CO', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</div>
                  </div>

                  {/* Resumen */}
                  <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
                    {[
                      { label: 'Incidentes', val: selected.size },
                      { label: 'Periodo', val: periodoLabel },
                      { label: 'Validez', val: 'Juridica Municipal' },
                      { label: 'Fotos', val: incluyeImagenes ? 'Incluidas' : 'Omitidas' },
                    ].map(({ label, val }) => (
                      <div key={label} style={{ flex: 1, minWidth: 80, background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '8px 12px' }}>
                        <div style={{ fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--color-text-muted)' }}>{label}</div>
                        <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--color-navy)', marginTop: 2 }}>{val}</div>
                      </div>
                    ))}
                  </div>

                  {/* Marco legal preview */}
                  <div style={{ marginBottom: 16, padding: '10px 12px', background: 'rgba(19,26,54,0.04)', borderRadius: 8, border: '1px solid rgba(19,26,54,0.1)' }}>
                    <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#131a36', marginBottom: 6 }}>Fundamento Juridico</div>
                    {['Ley 1757/2015 (Participacion ciudadana)', 'Ley 1437/2011 CPACA', 'Ley 594/2000 (Archivo General)', 'Decreto 2150/1995'].map(l => (
                      <div key={l} style={{ fontSize: '0.68rem', color: '#6b7280', display: 'flex', gap: 5, alignItems: 'center', marginBottom: 3 }}>
                        <div style={{ width: 4, height: 4, borderRadius: '50%', background: '#5B0510', flexShrink: 0 }} />
                        {l}
                      </div>
                    ))}
                  </div>

                  {/* Lista incidentes */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {selectedIncidents.map((inc, idx) => (
                      <div key={inc.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '10px 12px', background: 'var(--bg-header)', border: '1px solid var(--border-soft)', borderRadius: 'var(--radius-md)' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.75rem', color: 'var(--color-text-muted)', minWidth: 20 }}>{idx + 1}.</span>
                        {inc.photo_url && incluyeImagenes && (
                          <img src={inc.photo_url} alt="" style={{ width: 48, height: 36, objectFit: 'cover', borderRadius: 4, flexShrink: 0 }} />
                        )}
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                            <span style={{ fontFamily: 'JetBrains Mono,monospace', fontWeight: 700, fontSize: '0.75rem', color: 'var(--color-primary)' }}>{incidentId(inc.id)}</span>
                            <CategoryBadge category={inc.category} />
                            <SeverityBadge severity={inc.severity} />
                          </div>
                          <div style={{ fontWeight: 600, fontSize: '0.8125rem', color: 'var(--color-navy)', marginBottom: 3 }}>{inc.title}</div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--color-text-muted)', marginBottom: 3 }}>{inc.description?.substring(0, 100)}{inc.description?.length > 100 ? '...' : ''}</div>
                          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '0.6875rem', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: 3 }}>
                              <IconLocation size={9} />{inc.quadrant} · {inc.address?.split(',')[0]}
                            </span>
                            <span style={{ fontSize: '0.625rem', color: 'var(--color-text-muted)', fontFamily: 'JetBrains Mono,monospace' }}>
                              {inc.latitude?.toFixed(5)}, {inc.longitude?.toFixed(5)}
                            </span>
                          </div>
                        </div>
                        <StatusBadge status={inc.status} />
                      </div>
                    ))}
                  </div>

                  {/* Preview firma */}
                  <div style={{ marginTop: 20, padding: '14px 16px', border: '1px solid var(--color-border)', borderRadius: 8, background: 'var(--color-bg-card)' }}>
                    <div style={{ fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--color-text-muted)', marginBottom: 10 }}>Pagina de firmas (incluida en el PDF)</div>
                    <div style={{ display: 'flex', gap: 16 }}>
                      {['Secretario(a) de Infraestructura', 'Responsable de Sistemas', 'Revisado y Aprobado por'].map(f => (
                        <div key={f} style={{ flex: 1 }}>
                          <div style={{ borderBottom: '1.5px solid var(--color-text-muted)', marginBottom: 5, height: 24 }} />
                          <div style={{ fontSize: '0.63rem', color: 'var(--color-text-muted)', textAlign: 'center' }}>{f}</div>
                          <div style={{ fontSize: '0.6rem', color: 'var(--color-text-muted)', textAlign: 'center', marginTop: 2 }}>Firma y Sello</div>
                        </div>
                      ))}
                    </div>
                    <div style={{ marginTop: 10, fontSize: '0.65rem', color: 'var(--color-text-muted)', textAlign: 'center' }}>
                      Guadalajara de Buga, Valle del Cauca — {new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
