// A small flag for each app language, drawn inline so it looks the same everywhere
// (flag emoji show up as plain letters on Windows). English uses the US flag, Español the
// Mexican one, since the Spanish is Latin American, and Português the Brazilian one.
import type { ReactNode } from 'react';
import type { Language } from '../i18n';

const STRIPES = Array.from({ length: 7 }, (_, i) => i * 2);

function UnitedStates() {
  return (
    <>
      <rect width="30" height="20" fill="#fff" />
      {STRIPES.map(i => <rect key={i} y={(i * 20) / 13} width="30" height={20 / 13} fill="#b22234" />)}
      <rect width="12" height={(20 * 7) / 13} fill="#3c3b6e" />
      {[[2, 2], [6, 2], [10, 2], [4, 4.5], [8, 4.5], [2, 7], [6, 7], [10, 7], [4, 9.5], [8, 9.5]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="0.75" fill="#fff" />
      ))}
    </>
  );
}

function Mexico() {
  return (
    <>
      <rect width="10" height="20" fill="#006847" />
      <rect x="10" width="10" height="20" fill="#fff" />
      <rect x="20" width="10" height="20" fill="#ce1126" />
      {/* The coat of arms, simplified: an eagle-brown disc on a green wreath. */}
      <circle cx="15" cy="10.4" r="3.1" fill="none" stroke="#5e8c3a" strokeWidth="0.9" />
      <circle cx="15" cy="10" r="2" fill="#8c5a2b" />
    </>
  );
}

function Brazil() {
  return (
    <>
      <rect width="30" height="20" fill="#009739" />
      <path d="M15 2.4 27 10 15 17.6 3 10Z" fill="#fedd00" />
      <circle cx="15" cy="10" r="4.2" fill="#012169" />
      <path d="M11 8.9a9.5 9.5 0 0 1 8.1 2.6" fill="none" stroke="#fff" strokeWidth="0.8" />
    </>
  );
}

function Germany() {
  return (
    <>
      <rect width="30" height="20" fill="#ffce00" />
      <rect width="30" height={40 / 3} fill="#d00" />
      <rect width="30" height={20 / 3} fill="#000" />
    </>
  );
}

const FLAGS: Record<string, () => ReactNode> = { en: UnitedStates, es: Mexico, pt: Brazil, de: Germany };

export function Flag({ lang, size = 28 }: { lang: Language | string; size?: number }) {
  const Country = FLAGS[lang] ?? UnitedStates;
  return (
    <svg className="flag-icon" width={size} height={(size * 2) / 3} viewBox="0 0 30 20" aria-hidden="true">
      <clipPath id={`flag-clip-${lang}`}><rect width="30" height="20" rx="3" /></clipPath>
      <g clipPath={`url(#flag-clip-${lang})`}><Country /></g>
      <rect width="30" height="20" rx="3" fill="none" stroke="#0000001f" />
    </svg>
  );
}
