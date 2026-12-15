import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Building2,
  CalendarClock,
  ChevronDown,
  ClipboardList,
  Clock,
  Download,
  HandHeart,
  HeartHandshake,
  Lock,
  MapPin,
  MapPinned,
  Navigation,
  Phone,
  Radio,
  Search,
  ShieldCheck,
  Tent,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { type BloodCamp, type CampsResponse, type FeedItem } from '../api/types';
import { DonateMenu } from '../components/DonateMenu';
import { FeedCard } from '../components/FeedCard';
import { HeroSlider } from '../components/HeroSlider';
import {
  BloodCells,
  DropHeartArt,
  Heartbeat,
  PhoneMapArt,
  PhoneRegisterArt,
  SkylineArt,
} from '../components/Illustrations';
import { SosButton } from '../components/SosButton';
import { useAuth } from '../context/useAuth';
import { usePwa } from '../context/usePwa';
import { getDateLocale } from '../i18n/format';

const FEATURES = [
  { icon: MapPinned, titleKey: 'landing.features.geoTitle', textKey: 'landing.features.geoText' },
  { icon: Radio, titleKey: 'landing.features.realtimeTitle', textKey: 'landing.features.realtimeText' },
  { icon: Bell, titleKey: 'landing.features.notifTitle', textKey: 'landing.features.notifText' },
  { icon: Lock, titleKey: 'landing.features.privateTitle', textKey: 'landing.features.privateText' },
] as const;

const TIPS = [
  { titleKey: 'landing.tip1Title', itemsKey: 'landing.tip1Items' },
  { titleKey: 'landing.tip2Title', itemsKey: 'landing.tip2Items' },
  { titleKey: 'landing.tip3Title', itemsKey: 'landing.tip3Items' },
] as const;

const LEARN = [
  { titleKey: 'landing.learn1Title', shortKey: 'landing.learn1Short', moreKey: 'landing.learn1More' },
  { titleKey: 'landing.learn2Title', shortKey: 'landing.learn2Short', moreKey: 'landing.learn2More' },
  { titleKey: 'landing.learn3Title', shortKey: 'landing.learn3Short', moreKey: 'landing.learn3More' },
] as const;

