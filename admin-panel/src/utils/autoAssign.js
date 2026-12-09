// utils/autoAssign.js
// HU2 - Motor de asignacion automatica e inteligente de incidentes
// Evalua categoria, cuadrante, reglas configurables, disponibilidad y carga de trabajo actual.

import { CATEGORY_LABELS } from './statusHelpers.js';

const RULES_KEY = 'br_s3_assign_rules';

export const DEFAULT_RULES = [
  {
    id: 'rule-hueco',
    category: 'hueco_via',
    entity: 'Secretaria de Obras Publicas e Infraestructura',
    specialties: ['Vias y Pavimento', 'Bacheo y Reparacion', 'Equipo Pesado'],
    quadrants: [], // vacio = aplica a todos los cuadrantes
    maxLoad: 6,
    enabled: true,
  },
  {
    id: 'rule-servicios',
    category: 'servicios_publicos',
    entity: 'Aguas de Buga / Servicios Publicos',
    specialties: ['Servicios Publicos', 'Acueducto y Alcantarillado', 'Redes Electricas'],
    quadrants: [],
    maxLoad: 6,
    enabled: true,
  },
  {
    id: 'rule-aseo',
    category: 'aseo_parques',
    entity: 'Direccion de Aseo Urbano y Parques',
    specialties: ['Aseo Urbano y Parques'],
    quadrants: [],
    maxLoad: 6,
    enabled: true,
  },
  {
    id: 'rule-comunitario',
    category: 'comunitario',
    entity: 'Secretaria de Gobierno y Convivencia',
    specialties: ['Control Comunitario', 'Atencion Ciudadana', 'Logistica y Despacho'],
    quadrants: [],
    maxLoad: 6,
    enabled: true,
  },
];

export function loadAssignRules() {
  try {
    const raw = JSON.parse(localStorage.getItem(RULES_KEY));
    return Array.isArray(raw) && raw.length > 0 ? raw : DEFAULT_RULES;
  } catch {
    return DEFAULT_RULES;
  }
}

export function saveAssignRules(rules) {
  try { localStorage.setItem(RULES_KEY, JSON.stringify(rules)); } catch { /* ignore */ }
}

export function computeStaffLoad(assignments = {}) {
  const counts = {};
  Object.values(assignments || {}).forEach(list => {
    (list || []).forEach(a => {
      counts[a.staffId] = (counts[a.staffId] || 0) + 1;
    });
  });
  return counts;
}

/**
 * Propone el mejor responsable disponible para un incidente dado.
 * Devuelve { staff, entity, workload, alternatives, justification, rule } o null si no hay personal activo.
 */
export function suggestAssignment(incident, staff = [], assignments = {}, rules = loadAssignRules()) {
  if (!incident) return null;
  const already = new Set((assignments[incident.id] || []).map(a => a.staffId));
  const disponibles = (staff || []).filter(s => s.activo !== false && !already.has(s.id));
  if (disponibles.length === 0) return null;

  const loads = computeStaffLoad(assignments);
  const quad = incident.quadrant || 'Sin asignar';

  // Buscar regla que coincida con categoria y (opcionalmente) cuadrante
  const catRules = (rules || DEFAULT_RULES).filter(r => r.enabled !== false && r.category === incident.category);
  const rule =
    catRules.find(r => r.quadrants?.length > 0 && r.quadrants.includes(quad)) ||
    catRules.find(r => !r.quadrants || r.quadrants.length === 0) ||
    catRules[0] ||
    { entity: 'Coordinacion Operativa Municipal', specialties: [], maxLoad: 6 };

  const scored = disponibles.map(m => {
    const load = loads[m.id] || 0;
    const specMatch = (rule.specialties || []).some(sp =>
      (m.especialidad || '').toLowerCase().includes(sp.toLowerCase())
    );
    const overCap = load >= (rule.maxLoad || 6);
    const score = (specMatch ? 50 : 0) - load * 8 - (overCap ? 30 : 0);
    return { miembro: m, load, specMatch, overCap, score };
  }).sort((a, b) => b.score - a.score || a.load - b.load);

  const best = scored[0];
  const catLabel = CATEGORY_LABELS[incident.category] || incident.category || 'General';
  const motivoSpec = best.specMatch
    ? `especialidad "${best.miembro.especialidad}" coincide con ${catLabel}`
    : `disponible para apoyo en ${catLabel}`;
  const motivoCarga = best.load === 0
    ? 'sin carga activa (0 reportes)'
    : `menor carga actual (${best.load} reporte${best.load > 1 ? 's' : ''})`;
  const justification = `Asignacion sugerida para ${rule.entity} (${quad}): ${best.miembro.nombre} (${best.miembro.cargo}) — ${motivoSpec}, ${motivoCarga}.`;

  return {
    staff: best.miembro,
    entity: rule.entity,
    workload: best.load,
    specMatch: best.specMatch,
    alternatives: scored.slice(1, 4),
    justification,
    rule,
  };
}
