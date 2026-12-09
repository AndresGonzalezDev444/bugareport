// hooks/useStore.js
// Envoltorio React de un store de dataStore.js: { rows, loading, source, reload, add, edit, del }
import { useState, useEffect, useCallback, useRef } from 'react';

export function useStore(store) {
  const ref = useRef(store);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [source, setSource] = useState('local');

  const reload = useCallback(async () => {
    setLoading(true);
    const data = await ref.current.list();
    setRows(data);
    setSource(ref.current.source);
    setLoading(false);
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const add = useCallback(async (row) => { const r = await ref.current.insert(row); await reload(); return r; }, [reload]);
  const edit = useCallback(async (id, patch) => { const r = await ref.current.update(id, patch); await reload(); return r; }, [reload]);
  const del = useCallback(async (id) => { await ref.current.remove(id); await reload(); }, [reload]);

  return { rows, loading, source, reload, add, edit, del };
}
