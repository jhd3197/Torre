// The ground on which Rooky trains with you: sky and hills behind it, a board on two posts, and room for whoever stands
// there. The Coach page and the mistakes page share it.
import type { ReactNode } from 'react';

export function Ground({ board, sign, children, line, className = '' }: {
  board?: ReactNode; sign?: ReactNode; children: ReactNode; line?: ReactNode; className?: string;
}) {
  return (
    <section className={`coach-ground ${className}`.trim()}>
      <div className="ground-view" aria-hidden="true">
        <img className="ground-cloud a" src="art/home/cloud-long.webp" alt="" width="180" height="90" />
        <img className="ground-cloud b" src="art/home/cloud-puff.webp" alt="" width="110" height="80" />
        <svg viewBox="0 0 1200 160" preserveAspectRatio="none">
          <path className="far" d="M0 84C150 28 300 40 470 78S760 116 930 56 1120 40 1200 66V160H0Z" />
          <path className="near" d="M0 122C200 78 380 112 600 118S960 84 1200 112V160H0Z" />
        </svg>
      </div>
      {sign}
      {board && <div className="ground-board">{board}</div>}
      <div className="ground-rooky">{children}</div>
      {line}
    </section>
  );
}

/** A board in a wooden frame. What stands in the frame's lower edge says which moment it is. One to look at is
 *  `inert`: the words beside it tell the same. */
export function DemoBoard({ children, caption, live = false }: { children: ReactNode; caption?: ReactNode; live?: boolean }) {
  return <div className="demo-board"><div className="demo-play" inert={!live}>{children}</div>{caption && <div className="demo-caption">{caption}</div>}</div>;
}
