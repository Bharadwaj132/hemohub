import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Droplets,
  HeartHandshake,
  Lock,
  MapPin,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { BLOOD_GROUPS, type BloodCamp, type BloodGroup } from '../api/types';

export function LandingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+');
  const [area, setArea] = useState('Kondapur');

  const campsQuery = useQuery({
    queryKey: ['camps'],
    queryFn: () => apiFetch<{ camps: BloodCamp[] }>('/camps'),
  });

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams({ bloodGroup, area: area.trim() || 'Kondapur' });
    navigate(`/search?${params.toString()}`);
  };

  return (
    <div className="hh-stack" style={{ gap: 24 }}>
      <section className="hh-hero">
        <div className="hh-grid-2" style={{ alignItems: 'center', gap: 24 }}>
          <div className="hh-stack" style={{ gap: 14 }}>
            <div>
              <span className="hh-badge hh-badge-danger">
                <Droplets size={14} /> {t('landing.badge')}
              </span>
            </div>
            <h1 style={{ margin: 0, fontSize: 'clamp(1.65rem, 3.2vw, 2.35rem)', lineHeight: 1.2 }}>
              {t('landing.title')}
            </h1>
            <p className="hh-muted" style={{ margin: 0, fontSize: '1.02rem' }}>
              {t('landing.subtitle')}
            </p>
            <div className="hh-row" style={{ flexWrap: 'wrap', paddingTop: 6 }}>
              <Link to="/search" className="hh-btn hh-btn-primary">
                <Search size={18} /> {t('landing.ctaSearch')}
              </Link>
              <Link to="/donor" className="hh-btn hh-btn-secondary">
                <HeartHandshake size={18} /> {t('landing.ctaDonor')}
              </Link>
            </div>
          </div>

          <form onSubmit={handleQuickSearch} className="hh-card" style={{ padding: 22 }}>
            <h2 style={{ margin: '0 0 14px', fontSize: '1.15rem' }}>{t('landing.quickSearchTitle')}</h2>
            <div className="hh-stack">
              <div>
                <span className="hh-label">{t('search.bloodGroup')}</span>
                <div className="hh-chips">
                  {BLOOD_GROUPS.map((bg) => (
                    <button
                      key={bg}
                      type="button"
                      className={`hh-chip ${bloodGroup === bg ? 'selected' : ''}`}
                      onClick={() => setBloodGroup(bg)}
                    >
                      {bg}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="hh-label" htmlFor="landing-area">
                  Location / Area
                </label>
                <input
                  id="landing-area"
                  type="text"
                  className="hh-input"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  placeholder="e.g. Kondapur, Ameerpet, Indiranagar"
                />
              </div>

              <button type="submit" className="hh-btn hh-btn-primary" style={{ width: '100%' }}>
                {t('search.searchBtn')} <ArrowRight size={18} />
              </button>
            </div>
          </form>
        </div>
      </section>

      <section className="hh-grid-3">
        <div className="hh-card">
          <div className="hh-row" style={{ marginBottom: 8 }}>
            <MapPin size={20} color="var(--hh-primary)" />
            <strong>1. Search Blood Banks + Donors</strong>
          </div>
          <p className="hh-muted" style={{ margin: 0, fontSize: '0.92rem' }}>
            Search by GPS nearby or enter any area manually (e.g., Kondapur from Ameerpet) to see ranked blood banks and eligible donors.
          </p>
        </div>

        <div className="hh-card">
          <div className="hh-row" style={{ marginBottom: 8 }}>
            <Lock size={20} color="var(--hh-tertiary)" />
            <strong>2. Consent-Locked Privacy</strong>
          </div>
          <p className="hh-muted" style={{ margin: 0, fontSize: '0.92rem' }}>
            Blood bank numbers are public, while individual donor contacts stay hidden until the donor approves a specific seeker&apos;s request.
          </p>
        </div>

        <div className="hh-card">
          <div className="hh-row" style={{ marginBottom: 8 }}>
            <ShieldCheck size={20} color="var(--hh-success)" />
            <strong>3. 90-Day Safety Cooldown</strong>
          </div>
          <p className="hh-muted" style={{ margin: 0, fontSize: '0.92rem' }}>
            Donors who donated within the last 3 months are automatically protected and excluded from search recommendations.
          </p>
        </div>
      </section>

      <section className="hh-card">
        <h2 style={{ margin: '0 0 14px', fontSize: '1.2rem' }}>{t('landing.compareTitle')}</h2>
        <div className="hh-table-wrap">
          <table className="hh-table">
            <thead>
              <tr>
                <th>{t('landing.compareColFeature')}</th>
                <th>{t('landing.compareColOld')}</th>
                <th>{t('landing.compareColNew')}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Blood Bank Stock + Distance Ranking</strong></td>
                <td><CheckCircle2 size={16} color="var(--hh-success)" /> Partial city listing</td>
                <td><CheckCircle2 size={16} color="var(--hh-success)" /> Unified distance-ranked stock &amp; public contacts</td>
              </tr>
              <tr>
                <td><strong>Individual Donor Discovery</strong></td>
                <td><XCircle size={16} color="var(--hh-danger)" /> Broken / inactive signup</td>
                <td><CheckCircle2 size={16} color="var(--hh-success)" /> Active donor pool with 90-day cooldown protection</td>
              </tr>
              <tr>
                <td><strong>Donor Phone Privacy</strong></td>
                <td><XCircle size={16} color="var(--hh-danger)" /> Not supported</td>
                <td><CheckCircle2 size={16} color="var(--hh-success)" /> Hidden until per-seeker consent approval + in-app chat</td>
              </tr>
              <tr>
                <td><strong>Regional Languages</strong></td>
                <td><XCircle size={16} color="var(--hh-danger)" /> English / Hindi only</td>
                <td><CheckCircle2 size={16} color="var(--hh-success)" /> English, తెలుగు, हिन्दी, ಕನ್ನಡ + area auto-suggest</td>
              </tr>
              <tr>
                <td><strong>Multi-Org Admin &amp; QR Check-In</strong></td>
                <td><XCircle size={16} color="var(--hh-danger)" /> Single-portal manual entry</td>
                <td><CheckCircle2 size={16} color="var(--hh-success)" /> 1 admin manages multiple blood banks + QR donation pass</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {(campsQuery.data?.camps?.length ?? 0) > 0 && (
        <section className="hh-stack">
          <h2 style={{ margin: 0, fontSize: '1.2rem' }}>{t('landing.campsTitle')}</h2>
          <div className="hh-grid-3">
            {campsQuery.data!.camps.map((camp) => (
              <div key={camp.id} className="hh-card">
                <div className="hh-row" style={{ marginBottom: 6 }}>
                  <Calendar size={17} color="var(--hh-primary)" />
                  <strong>{camp.title}</strong>
                </div>
                <div className="hh-muted" style={{ fontSize: '0.86rem', marginBottom: 6 }}>
                  {camp.organization_name} · {camp.locality}, {camp.city}
                </div>
                <p style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>{camp.description}</p>
                <div className="hh-muted" style={{ fontSize: '0.8rem' }}>
                  {new Date(camp.starts_at).toLocaleDateString()} · {camp.address}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
