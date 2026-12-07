import {
  Bell,
  Building2,
  ClipboardCheck,
  Download,
  Droplets,
  HeartHandshake,
  Home,
  LogIn,
  LogOut,
  Search,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { usePwa } from '../context/usePwa';
import { setAppLanguage, SUPPORTED_LANGUAGES, type LanguageCode } from '../i18n';
import { NotificationDrawer } from './NotificationDrawer';

export function Layout({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const { user, signOut, liveBanner, dismissBanner } = useAuth();
  const { isOffline, canInstall, triggerInstall } = usePwa();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const navigate = useNavigate();

  const isOrgAdmin = Boolean(
    user && (user.roles.includes('ORG_ADMIN') || (user.organizations?.length ?? 0) > 0),
  );
  const isSuperAdmin = Boolean(user?.roles.includes('SUPER_ADMIN'));

  return (
    <div>
      {isOffline && (
        <div className="hh-offline-bar" role="status">
          <WifiOff size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
          {t('app.offlineBanner')}
        </div>
      )}

      <header className="hh-header">
        <div className="hh-container hh-header-inner">
          <NavLink to="/" className="hh-brand">
            <span className="hh-brand-badge" aria-hidden="true">
              <Droplets size={20} />
            </span>
            <span>{t('app.name')}</span>
          </NavLink>

          <nav className="hh-nav-links" aria-label="Main navigation">
            <NavLink to="/" end className={({ isActive }) => `hh-nav-link ${isActive ? 'active' : ''}`}>
              <Home size={16} /> {t('nav.home')}
            </NavLink>
            <NavLink to="/search" className={({ isActive }) => `hh-nav-link ${isActive ? 'active' : ''}`}>
              <Search size={16} /> {t('nav.search')}
            </NavLink>
            <NavLink to="/donor" className={({ isActive }) => `hh-nav-link ${isActive ? 'active' : ''}`}>
              <HeartHandshake size={16} /> {t('nav.donor')}
            </NavLink>
            <NavLink to="/requests" className={({ isActive }) => `hh-nav-link ${isActive ? 'active' : ''}`}>
              <ClipboardCheck size={16} /> {t('nav.requests')}
            </NavLink>
            {isOrgAdmin && (
              <NavLink to="/org" className={({ isActive }) => `hh-nav-link ${isActive ? 'active' : ''}`}>
                <Building2 size={16} /> {t('nav.orgPortal')}
              </NavLink>
            )}
            {isSuperAdmin && (
              <NavLink to="/admin" className={({ isActive }) => `hh-nav-link ${isActive ? 'active' : ''}`}>
                <ShieldCheck size={16} /> {t('nav.superAdmin')}
              </NavLink>
            )}
          </nav>

          <div className="hh-header-actions">
            <label className="sr-only" htmlFor="lang-select">
              Language
            </label>
            <select
              id="lang-select"
              aria-label="Language switcher"
              className="hh-select"
              style={{ width: 'auto', minHeight: 38, padding: '4px 8px', fontSize: '0.85rem' }}
              value={i18n.language}
              onChange={(e) => setAppLanguage(e.target.value as LanguageCode)}
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label} · {l.nativeName}
                </option>
              ))}
            </select>

            {canInstall && (
              <button
                type="button"
                className="hh-btn hh-btn-sm hh-btn-soft"
                onClick={() => void triggerInstall()}
              >
                <Download size={15} /> {t('app.installPwa')}
              </button>
            )}

            <button
              type="button"
              className="hh-icon-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label={t('nav.alerts')}
              title={t('nav.alerts')}
            >
              <Bell size={18} />
              {(user?.unreadNotifications ?? 0) > 0 && (
                <span className="hh-dot-badge">{user!.unreadNotifications}</span>
              )}
            </button>

            {user ? (
              <button
                type="button"
                className="hh-btn hh-btn-sm hh-btn-secondary"
                onClick={() => {
                  signOut();
                  navigate('/');
                }}
              >
                <LogOut size={15} /> {t('nav.signOut')}
              </button>
            ) : (
              <NavLink to="/login" className="hh-btn hh-btn-sm hh-btn-primary">
                <LogIn size={15} /> {t('nav.signIn')}
              </NavLink>
            )}
          </div>
        </div>
      </header>

      <main className="hh-container hh-main">
        {liveBanner && (
          <div className="hh-alert hh-alert-success hh-between" style={{ marginBottom: 16 }}>
            <span>
              <strong>Live Alert:</strong> {liveBanner}
            </span>
            <button type="button" className="hh-btn hh-btn-sm hh-btn-secondary" onClick={dismissBanner}>
              Dismiss
            </button>
          </div>
        )}
        {children}
      </main>

      <nav className="hh-bottom-nav" aria-label="Mobile navigation">
        <NavLink to="/" end className={({ isActive }) => `hh-bottom-item ${isActive ? 'active' : ''}`}>
          <Home size={18} />
          <span>{t('nav.home')}</span>
        </NavLink>
        <NavLink to="/search" className={({ isActive }) => `hh-bottom-item ${isActive ? 'active' : ''}`}>
          <Search size={18} />
          <span>{t('nav.search')}</span>
        </NavLink>
        <NavLink to="/donor" className={({ isActive }) => `hh-bottom-item ${isActive ? 'active' : ''}`}>
          <HeartHandshake size={18} />
          <span>{t('nav.donor')}</span>
        </NavLink>
        <NavLink to="/requests" className={({ isActive }) => `hh-bottom-item ${isActive ? 'active' : ''}`}>
          <ClipboardCheck size={18} />
          <span>{t('nav.requests')}</span>
        </NavLink>
        {isOrgAdmin && (
          <NavLink to="/org" className={({ isActive }) => `hh-bottom-item ${isActive ? 'active' : ''}`}>
            <Building2 size={18} />
            <span>Org</span>
          </NavLink>
        )}
      </nav>

      <NotificationDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </div>
  );
}
