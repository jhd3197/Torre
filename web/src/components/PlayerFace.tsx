// Who a player is, beside their name. Torre knows the letters of the name. torre.sh gives every player a person and
// puts its own version of this file in this place (members/PlayerFace.tsx): both keep the same names and props.
import type { CSSProperties, ReactNode } from 'react';
import { initials } from '../hooks/useHostedAccount';

/** Whose picture it is: somebody else's person, null while theirs is not known, and the signed-in player without it. */
export interface Somebody { look?: string | null }

/** Their face. `children` stand in for it where the letters would be wrong. `size`: of a `player-face`, in pixels. */
export function PlayerFace({ name = '', className = 'rail-avatar', size, children }: Somebody & { name?: string; className?: string; size?: number; children?: ReactNode }) {
  const style = size ? { '--face': `${size}px` } as CSSProperties : undefined;
  return children ?? <span className={className} style={style} aria-hidden="true">{initials(name)}</span>;
}

/** The whole figure: standing, cheering or startled. `children` stand in for it. */
export function PlayerFigure({ children }: Somebody & { mood?: 'yes' | 'oh'; className?: string; children?: ReactNode }) {
  return children;
}
