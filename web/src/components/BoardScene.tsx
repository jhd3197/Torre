// A small landscape with a board in front: how Openings and Endgames show what comes next. Styles: _board-scene.scss.
import { useId, type ReactNode } from 'react';

export function BoardScene({ place, title, board, figure, children }: {
  /** Whose land it is on the Story map. */
  place: 'openings' | 'endgames';
  title: string;
  board: ReactNode;
  /** Stands on the ground at the right (class "scene-figure"). */
  figure: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className={`board-scene ${place}`} aria-labelledby={id}>
      <img className="scene-cloud" src="art/home/cloud-long.webp" alt="" width="320" height="320" />
      <svg className="scene-land" viewBox="0 0 1200 200" preserveAspectRatio="none" aria-hidden="true">
        <path className="far" d="M0 84C160 30 300 24 470 78S800 150 960 74 1140 20 1200 34V200H0Z" />
        <path className="near" d="M0 126C200 88 400 150 640 128S1010 76 1200 108V200H0Z" />
      </svg>
      {board}
      {figure}
      <div className="scene-words"><h2 id={id}>{title}</h2>{children}</div>
    </section>
  );
}

/** One square per thing to learn, golden once it is known. */
export function Squares({ known, total, label }: { known: number; total: number; label: string }) {
  return (
    <div className="scene-squares" role="img" aria-label={label} data-tip={label}>
      {Array.from({ length: total }, (_, i) => <i key={i} className={i < known ? 'in' : undefined} style={{ animationDelay: `${i * 0.05}s` }} />)}
    </div>
  );
}