function Marketing() {
  const { t } = useTranslation();
  const { canInstall, triggerInstall } = usePwa();
  const [openLearn, setOpenLearn] = useState<number | null>(null);

  const installBtn = canInstall ? (
    <button type="button" className="hh-btn hh-btn-dark" onClick={() => void triggerInstall()}>
      <Download size={16} /> {t('app.installAppFooter')}
    </button>
  ) : (
    <Link to="/register-donor" className="hh-btn hh-btn-dark">
      <HeartHandshake size={16} /> {t('landing.joinAsDonor')}
    </Link>
  );

  const slides = [
    <div className="hh-slide-inner" key="s1">
      <div className="hh-slide-art"><DropHeartArt /></div>
      <div className="hh-slide-copy">
        <span className="hh-slide-kicker">{t('landing.slide1Kicker')}</span>
        <span className="hh-slide-mark">{t('landing.slide1Mark')}</span>
        <span className="hh-slide-script">{t('landing.slide1Script')}</span>
        <p>{t('landing.slide1Body')}</p>
        {installBtn}
      </div>
    </div>,
    <div className="hh-slide-inner" key="s2">
      <div className="hh-slide-art"><PhoneMapArt /></div>
      <div className="hh-slide-copy">
        <span className="hh-slide-kicker">{t('landing.slide2Kicker')}</span>
        <span className="hh-slide-mark">{t('landing.slide2Mark')}</span>
        <span className="hh-slide-script">{t('landing.slide2Script')}</span>
        <p>{t('landing.slide2Body')}</p>
        <Link to="/request/new" className="hh-btn hh-btn-primary">{t('landing.slide2Cta')}</Link>
      </div>
    </div>,
    <div className="hh-slide-inner" key="s3">
      <div className="hh-slide-art"><PhoneRegisterArt /></div>
      <div className="hh-slide-copy">
        <span className="hh-slide-kicker">{t('landing.slide3Kicker')}</span>
        <span className="hh-slide-mark">{t('landing.slide3Mark')}</span>
        <span className="hh-slide-script">{t('landing.slide3Script')}</span>
        <p>{t('landing.slide3Body')}</p>
        <Link to="/register-donor" className="hh-btn hh-btn-primary">{t('landing.slide3Cta')}</Link>
      </div>
    </div>,
  ];

  return (
    <>
      <HeroSlider slides={slides} intervalMs={6000} />

      {/* Mission */}
      <section className="hh-mission">
        <h1>
          {t('landing.title')}
        </h1>
        <div className="hh-mission-line">
          <span>{t('landing.missionJoin')}</span> <em>{t('landing.missionLifesavers')}</em> <Heartbeat />
        </div>
        <p>{t('landing.subtitle')}</p>
        <div className="hh-row" style={{ justifyContent: 'center', flexWrap: 'wrap', gap: 10 }}>
          <DonateMenu variant="button" />
          <Link to="/request/new" className="hh-btn hh-btn-primary hh-btn-caps">{t('landing.missionFindBtn')}</Link>
          <Link to="/search" className="hh-btn hh-btn-soft hh-btn-caps">{t('nav.search')}</Link>
        </div>
        <BloodCells />
      </section>

      {/* What is Hemohub */}
      <section className="hh-what">
        <h3>{t('landing.whatKicker')}</h3>
        <h2>
          {t('landing.whatHeadingBefore')} <em>{t('landing.whatHeadingEmphasis')}</em> {t('landing.whatHeadingAfter')}
        </h2>
        <SkylineArt />
      </section>

      {/* Features with phone mockup */}
      <section className="hh-features">
        <div className="hh-phone-mock" aria-hidden="true">
          <div className="hh-phone-screen">
            <div className="hh-pm-bar">{t('landing.mockWelcome')}</div>
            <div className="hh-pm-card">
              <span>HH-20431<small>{t('landing.mockDonorId')}</small></span>
              <span className="hh-blood-drop hh-blood-drop-md">O+</span>
            </div>
            <div className="hh-pm-tiles">
              <span>{t('landing.mockRequestBlood')}</span>
              <span>{t('landing.mockDonateBlood')}</span>
            </div>
            {(
              [
                ['B+', t('landing.mockUnitsBlood'), t('enums.urgencies.CRITICAL'), true],
                ['O+', t('landing.mockUnitsPlatelets'), t('enums.urgencies.URGENT'), false],
                ['A-', t('landing.mockUnitsPlasma'), t('enums.urgencies.NORMAL'), false],
              ] as const
            ).map(([g, u, s, ok]) => (
              <div className="hh-pm-req" key={g}>
                <span className="hh-blood-drop hh-blood-drop-sm">{g}</span>
                <span>
                  <b>{u}</b>
                  <small>{s}</small>
                </span>
                <i className={ok ? 'ok' : ''}>{ok ? t('landing.mockAccepted') : t('landing.mockAccept')}</i>
              </div>
            ))}
            <div className="hh-pm-nav">
              <span>{t('landing.mockNavHome')}</span>
              <span>{t('landing.mockNavDonate')}</span>
              <span>{t('landing.mockNavRequest')}</span>
            </div>
          </div>
        </div>
        <div className="hh-feature-list">
          {FEATURES.map(({ icon: Icon, titleKey, textKey }) => (
            <div key={titleKey} className="hh-feature">
              <Icon size={30} strokeWidth={1.4} color="var(--hh-primary)" />
              <div>
                <h3>{t(titleKey)}</h3>
                <p>{t(textKey)}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Become a donor */}
      <section className="hh-split">
        <div>
          <h2>{t('landing.becomeDonorTitle')}</h2>
          <p>{t('landing.becomeDonorBody')}</p>
          <Link to="/register-donor" className="hh-btn hh-btn-primary hh-btn-caps">{t('landing.becomeDonorCta')}</Link>
          <small>{t('landing.becomeDonorNote')}</small>
        </div>
        <PhoneRegisterArt />
      </section>

      {/* Find donors */}
      <section className="hh-split reverse">
        <div>
          <h2>{t('landing.findDonorsTitle')}</h2>
          <p>{t('landing.findDonorsBody')}</p>
          <Link to="/request/new" className="hh-btn hh-btn-primary hh-btn-caps">{t('landing.findDonorsCta')}</Link>
          <small>{t('landing.findDonorsNote')}</small>
        </div>
        <PhoneMapArt />
      </section>

      {/* App band */}
      <section className="hh-app-band">
        <h2>{t('landing.appBandTitle')}</h2>
        <div className="hh-row" style={{ gap: 10, flexWrap: 'wrap' }}>
          {canInstall ? (
            <button type="button" className="hh-btn hh-btn-dark" onClick={() => void triggerInstall()}>
              <Download size={16} /> {t('landing.installOnDevice')}
            </button>
          ) : (
            <span className="hh-muted" style={{ fontSize: '0.86rem' }}>
              {t('landing.phoneInstallPrefix')} <b>{t('landing.phoneInstallBold')}</b>
            </span>
          )}
        </div>
      </section>

      <Tips />

      {/* Learn */}
      <section className="hh-stack" style={{ gap: 18 }}>
        <div className="hh-section-head">
          <h2>{t('landing.learnTitle')}</h2>
          <p>{t('landing.learnSubtitle')}</p>
        </div>
        <div className="hh-grid-3">
          {LEARN.map((l, i) => (
            <article key={l.titleKey} className="hh-learn">
              <div className={`hh-learn-banner v${i}`}>
                {i === 0 ? <HandHeart size={42} /> : i === 1 ? <HeartHandshake size={42} /> : <ShieldCheck size={42} />}
              </div>
              <div className="hh-learn-body">
                <h3>{t(l.titleKey)}</h3>
                <p>{t(l.shortKey)}</p>
                {openLearn === i && <p>{t(l.moreKey)}</p>}
                <button type="button" className="hh-link-btn" onClick={() => setOpenLearn(openLearn === i ? null : i)}>
                  {openLearn === i ? t('landing.showLess') : t('landing.readMore')}{' '}
                  <ChevronDown size={14} style={{ transform: openLearn === i ? 'rotate(180deg)' : undefined }} />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <Camps />
    </>
  );
}

function Tips() {
  const { t } = useTranslation();
  return (
    <section className="hh-stack" style={{ gap: 18 }}>
      <div className="hh-section-head">
        <h2>{t('landing.tipsTitle')}</h2>
        <p>{t('landing.tipsSubtitle')}</p>
      </div>
      <div className="hh-grid-3">
        {TIPS.map((tip) => {
          const items = t(tip.itemsKey, { returnObjects: true }) as string[];
          return (
            <div key={tip.titleKey} className="hh-tip">
              <h3>{t(tip.titleKey)}</h3>
              <ul>
                {Array.isArray(items) && items.map((it) => (
                  <li key={it}>{it}</li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Camps() {
  const { t, i18n } = useTranslation();
  const locale = getDateLocale(i18n.language);
  const campsQuery = useQuery({
    queryKey: ['camps'],
    queryFn: () => apiFetch<CampsResponse>('/camps'),
  });
  const camps: BloodCamp[] = campsQuery.data?.camps ?? [];
  if (camps.length === 0) return null;
  return (
    <section id="camps" className="hh-stack" style={{ gap: 14, scrollMarginTop: 110 }}>
      <div className="hh-between" style={{ gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0 }}>{t('landing.campsTitle')}</h2>
          <p className="hh-muted" style={{ margin: '4px 0 0', fontSize: '0.88rem' }}>
            {t('landing.campsSubtitle')}
          </p>
        </div>
        <Link to="/camps" className="hh-btn hh-btn-sm hh-btn-secondary">
          <Tent size={15} /> {t('landing.viewAllCamps')}
        </Link>
      </div>
      <div className="hh-grid-3">
        {camps.slice(0, 6).map((camp) => {
          const d = new Date(camp.starts_at);
          const phone = camp.contact_phone || camp.organization_phone;
          const mapsUrl =
            camp.directions_url ||
            camp.google_maps_url ||
            `https://www.google.com/maps/dir/?api=1&destination=${camp.lat},${camp.lng}`;
          return (
            <div key={camp.id} className="hh-card hh-card-hover hh-stack" style={{ gap: 10 }}>
              <div style={{ display: 'flex', gap: 14 }}>
                <div className="hh-date-badge">
                  <div>{d.toLocaleDateString(locale, { month: 'short' }).toUpperCase()}</div>
                  <strong>{d.getDate()}</strong>
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <strong style={{ display: 'block', fontWeight: 600 }}>{camp.title}</strong>
                  <div className="hh-muted" style={{ fontSize: '0.82rem', margin: '2px 0 6px' }}>
                    {camp.conducted_by || camp.organization_name}
                  </div>
                  {camp.organized_by && camp.organized_by !== camp.conducted_by && (
                    <div className="hh-muted" style={{ fontSize: '0.78rem', marginBottom: 4 }}>
                      {t('camps.organizedByLabel')} {camp.organized_by}
                    </div>
                  )}
                  <div className="hh-row hh-muted" style={{ fontSize: '0.8rem', gap: 8, flexWrap: 'wrap' }}>
                    <span>
                      <MapPin size={13} /> {camp.locality}, {camp.district || camp.city}
                      {camp.state ? `, ${camp.state}` : ''}
                    </span>
                    {camp.time_window && (
                      <span>
                        <Clock size={13} /> {camp.time_window}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="hh-row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 'auto' }}>
                <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="hh-btn hh-btn-sm hh-btn-secondary">
                  <Navigation size={13} /> {t('camps.directionsBtn')}
                </a>
                {phone && (
                  <a href={`tel:${phone}`} className="hh-btn hh-btn-sm hh-btn-secondary">
                    <Phone size={13} /> {t('camps.callOrganizerBtn')}
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Signed-in home: works like the mobile app. */
function AppHome() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [tab, setTab] = useState<'mine' | 'other'>('mine');
  const feedQuery = useQuery({
    queryKey: ['feed', user?.id ?? 'anon'],
    queryFn: () => apiFetch<{ feed: FeedItem[] }>('/blood-requests/feed'),
    refetchInterval: 15000,
  });
  const isOrgAdmin = Boolean(user && (user.roles.includes('ORG_ADMIN') || (user.organizations?.length ?? 0) > 0));
  const feed = feedQuery.data?.feed ?? [];
  const isDonor = Boolean(user?.hasDonorProfile);
  const shown = isDonor ? feed.filter((f) => (tab === 'mine' ? f.canHelp !== false : f.canHelp === false)) : feed;
  const donorId = `HH-${(user?.id ?? '').replace(/-/g, '').slice(-5).toUpperCase()}`;

  return (
    <div className="hh-app-home hh-stack" style={{ gap: 18 }}>
      <div className="hh-welcome">
        <div style={{ minWidth: 0 }}>
          <small>{t('landing.appHome.welcome')}</small>
          <strong>{user?.fullName?.split(' (')[0] || user?.phone}</strong>
          <span>{donorId} · {t('landing.appHome.userId')}</span>
        </div>
        <div className="hh-welcome-group">
          <span className="hh-blood-drop">{user?.donorBloodGroup ?? '—'}</span>
          <small>{t('landing.appHome.bloodGroup')}</small>
        </div>
      </div>

      <div className="hh-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <DonateMenu variant="button" />
        <Link to="/camps" className="hh-btn hh-btn-secondary">
          <Tent size={16} /> {t('nav.camps')}
        </Link>
      </div>

      <div className="hh-app-tiles">
        <Link to="/request/new" className="hh-app-tile">
          <ClipboardList size={26} strokeWidth={1.6} />
          <span>{t('landing.appHome.requestForBlood')}</span>
        </Link>
        <Link to={isDonor ? '/donor' : '/register-donor'} className="hh-app-tile">
          <HeartHandshake size={26} strokeWidth={1.6} />
          <span>{t('landing.appHome.donateBlood')}</span>
        </Link>
      </div>

      <SosButton variant="bar" />

      <div className="hh-app-shortcuts">
        <Link to="/search"><Search size={20} strokeWidth={1.6} /> {t('landing.appHome.donorsNear')}</Link>
        <Link to="/requests"><ClipboardList size={20} strokeWidth={1.6} /> {t('landing.appHome.myRequests')}</Link>
        <Link to={isOrgAdmin ? '/org' : '/search'}><Building2 size={20} strokeWidth={1.6} /> {t('landing.appHome.bloodBanks')}</Link>
        <Link to="/camps"><Tent size={20} strokeWidth={1.6} /> {t('landing.appHome.camps')}</Link>
      </div>

      <div className="hh-alert hh-alert-info hh-between">
        <span className="hh-row" style={{ gap: 8 }}>
          <CalendarClock size={18} /> {t('landing.appHome.regularCareBanner')}
        </span>
        <Link to="/recurring/new" className="hh-btn hh-btn-sm hh-btn-primary">
          {t('landing.appHome.regularCareCta')}
        </Link>
      </div>

      <section className="hh-stack" style={{ gap: 10 }}>
        <div className="hh-between">
          <h2 className="hh-section-title">{t('landing.appHome.requestsNearYou')}</h2>
          <span className="hh-live"><span className="hh-live-dot" /> {t('landing.appHome.live')}</span>
        </div>
        {isDonor && (
          <div className="hh-tabs">
            <button type="button" className={tab === 'mine' ? 'active' : ''} onClick={() => setTab('mine')}>
              {t('landing.appHome.yourBloodGroup')}
            </button>
            <button type="button" className={tab === 'other' ? 'active' : ''} onClick={() => setTab('other')}>
              {t('landing.appHome.otherBloodGroups')}
            </button>
          </div>
        )}
        {feedQuery.isPending ? (
          <div className="hh-card hh-muted">{t('common.loading')}</div>
        ) : shown.length === 0 ? (
          <div className="hh-card hh-muted" style={{ textAlign: 'center' }}>{t('landing.appHome.noOpenRequests')}</div>
        ) : (
          <div className="hh-grid-2">
            {shown.slice(0, 8).map((item) => <FeedCard key={item.id} item={item} signedIn isDonor={isDonor} />)}
          </div>
        )}
      </section>

      <Tips />
      <Camps />
    </div>
  );
}

export function LandingPage() {
  const { user } = useAuth();
  return <div className="hh-stack" style={{ gap: 48 }}>{user ? <AppHome /> : <Marketing />}</div>;
}
