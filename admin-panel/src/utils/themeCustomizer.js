// utils/themeCustomizer.js
// Personalizacion opcional de colores y tipografia del panel admin.
// Cuando esta en los valores predeterminados no inyecta ningun CSS: el tema original queda intacto.

const STORAGE_KEY = 'br_appearance';
const STYLE_ID    = 'br-custom-theme';

export const DEFAULT_APPEARANCE = {
  preset:     'buga',
  primary:    '#5B0510',
  secondary:  '#131A36',
  bgMain:     '#FAF7F2',
  fontFamily: 'default',
  fontSize:   16,
};

export const THEME_PRESETS = [
  { id: 'buga',    name: 'BugaReport (Predeterminado)', primary: '#5B0510', secondary: '#131A36', bgMain: '#FAF7F2' },
  { id: 'azul',    name: 'Azul Institucional',          primary: '#1D4ED8', secondary: '#0F172A', bgMain: '#F8FAFC' },
  { id: 'verde',   name: 'Verde Civico',                primary: '#15803D', secondary: '#064E3B', bgMain: '#F5FAF7' },
  { id: 'pizarra', name: 'Pizarra Minimalista',         primary: '#334155', secondary: '#0F172A', bgMain: '#F8FAFC' },
  { id: 'ocre',    name: 'Terracota Calido',            primary: '#B45309', secondary: '#292524', bgMain: '#FAF8F5' },
];

export const FONT_OPTIONS = [
  { id: 'default', label: 'Predeterminada (Montserrat + Inter)', body: null, heading: null },
  { id: 'system',  label: 'Sistema (Segoe UI / Sans)',           body: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif", heading: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" },
  { id: 'serif',   label: 'Editorial (Georgia Serif)',           body: "Georgia, 'Times New Roman', serif", heading: "Georgia, 'Times New Roman', serif" },
  { id: 'mono',    label: 'Tecnica (JetBrains Mono)',            body: "'JetBrains Mono', monospace", heading: "'JetBrains Mono', monospace" },
];

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return [91, 5, 16];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shade(hex, factor) {
  const [r, g, b] = hexToRgb(hex);
  const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
  const mix = c => factor < 0 ? clamp(c * (1 + factor)) : clamp(c + (255 - c) * factor);
  return '#' + [mix(r), mix(g), mix(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

export function isDefaultAppearance(cfg) {
  return (
    cfg.primary.toLowerCase()   === DEFAULT_APPEARANCE.primary.toLowerCase() &&
    cfg.secondary.toLowerCase() === DEFAULT_APPEARANCE.secondary.toLowerCase() &&
    cfg.bgMain.toLowerCase()    === DEFAULT_APPEARANCE.bgMain.toLowerCase() &&
    cfg.fontFamily              === DEFAULT_APPEARANCE.fontFamily &&
    Number(cfg.fontSize)        === DEFAULT_APPEARANCE.fontSize
  );
}

export function loadAppearance() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return raw ? { ...DEFAULT_APPEARANCE, ...raw } : { ...DEFAULT_APPEARANCE };
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

export function saveAppearance(cfg) {
  const merged = { ...DEFAULT_APPEARANCE, ...cfg };
  try {
    if (isDefaultAppearance(merged)) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch { /* ignore */ }
  applyAppearance(merged);
  return merged;
}

export function resetAppearance() {
  return saveAppearance(DEFAULT_APPEARANCE);
}

export function applyAppearance(cfg = loadAppearance()) {
  let tag = document.getElementById(STYLE_ID);

  if (isDefaultAppearance(cfg)) {
    if (tag) tag.remove();
    return;
  }

  if (!tag) {
    tag = document.createElement('style');
    tag.id = STYLE_ID;
    document.head.appendChild(tag);
  }

  const [pr, pg, pb] = hexToRgb(cfg.primary);
  const rules = [];

  // Colores: se aplican en modo claro; en modo oscuro solo acento primario/sidebar para no romper contraste
  const colorsChanged =
    cfg.primary.toLowerCase()   !== DEFAULT_APPEARANCE.primary.toLowerCase() ||
    cfg.secondary.toLowerCase() !== DEFAULT_APPEARANCE.secondary.toLowerCase() ||
    cfg.bgMain.toLowerCase()    !== DEFAULT_APPEARANCE.bgMain.toLowerCase();

  if (colorsChanged) {
    rules.push(`:root:not([data-theme="dark"]) {
      --color-primary: ${cfg.primary};
      --color-primary-dark: ${shade(cfg.primary, -0.28)};
      --color-primary-muted: ${shade(cfg.primary, 0.16)};
      --color-primary-light: rgba(${pr}, ${pg}, ${pb}, 0.12);
      --color-primary-ghost: rgba(${pr}, ${pg}, ${pb}, 0.08);
      --color-navy: ${cfg.secondary};
      --color-navy-mid: ${shade(cfg.secondary, 0.12)};
      --color-text-dark: ${cfg.secondary};
      --bg-sidebar: ${cfg.secondary};
      --bg-sidebar-active: rgba(${pr}, ${pg}, ${pb}, 0.28);
      --bg-main: ${cfg.bgMain};
    }`);
    rules.push(`[data-theme="dark"] {
      --color-primary-dark: ${shade(cfg.primary, 0.15)};
      --bg-sidebar: ${shade(cfg.secondary, -0.35)};
      --bg-sidebar-active: rgba(${pr}, ${pg}, ${pb}, 0.35);
    }`);
  }

  const size = Math.max(13, Math.min(20, Number(cfg.fontSize) || 16));
  if (size !== 16) {
    rules.push(`html { font-size: ${size}px !important; }`);
  }

  const fontOpt = FONT_OPTIONS.find(f => f.id === cfg.fontFamily);
  if (fontOpt && fontOpt.body) {
    rules.push(`body, button, input, select, textarea { font-family: ${fontOpt.body} !important; }`);
    rules.push(`h1, h2, h3, h4, .card-title, .kpi-value { font-family: ${fontOpt.heading} !important; }`);
  }

  tag.textContent = rules.join('\n');
}

export function initAppearance() {
  applyAppearance(loadAppearance());
}
