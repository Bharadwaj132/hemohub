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
  Menu,
  Plus,
  Search,
  ShieldCheck,
  Tent,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { usePwa } from '../context/usePwa';
import { SUPPORTED_LANGUAGES, type LanguageCode } from '../i18n';
import {
  isDonorUser,
  isOrgAdminUser,
  isSeekerUser,
  isSuperAdminUser,
} from '../utils/roles';
import { AnnouncementTicker } from './AnnouncementTicker';
import { DonateMenu } from './DonateMenu';
import { NotificationDrawer } from './NotificationDrawer';

export function Layout({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const { user, signOut, liveBanner, dismissBanner, savePreferredLanguage } = useAuth();
  const { isOffline, canInstall, triggerInstall } = usePwa();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const isOrgAdmin = isOrgAdminUser(user);
  const isSuperAdmin = isSuperAdminUser(user);
  const isDonor = isDonorUser(user);
  const showDonorNav = !user || isDonor;
  const showBecomeDonor = !isDonor;
  const showSeekerNav = !user || isSeekerUser(user);
  const activeLang = (i18n.language || 'en').split('-')[0] as LanguageCode;

  function handleLanguageChange(next: LanguageCode) {
    savePreferredLanguage(next);
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div className="hh-sticky-top">
        {isOffline && (
          <div className="hh-offline-bar" role="status">
            <WifiOff size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            {t('app.offlineBanner')}
          </div>
        )}

        <AnnouncementTicker />

        <header className="hh-header">
        <div className="hh-container hh-header-inner">
          <NavLink to="/" className="hh-brand">
            <span className="hh-brand-badge" aria-hidden="true">
              <Droplets size={20} />
            </span>
            <span className="hh-brand-text">{t('app.name')}</span>
          </NavLink>

          <nav className="hh-nav-links" aria-label={t('nav.mainNavLabel')}>
            <NavLink to="/" end className={({ isActive }) => `hh-nav-link ${isActive ? 'active' : ''}`}>
              <Home size={16} /> {t('nav.home')}
            </NavLink>
            <NavLink to="/search" className={({ isActive }) => `hh-nav-link ${isActive ? 'active' : ''}`}>
              <Search size={16} /> {t('nav.search')}
            </NavLink>
            <DonateMenu variant="nav" />
            {showSeekerNav && (
              <NavLink to="/requests" className={({ isActive }) => `hh-nav-link ${isActive ? 'active' : ''}`}>
                <ClipboardCheck size={16} /> {t('nav.requests')}
              </NavLink>
            )}
            {showSeekerNav && (
              <NavLink to="/request/new" className="hh-btn hh-btn-sm hh-btn-primary" style={{ marginLeft: 6 }}>
                <Plus size={15} /> {t('nav.requestBlood')}
              </NavLink>
            )}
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
              {t('nav.languageLabel')}
            </label>
            <select
              id="lang-select"
              aria-label={t('nav.languageLabel')}
              className="hh-select"
              style={{ width: 'auto', minHeight: 36, padding: '4px 8px', fontSize: '0.84rem' }}
              value={activeLang}
              onChange={(e) => handleLanguageChange(e.target.value as LanguageCode)}
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeName}
                </option>
              ))}
            </select>

            {canInstall && (
              <button
                type="button"
                className="hh-btn hh-btn-sm hh-btn-soft hh-header-install"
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
                className="hh-btn hh-btn-sm hh-btn-secondary hh-auth-btn"
                onClick={() => {
                  signOut();
                  navigate('/');
                }}
              >
                <LogOut size={15} /> <span>{t('nav.signOut')}</span>
              </button>
            ) : (
              <NavLink to="/login" className="hh-btn hh-btn-sm hh-btn-primary hh-auth-btn">
                <LogIn size={15} /> <span>{t('nav.signIn')}</span>
              </NavLink>
            )}

            <button
              type="button"
              className="hh-icon-btn hh-menu-toggle"
              onClick={() => setMenuOpen(true)}
              aria-label={t('nav.menu')}
              aria-expanded={menuOpen}
              title={t('nav.menu')}
            >
              <Menu size={18} />
            </button>
          </div>
        </div>
      </header>
      </div>

      <main className="hh-container hh-main" style={{ flex: 1, width: "100%" }}>
        {liveBanner && (
          <div className="hh-alert hh-alert-success hh-between" style={{ marginBottom: 16 }}>
            <span>
              <strong>{t('app.liveAlertLabel')}</strong> {liveBanner}
            </span>
            <button type="button" className="hh-btn hh-btn-sm hh-btn-secondary" onClick={dismissBanner}>
              {t('common.dismiss')}
            </button>
          </div>
        )}
        {children}
      </main>

      <footer className="hh-footer">
        <div className="hh-container hh-footer-inner">
          <div>
            <div className="hh-footer-tag">
              <span className="hh-slide-mark">{t('app.footerKindness')}</span>
              <span className="hh-slide-script">{t('app.footerScript')}</span>
            </div>
            {canInstall && (
              <button type="button" className="hh-btn hh-btn-dark" onClick={() => void triggerInstall()}>
                <Download size={15} /> {t('app.installAppFooter')}
              </button>
            )}
          </div>
          <div className="hh-footer-links">
            <NavLink to="/search">{t('nav.search')}</NavLink>
            {showBecomeDonor && <NavLink to="/register-donor">{t('nav.becomeDonor')}</NavLink>}
            <NavLink to="/request/new">{t('nav.requestBlood')}</NavLink>
            <NavLink to="/terms">{t('nav.terms')}</NavLink>
            <NavLink to="/privacy">{t('nav.privacy')}</NavLink>
          </div>
        </div>
        <div className="hh-container hh-footer-copy">
          {t('app.footerCopyright', { year: new Date().getFullYear() })}
        </div>
      </footer>

      <nav className="hh-bottom-nav" aria-label={t('nav.mobileNavLabel')}>
        <NavLink to="/" end className={({ isActive }) => `hh-bottom-item ${isActive ? 'active' : ''}`}>
          <Home size={18} />
          <span>{t('nav.home')}</span>
        </NavLink>
        <NavLink to="/search" className={({ isActive }) => `hh-bottom-item ${isActive ? 'active' : ''}`}>
          <Search size={18} />
          <span>{t('nav.search')}</span>
        </NavLink>
        {showSeekerNav && (
          <NavLink to="/request/new" className="hh-bottom-fab" aria-label={t('nav.requestBlood')}>
            <span>
              <Plus size={26} />
            </span>
            <span>{t('nav.requestShort')}</span>
          </NavLink>
        )}
        {showDonorNav && (
          <NavLink to="/donor" className={({ isActive }) => `hh-bottom-item ${isActive ? 'active' : ''}`}>
            <HeartHandshake size={18} />
            <span>{t('nav.donor')}</span>
          </NavLink>
        )}
        {showSeekerNav && (
          <NavLink to="/requests" className={({ isActive }) => `hh-bottom-item ${isActive ? 'active' : ''}`}>
            <ClipboardCheck size={18} />
            <span>{t('nav.requests')}</span>
          </NavLink>
        )}
      </nav>

      {menuOpen && (
        <div className="hh-drawer-backdrop" onClick={() => setMenuOpen(false)}>
          <aside
            className="hh-drawer hh-nav-drawer"
            aria-label={t('nav.mainNavLabel')}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="hh-between">
              <div className="hh-brand">
                <span className="hh-brand-badge" aria-hidden="true">
                  <Droplets size={18} />
                </span>
                <span>{t('app.name')}</span>
              </div>
              <button
                type="button"
                className="hh-icon-btn"
                onClick={() => setMenuOpen(false)}
                aria-label={t('common.close')}
              >
                <X size={18} />
              </button>
            </div>

            <nav className="hh-mobile-nav-list" aria-label={t('nav.mobileNavLabel')}>
              <NavLink to="/" end className={({ isActive }) => `hh-mobile-nav-link ${isActive ? 'active' : ''}`}>
                <Home size={18} /> {t('nav.home')}
              </NavLink>
              <NavLink to="/search" className={({ isActive }) => `hh-mobile-nav-link ${isActive ? 'active' : ''}`}>
                <Search size={18} /> {t('nav.search')}
              </NavLink>
              <div className="hh-mobile-nav-group">{t('nav.donate')}</div>
              {showDonorNav && (
                <NavLink to="/donor" className={({ isActive }) => `hh-mobile-nav-link ${isActive ? 'active' : ''}`}>
                  <HeartHandshake size={18} /> {t('nav.donor')}
                </NavLink>
              )}
              <NavLink to="/camps" className={({ isActive }) => `hh-mobile-nav-link ${isActive ? 'active' : ''}`}>
                <Tent size={18} /> {t('nav.camps')}
              </NavLink>
              {showBecomeDonor && (
                <NavLink to="/register-donor" className={({ isActive }) => `hh-mobile-nav-link ${isActive ? 'active' : ''}`}>
                  <HeartHandshake size={18} /> {t('nav.becomeDonor')}
                </NavLink>
              )}
              {showSeekerNav && (
                <NavLink to="/requests" className={({ isActive }) => `hh-mobile-nav-link ${isActive ? 'active' : ''}`}>
                  <ClipboardCheck size={18} /> {t('nav.requests')}
                </NavLink>
              )}
              {showSeekerNav && (
                <NavLink to="/request/new" className="hh-btn hh-btn-primary" style={{ justifyContent: 'flex-start' }}>
                  <Plus size={18} /> {t('nav.requestBlood')}
                </NavLink>
              )}
              {isOrgAdmin && (
                <NavLink to="/org" className={({ isActive }) => `hh-mobile-nav-link ${isActive ? 'active' : ''}`}>
                  <Building2 size={18} /> {t('nav.orgPortal')}
                </NavLink>
              )}
              {isSuperAdmin && (
                <NavLink to="/admin" className={({ isActive }) => `hh-mobile-nav-link ${isActive ? 'active' : ''}`}>
                  <ShieldCheck size={18} /> {t('nav.superAdmin')}
                </NavLink>
              )}
            </nav>

            {canInstall && (
              <button
                type="button"
                className="hh-btn hh-btn-dark"
                onClick={() => {
                  setMenuOpen(false);
                  void triggerInstall();
                }}
              >
                <Download size={16} /> {t('app.installPwa')}
              </button>
            )}

            <div className="hh-mobile-nav-footer">
              <NavLink to="/terms">{t('nav.terms')}</NavLink>
              <NavLink to="/privacy">{t('nav.privacy')}</NavLink>
            </div>
          </aside>
        </div>
      )}

      <NotificationDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </div>
  );
}
