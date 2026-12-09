// services/dataStore.js
// Acceso uniforme a tablas del Sprint 3: Supabase primero, localStorage como respaldo.
// Mismo patron que useHistory/useStaff: si la tabla no existe (migracion no ejecutada)
// el panel sigue funcionando en modo local y la UI puede mostrar el origen de los datos.

import { supabase, isSupabaseConfigured } from '../config/supabase.js';

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `loc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

function readLocal(key) {
  try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; }
}
function writeLocal(key, rows) {
  try { localStorage.setItem(key, JSON.stringify(rows)); } catch { /* cuota llena: se ignora */ }
}

export function createStore(table, localKey, { orderBy = 'created_at', ascending = false } = {}) {
  const state = { source: isSupabaseConfigured ? 'remote' : 'local' };
  const key = `br_s3_${localKey}`;

  async function remote(fn) {
    if (!isSupabaseConfigured || !supabase) return null;
    try {
      const { data, error } = await fn(supabase.from(table));
      if (error) throw error;
      state.source = 'remote';
      return { data };
    } catch {
      state.source = 'local';
      return null;
    }
  }

  return {
    get source() { return state.source; },

    async list() {
      const r = await remote(q => q.select('*').order(orderBy, { ascending }).limit(500));
      if (r) return r.data || [];
      const rows = readLocal(key);
      return rows.sort((a, b) => (ascending ? 1 : -1) * String(a[orderBy] ?? '').localeCompare(String(b[orderBy] ?? '')));
    },

    async insert(row) {
      const r = await remote(q => q.insert(row).select().single());
      if (r) return r.data;
      const now = new Date().toISOString();
      const nuevo = { id: uid(), created_at: now, ...row };
      writeLocal(key, [nuevo, ...readLocal(key)]);
      return nuevo;
    },

    async update(id, patch) {
      const r = await remote(q => q.update(patch).eq('id', id).select().single());
      if (r) return r.data;
      let out = null;
      writeLocal(key, readLocal(key).map(x => (x.id === id ? (out = { ...x, ...patch }) : x)));
      return out;
    },

    async remove(id) {
      const r = await remote(q => q.delete().eq('id', id));
      if (!r) writeLocal(key, readLocal(key).filter(x => x.id !== id));
      return true;
    },
  };
}
