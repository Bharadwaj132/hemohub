import { ChevronDown, HeartHandshake, Tent, UserPlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { isDonorUser } from '../utils/roles';

interface DonateMenuProps {
  variant?: 'nav' | 'button';
  className?: string;
}

const DONATE_PATHS = new Set(['/donor', '/camps', '/register-donor']);

/**
 * Accessible "Donate" header dropdown unifying all donor-facing pages:
 * Donor Hub, Blood Donation Camps (e-RaktKosh schedule), and Become a Donor.
 */
export function DonateMenu({ variant = 'nav', className = '' }: DonateMenuProps) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const isDonor = isDonorUser(user);
  const showDonorHub = !user || isDonor;
  const showBecomeDonor = !isDonor;
  const isRouteActive = DONATE_PATHS.has(location.pathname);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const triggerClass =
    variant === 'nav'
      ? `hh-nav-link hh-dropdown-trigger ${isRouteActive ? 'active' : ''} ${className}`.trim()
      : `hh-btn hh-btn-dark hh-dropdown-trigger ${className}`.trim();

  return (
    <div ref={rootRef} className="hh-dropdown">
      <button
        type="button"
        className={triggerClass}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <HeartHandshake size={16} />
        <span>{t('nav.donate')}</span>
        <ChevronDown
          size={14}
          style={{
            transform: open ? 'rotate(180deg)' : undefined,
            transition: 'transform 150ms ease',
          }}
        />
      </button>

      {open && (
        <div
          className="hh-dropdown-menu"
          role="menu"
          aria-label={t('nav.donateMenuLabel')}
        >
          {showDonorHub && (
            <NavLink
              to="/donor"
              role="menuitem"
              className={({ isActive }) => `hh-dropdown-item ${isActive ? 'active' : ''}`}
              onClick={() => setOpen(false)}
            >
              <HeartHandshake size={16} className="hh-dropdown-icon" />
              <span>
                <strong>{t('nav.donor')}</strong>
                <small>{t('nav.donorHubDesc')}</small>
              </span>
            </NavLink>
          )}

          <NavLink
            to="/camps"
            role="menuitem"
            className={({ isActive }) => `hh-dropdown-item ${isActive ? 'active' : ''}`}
            onClick={() => setOpen(false)}
          >
            <Tent size={16} className="hh-dropdown-icon" />
            <span>
              <strong>{t('nav.camps')}</strong>
              <small>{t('nav.campsDesc')}</small>
            </span>
          </NavLink>

          {showBecomeDonor && (
            <NavLink
              to="/register-donor"
              role="menuitem"
              className={({ isActive }) => `hh-dropdown-item ${isActive ? 'active' : ''}`}
              onClick={() => setOpen(false)}
            >
              <UserPlus size={16} className="hh-dropdown-icon" />
              <span>
                <strong>{t('nav.becomeDonor')}</strong>
                <small>{t('nav.becomeDonorDesc')}</small>
              </span>
            </NavLink>
          )}
        </div>
      )}
    </div>
  );
}
