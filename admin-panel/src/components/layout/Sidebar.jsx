import { NavLink, useNavigate } from 'react-router-dom';
import {
  IconDashboard, IconMap, IconList, IconChart,
  IconReport, IconLogout, IconSettings, IconLocation, IconSquad,
  IconCamera, IconBell, IconClock, IconAlert, IconTrend, IconRefresh, IconSend, IconValidate
} from '../ui/Icons.jsx';

const NAV_ITEMS = [
  { to: '/',          label: 'Dashboard',     Icon: IconDashboard },
  { to: '/mapa',      label: 'Mapa en vivo',  Icon: IconMap },
  { to: '/incidentes',label: 'Incidentes',    Icon: IconList,   badge: null },
  { to: '/metricas',  label: 'Métricas',      Icon: IconChart },
  { to: '/informes',  label: 'Informes',      Icon: IconReport },
  { to: '/cuadrantes',label: 'Cuadrantes',    Icon: IconLocation },
  { to: '/personal',  label: 'Personal',      Icon: IconSquad },
];

const NAV_SPRINT3 = [
  { label: 'Gestion ciudadana', items: [
    { to: '/solicitudes',  label: 'Solicitudes',      Icon: IconSend },
    { to: '/reaperturas',  label: 'Reaperturas',      Icon: IconRefresh },
    { to: '/satisfaccion', label: 'Satisfaccion',     Icon: IconTrend },
  ]},
  { label: 'Comunicacion', items: [
    { to: '/comunicados',    label: 'Comunicados',    Icon: IconBell },
    { to: '/intervenciones', label: 'Intervenciones', Icon: IconClock },
  ]},
  { label: 'Inteligencia', items: [
    { to: '/deteccion-ia', label: 'Deteccion IA',     Icon: IconCamera },
  ]},
  { label: 'Plataforma', items: [
    { to: '/monitoreo',    label: 'Monitoreo',        Icon: IconAlert },
    { to: '/respaldos',    label: 'Respaldos',        Icon: IconValidate },
  ]},
];

export default function Sidebar({ onLogout, incidentCount }) {
  const navigate = useNavigate();

  function handleLogout() {
    onLogout();
    navigate('/login');
  }

  return (
    <aside className="sidebar">
      {/* Brand — solo logo, sin texto */}
      <div className="sidebar-brand">
        <img
          src="/assets/images/logo-buga-report.png"
          alt="BugaReport"
          className="sidebar-logo-only"
        />
      </div>

      {/* Navegación */}
      <div className="sidebar-section-label">Principal</div>
      <nav className="sidebar-nav">
        {NAV_ITEMS.map(({ to, label, Icon, badge }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
          >
            <Icon size={16} className="nav-item-icon" />
            <span>{label}</span>
            {label === 'Incidentes' && incidentCount > 0 && (
              <span className="nav-badge">{incidentCount > 99 ? '99+' : incidentCount}</span>
            )}
          </NavLink>
        ))}

        {NAV_SPRINT3.map(group => (
          <div key={group.label}>
            <div className="sidebar-section-label" style={{ marginTop: 16 }}>{group.label}</div>
            {group.items.map(({ to, label, Icon }) => (
              <NavLink key={to} to={to} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
                <Icon size={16} className="nav-item-icon" />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        ))}

        <div className="sidebar-section-label" style={{ marginTop: 16 }}>Sistema</div>

        <NavLink
          to="/configuracion"
          className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
        >
          <IconSettings size={16} className="nav-item-icon" />
          <span>Configuración</span>
        </NavLink>
      </nav>

      {/* Footer / usuario */}
      <div className="sidebar-footer">
        <div className="sidebar-user" onClick={handleLogout} role="button" title="Cerrar sesión">
          <div className="sidebar-avatar">AG</div>
          <div className="sidebar-user-info">
            <div className="sidebar-user-name">A. González</div>
            <div className="sidebar-user-role">Admin · Cerrar sesión</div>
          </div>
          <IconLogout size={14} style={{ color: 'rgba(255,255,255,0.3)', flexShrink: 0 }} />
        </div>
      </div>
    </aside>
  );
}
