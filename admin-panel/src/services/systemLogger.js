// services/systemLogger.js
// HU5: registro de errores del panel admin. Nunca guarda contrasenas, tokens ni datos personales.
import { supabase, isSupabaseConfigured } from '../config/supabase.js';

const LOCAL_KEY = 'br_s3_system_logs';
const MAX_LOCAL = 500;
const SENSITIVE_KEY = /pass|pwd|token|secret|key|authorization|cookie|email|correo|phone|celular|telefono|cedula|nombre/i;

// Enmascara JWT, correos y numeros largos dentro de textos libres
function scrubText(s) {
  return String(s ?? '')
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[jwt]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/\b\d{7,}\b/g, '[num]')
    .slice(0, 500);
}

export function sanitizeMeta(meta, depth = 0) {
  if (meta == null || depth > 2) return {};
  const out = {};
  for (const [k, v] of Object.entries(meta)) {
    if (SENSITIVE_KEY.test(k)) continue;
    out[k] = typeof v === 'object' && v !== null ? sanitizeMeta(v, depth + 1) : (typeof v === 'string' ? scrubText(v) : v);
  }
  return out;
}

const listeners = new Set();
export function onLog(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function getLocalLogs() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) || []; } catch { return []; }
}
export function clearLocalLogs() { localStorage.removeItem(LOCAL_KEY); }

export async function logEvent({ component = 'admin', operation = 'general', level = 'error', message = '', meta = {} }) {
  const entry = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    created_at: new Date().toISOString(),
    source: 'admin',
    component, operation, level,
    message: scrubText(message),
    meta: sanitizeMeta(meta),
  };
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify([entry, ...getLocalLogs()].slice(0, MAX_LOCAL)));
  } catch { /* ignore */ }
  listeners.forEach(fn => { try { fn(entry); } catch { /* ignore */ } });

  if (isSupabaseConfigured && supabase && level !== 'info') {
    try {
      const { id, ...row } = entry;
      await supabase.from('system_logs').insert(row);
    } catch { /* tabla ausente o sin red: queda el registro local */ }
  }
  return entry;
}

let installed = false;
export function installGlobalErrorHandlers() {
  if (installed) return;
  installed = true;
  window.addEventListener('error', e => {
    logEvent({ component: 'ui', operation: 'render', message: e.message, meta: { file: (e.filename || '').split('/').pop(), line: e.lineno } });
  });
  window.addEventListener('unhandledrejection', e => {
    logEvent({ component: 'ui', operation: 'promise', message: e.reason?.message || String(e.reason) });
  });
}
