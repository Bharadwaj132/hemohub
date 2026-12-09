/* Hand-drawn style SVG illustrations for Hemohub (original artwork). */
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

const RED = '#e53e3e';
const RED_SOFT = '#fca5a5';
const INK = '#3f3f46';

/** Big blood drop with a heart, on a dotted halo. */
export function DropHeartArt() {
  const dots = [];
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const x = 30 + c * 30;
      const y = 30 + r * 30;
      const d = Math.hypot(x - 150, y - 150);
      if (d < 135) dots.push(<circle key={`${r}-${c}`} cx={x} cy={y} r={Math.max(1.5, 6 - d / 30)} fill={RED_SOFT} opacity={0.7} />);
    }
  }
  return (
    <svg viewBox="0 0 300 300" className="hh-art" aria-hidden="true">
      {dots}
      <path d="M150 48 C150 48 82 128 82 170 a68 68 0 0 0 136 0 C218 128 150 48 150 48Z" fill={RED} />
      <path d="M150 48 C150 48 82 128 82 170 a68 68 0 0 0 30 56 C100 180 120 120 150 48Z" fill="#fff" opacity={0.18} />
      <path
        d="M150 205 l-26 -26 a16 16 0 0 1 26 -20 a16 16 0 0 1 26 20Z"
        fill="#fff"
      />
    </svg>
  );
}

/** Phone with a map pin route (find donors near you). */
export function PhoneMapArt() {
  return (
    <svg viewBox="0 0 300 320" className="hh-art" aria-hidden="true">
      <rect x="80" y="20" width="150" height="280" rx="24" fill="#3f3f46" />
      <rect x="90" y="36" width="130" height="248" rx="14" fill="#f4f4f5" />
      <rect x="128" y="26" width="54" height="8" rx="4" fill="#27272a" />
      {[60, 100, 140, 180, 220, 260].map((y) => (
        <line key={y} x1="90" y1={y} x2="220" y2={y - 20} stroke="#e4e4e7" strokeWidth="8" />
      ))}
      {[110, 150, 190].map((x) => (
        <line key={x} x1={x} y1="36" x2={x + 20} y2="284" stroke="#e4e4e7" strokeWidth="8" />
      ))}
      <path d="M118 250 C140 200 200 210 180 150 S150 100 185 80" fill="none" stroke={INK} strokeWidth="3" strokeDasharray="6 5" />
      <path d="M118 236 a10 10 0 1 1 0.1 0 l-0.1 16Z" fill={RED} />
      <circle cx="118" cy="236" r="4" fill="#fff" />
      <rect x="160" y="62" width="50" height="26" rx="4" fill={RED} />
      <path d="M185 68 c0 0 -6 7 -6 11 a6 6 0 0 0 12 0 c0 -4 -6 -11 -6 -11Z" fill="#fff" />
      <path d="M20 300 C40 250 70 240 95 250 L120 300Z" fill="#fdba74" opacity={0.85} />
    </svg>
  );
}

/** Phone with a register button held in a hand (become a donor). */
export function PhoneRegisterArt() {
  const { t } = useTranslation();
  const clipId = useId();
  return (
    <svg viewBox="0 0 300 320" className="hh-art" aria-hidden="true">
      <defs>
        <clipPath id={clipId}>
          <rect x="92" y="38" width="126" height="244" rx="12" />
        </clipPath>
      </defs>
      <rect x="80" y="20" width="150" height="280" rx="24" fill="#3f3f46" transform="rotate(6 155 160)" />
      <rect x="90" y="36" width="130" height="248" rx="14" fill="#fafafa" transform="rotate(6 155 160)" />
      <g transform="rotate(6 155 160)" clipPath={`url(#${clipId})`}>
        <path d="M155 80 c0 0 -18 22 -18 34 a18 18 0 0 0 36 0 c0 -12 -18 -34 -18 -34Z" fill={RED} />
        <text x="155" y="158" textAnchor="middle" fontFamily="var(--hh-font)" fontWeight="700" fontSize="17" fill={INK}>
          {t('app.name')}
        </text>
        <rect x="98" y="210" width="114" height="34" rx="5" fill={RED} />
        <text x="155" y="232" textAnchor="middle" fontFamily="var(--hh-font)" fontWeight="700" fontSize="13.5" fill="#fff">
          {t('illustrations.register')}
        </text>
      </g>
      <path d="M170 320 C175 270 200 240 240 238 C270 236 290 260 300 320Z" fill="#fdba74" />
      <path d="M196 252 c-14 -10 -24 -6 -28 4" stroke="#f59e0b" strokeWidth="3" fill="none" />
    </svg>
  );
}

