import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Building2,
  Calendar,
  ChevronDown,
  ClipboardList,
  Download,
  HandHeart,
  HeartHandshake,
  Lock,
  MapPinned,
  Radio,
  Search,
  ShieldCheck,
  Tent,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api/client';
import { type BloodCamp, type FeedItem } from '../api/types';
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

const FEATURES = [
  { icon: MapPinned, title: 'Geo-search', text: 'Enter your area and see blood banks and donors nearest to you.' },
  { icon: Radio, title: 'Real-time connect', text: 'Donors 3 km away are alerted first, then the circle widens.' },
  { icon: Bell, title: 'Notifications', text: 'Know the moment a donor accepts or a unit is donated.' },
  { icon: Lock, title: 'Private by default', text: 'Donors choose to share their number or chat only.' },
];

const TIPS = [
  { title: 'The day before', items: ['Eat iron-rich food — greens, beans, eggs.', 'Sleep at least 8 hours.', 'Drink plenty of water.'] },
  { title: 'On donation day', items: ['Carry a photo ID.', 'Drink 2 glasses of water before donating.', 'Wear short or loose sleeves.'] },
  { title: 'After donating', items: ['Have a snack and rest 10 minutes.', 'Drink extra fluids for 24 hours.', 'Skip heavy workouts for the day.'] },
];

const LEARN = [
  {
    title: 'Why donate blood?',
    short: 'One donation helps patients in surgery, childbirth, accidents and cancer care.',
    more: 'Healthy adults aged 18–65 can donate whole blood every 90 days (men) or 120 days (women). Your body replaces the plasma within a day and red cells within weeks.',
  },
  {
    title: 'Thalassemia needs you',
    short: 'Many thalassemia patients need a transfusion about every three weeks, for life.',
    more: 'Regular donors in the same area make this possible. Turn on availability in Donor Hub and Hemohub will alert you only when you are eligible and nearby.',
  },
  {
    title: 'Never pay for blood',
    short: 'Blood donation is voluntary. No one should ask you for money.',
    more: 'Hemohub flags requests and chats that mention money and lets you report and block in one tap. Licensed blood centres test every unit before it is used.',
  },
];

