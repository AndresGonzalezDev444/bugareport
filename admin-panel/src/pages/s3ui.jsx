// pages/s3ui.jsx - piezas de UI compartidas por las paginas del Sprint 3
import { IconX } from '../components/ui/Icons.jsx';

export const inputStyle = {
  width: '100%', boxSizing: 'border-box', padding: '8px 12px', fontSize: '0.875rem',
  border: '1px solid var(--border-medium)', borderRadius: 'var(--radius-sm)',
  background: '#fff', color: 'var(--color-text-dark)', outline: 'none', fontFamily: 'Inter, sans-serif',
};

const labelStyle = {
  display: 'block', fontSize: '0.6875rem', fontWeight: 700, color: 'var(--color-text-muted)',
  textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6,
};

export function Field({ label, children }) {
  return (
    <div>
      <label style={labelStyle}>{label}</label>
      {children}
    </div>
  );
}

export function SourceTag({ source }) {
  const remoto = source === 'remote';
  return (
    <span style={{ fontSize: '0.75rem', color: remoto ? 'var(--color-success-mid)' : 'var(--color-text-muted)' }}>
      {remoto ? 'Origen: Supabase' : 'Origen: local (ejecutar migración)'}
    </span>
  );
}

export function Modal({ title, onClose, children, footer, width = 520 }) {
  return (
    <>
      <div className="drawer-overlay" onClick={onClose} style={{ zIndex: 900 }} />
      <div style={{
        position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
        width, maxWidth: '94vw', maxHeight: '90vh', overflowY: 'auto', background: '#fff',
        borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-medium)',
        boxShadow: '0 16px 48px rgba(0,0,0,0.22)', zIndex: 1000, padding: 28,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <div style={{ fontFamily: 'Montserrat, sans-serif', fontWeight: 700, fontSize: '1rem', color: 'var(--color-navy)' }}>{title}</div>
          <button className="btn btn-ghost btn-icon" onClick={onClose}><IconX size={14} /></button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>{children}</div>
        {footer && <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 22 }}>{footer}</div>}
      </div>
    </>
  );
}

export const fmtFecha = (v) => (v ? new Date(v).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }) : '-');

// ISO -> valor para <input type="datetime-local">
export function toLocalInput(v) {
  const d = v ? new Date(v) : new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export const fromLocalInput = (s) => (s ? new Date(s).toISOString() : null);

export const QUADRANTS = Array.from({ length: 14 }, (_, i) => `Q-${String(i + 1).padStart(2, '0')}`);

export function Cargando() {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
      <span className="loading-spinner" />
    </div>
  );
}

export function Vacio({ children }) {
  return <div className="empty-state" style={{ padding: 40, textAlign: 'center', color: 'var(--color-text-muted)' }}>{children}</div>;
}
