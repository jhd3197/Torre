// One bar for each of today's puzzles, filled as they are played.
import '../../styles/_today-bars.scss';

export function TodayBars({ done, total }: { done: number; total: number }) {
  return (
    <span className="today-bars" aria-hidden="true">
      {Array.from({ length: total }, (_, i) => <i key={i} className={i < done ? 'done' : ''} />)}
    </span>
  );
}