function Marketing() {
  const { t } = useTranslation();
  const { canInstall, triggerInstall } = usePwa();
  const [openLearn, setOpenLearn] = useState<number | null>(null);

  const installBtn = canInstall ? (
    <button type="button" className="hh-btn hh-btn-dark" onClick={() => void triggerInstall()}>
      <Download size={16} /> Install the app
    </button>
  ) : (
    <Link to="/register-donor" className="hh-btn hh-btn-dark">
      <HeartHandshake size={16} /> Join as donor
    </Link>
  );

  const slides = [
    <div className="hh-slide-inner" key="s1">
      <div className="hh-slide-art"><DropHeartArt /></div>
      <div className="hh-slide-copy">
        <span className="hh-slide-kicker">Together,</span>
        <span className="hh-slide-mark">we keep</span>
        <span className="hh-slide-script">Blood flowing</span>
        <p>Install Hemohub on your phone — it works like an app.</p>
        {installBtn}
      </div>
    </div>,
    <div className="hh-slide-inner" key="s2">
      <div className="hh-slide-art"><PhoneMapArt /></div>
      <div className="hh-slide-copy">
        <span className="hh-slide-kicker">Need blood?</span>
        <span className="hh-slide-mark">Find donors</span>
        <span className="hh-slide-script">Near you</span>
        <p>Nearby stock first, then eligible donors within 3 km.</p>
        <Link to="/request/new" className="hh-btn hh-btn-primary">Create request</Link>
      </div>
    </div>,
    <div className="hh-slide-inner" key="s3">
      <div className="hh-slide-art"><PhoneRegisterArt /></div>
      <div className="hh-slide-copy">
        <span className="hh-slide-kicker">Your number</span>
        <span className="hh-slide-mark">stays private</span>
        <span className="hh-slide-script">Until you say yes</span>
        <p>Share it, chat only, or decline — your choice, every time.</p>
        <Link to="/register-donor" className="hh-btn hh-btn-primary">Become a donor</Link>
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
          <span>Join the</span> <em>lifesavers</em> <Heartbeat />
        </div>
        <p>{t('landing.subtitle')}</p>
        <div className="hh-row" style={{ justifyContent: 'center', flexWrap: 'wrap', gap: 10 }}>
          <Link to="/register-donor" className="hh-btn hh-btn-dark hh-btn-caps">Register as donor</Link>
          <Link to="/request/new" className="hh-btn hh-btn-primary hh-btn-caps">Find a blood donor</Link>
        </div>
        <BloodCells />
      </section>

      {/* What is Hemohub */}
      <section className="hh-what">
        <h3>What is Hemohub?</h3>
        <h2>
          Hemohub connects <em>patients, donors and blood banks</em> when every minute counts.
        </h2>
        <SkylineArt />
      </section>

      {/* Features with phone mockup */}
      <section className="hh-features">
        <div className="hh-phone-mock" aria-hidden="true">
          <div className="hh-phone-screen">
            <div className="hh-pm-bar">Welcome, Arjun</div>
            <div className="hh-pm-card">
              <span>HH-20431<small>Donor ID</small></span>
              <span className="hh-blood-drop" style={{ width: 34, height: 38, fontSize: '0.7rem', paddingTop: 5 }}>O+</span>
            </div>
            <div className="hh-pm-tiles">
              <span>Request blood</span>
              <span>Donate blood</span>
            </div>
            {[
              ['B+', '2 units (Blood)', 'Critical', true],
              ['O+', '1 unit (Platelets)', 'Urgent', false],
              ['A-', '3 units (Plasma)', 'Planned', false],
            ].map(([g, u, s, ok]) => (
              <div className="hh-pm-req" key={String(g)}>
                <span className="hh-blood-drop" style={{ width: 28, height: 32, fontSize: '0.6rem', paddingTop: 4 }}>{g}</span>
                <span>
                  <b>{u}</b>
                  <small>{s}</small>
                </span>
                <i className={ok ? 'ok' : ''}>{ok ? 'Accepted' : 'Accept'}</i>
              </div>
            ))}
            <div className="hh-pm-nav"><span>Home</span><span>Donate</span><span>Request</span></div>
          </div>
        </div>
        <div className="hh-stack" style={{ gap: 14 }}>
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="hh-feature">
              <Icon size={30} strokeWidth={1.4} color="var(--hh-primary)" />
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Become a donor */}
      <section className="hh-split">
        <div>
          <h2>Become a donor with Hemohub</h2>
          <p>Tell us you're willing. We'll alert you only for requests near you, when you're eligible.</p>
          <Link to="/register-donor" className="hh-btn hh-btn-primary hh-btn-caps">Become a donor</Link>
          <small>Fill one short form. Save a life when you can.</small>
        </div>
        <PhoneRegisterArt />
      </section>

      {/* Find donors */}
      <section className="hh-split reverse">
        <div>
          <h2>Find blood donors near you</h2>
          <p>Send one request. Nearby, eligible donors are alerted in minutes.</p>
          <Link to="/request/new" className="hh-btn hh-btn-primary hh-btn-caps">Create request</Link>
          <small>Your number goes only to donors who accept.</small>
        </div>
        <PhoneMapArt />
      </section>

      {/* App band */}
      <section className="hh-app-band">
        <h2>Get the Hemohub app</h2>
        <div className="hh-row" style={{ gap: 10, flexWrap: 'wrap' }}>
          {canInstall ? (
            <button type="button" className="hh-btn hh-btn-dark" onClick={() => void triggerInstall()}>
              <Download size={16} /> Install on this device
            </button>
          ) : (
            <span className="hh-muted" style={{ fontSize: '0.86rem' }}>
              On your phone: browser menu → <b>Add to Home screen</b>
            </span>
          )}
        </div>
      </section>

      <Tips />

      {/* Learn */}
      <section className="hh-stack" style={{ gap: 18 }}>
        <div className="hh-section-head">
          <h2>Learn</h2>
          <p>Short reads on blood donation.</p>
        </div>
        <div className="hh-grid-3">
          {LEARN.map((l, i) => (
            <article key={l.title} className="hh-learn">
              <div className={`hh-learn-banner v${i}`}>
                {i === 0 ? <HandHeart size={42} /> : i === 1 ? <HeartHandshake size={42} /> : <ShieldCheck size={42} />}
              </div>
              <div className="hh-learn-body">
                <h3>{l.title}</h3>
                <p>{l.short}</p>
                {openLearn === i && <p>{l.more}</p>}
                <button type="button" className="hh-link-btn" onClick={() => setOpenLearn(openLearn === i ? null : i)}>
                  {openLearn === i ? 'Show less' : 'Read more'} <ChevronDown size={14} style={{ transform: openLearn === i ? 'rotate(180deg)' : undefined }} />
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
  return (
    <section className="hh-stack" style={{ gap: 18 }}>
      <div className="hh-section-head">
        <h2>Tips</h2>
        <p>Feel at ease before, during and after you donate.</p>
      </div>
      <div className="hh-grid-3">
        {TIPS.map((tip) => (
          <div key={tip.title} className="hh-tip">
            <h3>{tip.title}</h3>
            <ul>
              {tip.items.map((it) => (
                <li key={it}>{it}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function Camps() {
  const { t } = useTranslation();
  const campsQuery = useQuery({
    queryKey: ['camps'],
    queryFn: () => apiFetch<{ camps: BloodCamp[] }>('/camps'),
  });
  if ((campsQuery.data?.camps?.length ?? 0) === 0) return null;
  return (
    <section id="camps" className="hh-stack" style={{ gap: 14, scrollMarginTop: 110 }}>
      <div className="hh-section-head">
        <h2>{t('landing.campsTitle')}</h2>
      </div>
      <div className="hh-grid-3">
        {campsQuery.data!.camps.map((camp) => {
          const d = new Date(camp.starts_at);
          return (
            <div key={camp.id} className="hh-card hh-card-hover" style={{ display: 'flex', gap: 14 }}>
              <div className="hh-date-badge">
                <div>{d.toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}</div>
                <strong>{d.getDate()}</strong>
              </div>
              <div style={{ minWidth: 0 }}>
                <strong style={{ display: 'block', fontWeight: 600 }}>{camp.title}</strong>
                <div className="hh-muted" style={{ fontSize: '0.82rem', margin: '2px 0 6px' }}>{camp.organization_name}</div>
                <div className="hh-row hh-muted" style={{ fontSize: '0.8rem', gap: 6 }}>
                  <Calendar size={14} /> {camp.locality}, {camp.city}
                </div>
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
        <div>
          <small>Welcome</small>
          <strong>{user?.fullName?.split(' (')[0] || user?.phone}</strong>
          <span>{donorId} · User ID</span>
        </div>
        <div className="hh-welcome-group">
          <span className="hh-blood-drop">{user?.donorBloodGroup ?? '—'}</span>
          <small>Blood group</small>
        </div>
      </div>

      <div className="hh-app-tiles">
        <Link to="/request/new" className="hh-app-tile">
          <ClipboardList size={26} strokeWidth={1.6} />
          <span>Request for blood</span>
        </Link>
        <Link to={isDonor ? '/donor' : '/register-donor'} className="hh-app-tile">
          <HeartHandshake size={26} strokeWidth={1.6} />
          <span>Donate blood</span>
        </Link>
      </div>

      <SosButton variant="bar" />

      <div className="hh-app-shortcuts">
        <Link to="/search"><Search size={20} strokeWidth={1.6} /> Donors near</Link>
        <Link to="/requests"><ClipboardList size={20} strokeWidth={1.6} /> My requests</Link>
        <Link to={isOrgAdmin ? '/org' : '/search'}><Building2 size={20} strokeWidth={1.6} /> Blood banks</Link>
        <a href="#camps"><Tent size={20} strokeWidth={1.6} /> Camps</a>
      </div>

      <section className="hh-stack" style={{ gap: 10 }}>
        <div className="hh-between">
          <h2 className="hh-section-title">Requests near you</h2>
          <span className="hh-live"><span className="hh-live-dot" /> Live</span>
        </div>
        {isDonor && (
          <div className="hh-tabs">
            <button type="button" className={tab === 'mine' ? 'active' : ''} onClick={() => setTab('mine')}>
              Your blood group
            </button>
            <button type="button" className={tab === 'other' ? 'active' : ''} onClick={() => setTab('other')}>
              Other blood groups
            </button>
          </div>
        )}
        {feedQuery.isPending ? (
          <div className="hh-card hh-muted">Loading…</div>
        ) : shown.length === 0 ? (
          <div className="hh-card hh-muted" style={{ textAlign: 'center' }}>No open requests here right now.</div>
        ) : (
          shown.slice(0, 8).map((item) => <FeedCard key={item.id} item={item} signedIn isDonor={isDonor} />)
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