/** City skyline with donors connecting to a recipient. */
export function SkylineArt() {
  const { t } = useTranslation();
  const buildings: [number, number, number][] = [
    [10, 70, 40], [55, 110, 30], [90, 60, 45], [140, 130, 28], [172, 90, 40], [215, 150, 26],
    [245, 80, 50], [300, 120, 34], [338, 60, 44], [388, 140, 30], [424, 95, 42], [470, 70, 36],
    [512, 160, 28], [545, 85, 48], [598, 125, 32], [636, 65, 44], [686, 110, 30], [722, 80, 46],
    [774, 140, 26], [806, 90, 40], [852, 60, 44], [902, 120, 30], [938, 75, 50],
  ];
  const donorLabel = t('illustrations.donor');
  return (
    <svg viewBox="0 0 1000 260" className="hh-skyline" aria-hidden="true">
      {buildings.map(([x, h, w]) => (
        <g key={x}>
          <rect x={x} y={240 - h} width={w} height={h} fill="#fff" stroke="#a1a1aa" strokeWidth="1.2" />
          {Array.from({ length: Math.floor(h / 16) }).map((_, i) => (
            <line key={i} x1={x + 6} y1={240 - h + 10 + i * 16} x2={x + w - 6} y2={240 - h + 10 + i * 16} stroke="#d4d4d8" strokeDasharray="3 4" />
          ))}
        </g>
      ))}
      <line x1="0" y1="240" x2="1000" y2="240" stroke="#71717a" strokeWidth="1.5" />
      <line x1="0" y1="250" x2="1000" y2="250" stroke="#d4d4d8" strokeDasharray="14 8" />
      <path d="M262 140 Q 380 30 500 120" fill="none" stroke={INK} strokeDasharray="6 6" />
      <path d="M738 140 Q 620 30 500 120" fill="none" stroke={INK} strokeDasharray="6 6" />
      {[
        [262, 140, donorLabel],
        [738, 140, donorLabel],
      ].map(([x, y, label]) => (
        <g key={String(x)}>
          <rect x={Number(x) - 46} y={Number(y) - 62} width="92" height="20" rx="4" fill="#fff" stroke="#71717a" />
          <text x={Number(x)} y={Number(y) - 48} textAnchor="middle" fontSize="11" fontFamily="var(--hh-font)" fill={INK}>{label}</text>
          <path d={`M${x} ${Number(y) - 36} c0 0 -10 12 -10 19 a10 10 0 0 0 20 0 c0 -7 -10 -19 -10 -19Z`} fill={RED} />
        </g>
      ))}
      <rect x="452" y="66" width="96" height="20" rx="4" fill="#fff" stroke="#71717a" />
      <text x="500" y="80" textAnchor="middle" fontSize="11" fontFamily="var(--hh-font)" fill={INK}>{t('illustrations.patient')}</text>
      <path d="M500 92 c0 0 -12 14 -12 22 a12 12 0 0 0 24 0 c0 -8 -12 -22 -12 -22Z" fill="#fff" stroke={RED} strokeWidth="2" />
      <path d="M489 116 a12 12 0 0 0 22 0Z" fill={RED} />
    </svg>
  );
}

/** Heartbeat line used next to headings. */
export function Heartbeat() {
  return (
    <svg viewBox="0 0 220 60" className="hh-heartbeat" aria-hidden="true">
      <circle cx="4" cy="34" r="4" fill={RED} />
      <path d="M4 34 H60 L72 10 L84 56 L94 22 L102 40 L110 30 L118 34 H216" fill="none" stroke={RED} strokeWidth="3" />
      <circle cx="216" cy="34" r="4" fill={RED} />
    </svg>
  );
}

/** Floating red blood cells strip. */
export function BloodCells() {
  const cells: [number, number, number, number][] = [
    [8, 60, 46, -20], [16, 20, 30, 30], [34, 70, 52, 10], [46, 30, 28, -30], [60, 64, 40, 25],
    [72, 24, 34, -10], [84, 66, 48, 40], [93, 28, 30, 0],
  ];
  return (
    <div className="hh-cells" aria-hidden="true">
      {cells.map(([left, top, size, rot], i) => (
        <span
          key={i}
          style={{ left: `${left}%`, top: `${top}%`, width: size, height: size * 0.62, transform: `rotate(${rot}deg)`, animationDelay: `${i * 0.6}s` }}
        />
      ))}
    </div>
  );
}
