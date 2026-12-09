import { Link } from 'react-router-dom';

const TERMS = [
  'Hemohub is free for patients and donors. Never pay anyone for blood.',
  'Hemohub coordinates; licensed blood centres decide eligibility, test every unit and record donations.',
  'A donor match shows possible suitability only. It is not a medical decision.',
  'Post only real needs. Fake requests, money requests and abuse lead to suspension.',
];

const PRIVACY = [
  'We collect only what matching needs: name, mobile, blood group, rough area, date of birth.',
  "Your home location is rounded to about 1 km and never shown precisely.",
  "A donor's number goes only to the requester they accept, and only while the request is open (plus 24 hours).",
  'Chats and contact access close when a request ends. You can ask us to delete your data at any time.',
];

export function LegalPage({ kind }: { kind: 'terms' | 'privacy' }) {
  const items = kind === 'terms' ? TERMS : PRIVACY;
  return (
    <div className="hh-page-narrow hh-card hh-stack" style={{ gap: 12 }}>
      <h1 className="hh-page-title">{kind === 'terms' ? 'Terms of Service' : 'Privacy Policy'}</h1>
      <ul className="hh-legal">
        {items.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <Link to={kind === 'terms' ? '/privacy' : '/terms'} className="hh-link-btn">
        {kind === 'terms' ? 'Read the Privacy Policy' : 'Read the Terms of Service'}
      </Link>
    </div>
  );
}
