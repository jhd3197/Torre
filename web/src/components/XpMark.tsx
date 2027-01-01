// XP without its letters: a green coin with a rook, from the same mould as the crown. Beside a number
// the picture is enough; the word shows on hover or tap and is read aloud (Tally does both).
import type { ReactNode } from 'react';
import xpCoin from '../assets/xp-coin.webp';

export function XpMark({ size = 20, className = '' }: { size?: number; className?: string }) {
  return <img className={`xp-mark ${className}`.trim()} src={xpCoin} alt="" width={size} height={size} />;
}

/** A picture and its number. `label` says both in words: "260 XP". */
export function Tally({ icon, label, children, className = '' }: { icon: ReactNode; label: string; children: ReactNode; className?: string }) {
  return (
    <span className={`tally ${className}`.trim()} data-tip={label}>
      {icon}
      <b aria-hidden="true">{children}</b>
      <span className="sr-only">{label}</span>
    </span>
  );
}
