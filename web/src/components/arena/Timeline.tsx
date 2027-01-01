// The whole match on one strip: how far it is, who was ahead when, and where the big moments are. What is still to
// come only shows that something happens there, never what.
import { useTranslation } from 'react-i18next';
import { MOMENT_ART } from './moments';
import { whiteShare, type Show } from '../../lib/arenaShows';

const TALL = 100;

export function Timeline({ show, ply, onSeek }: { show: Show; ply: number; onSeek: (ply: number) => void }) {
  const { t } = useTranslation('arena');
  const plies = show.seconds.length;
  const x = (at: number) => at / plies * 1000;
  const past = show.evals.slice(0, ply + 1).map((value, at) => `${x(at)},${TALL - whiteShare(value)}`);
  return (
    <div className="timeline">
      <svg viewBox={`0 0 1000 ${TALL}`} preserveAspectRatio="none" aria-hidden="true">
        <rect className="timeline-black" width={x(ply)} height={TALL} />
        <polygon className="timeline-white" points={`0,${TALL} ${past.join(' ')} ${x(ply)},${TALL}`} />
        <line className="timeline-even" x1="0" x2="1000" y1={TALL / 2} y2={TALL / 2} />
      </svg>
      <input type="range" min={0} max={plies} value={ply} aria-label={t('show.timeline')}
        aria-valuetext={t('show.moveOf', { move: Math.ceil(ply / 2), moves: Math.ceil(plies / 2) })}
        onChange={event => onSeek(Number(event.target.value))} />
      {show.moments.map(([at, kind]) => (
        <span key={at} className="timeline-moment" data-seen={at <= ply ? '' : undefined} style={{ left: `${at / plies * 100}%` }} aria-hidden="true">
          {at <= ply && <img src={MOMENT_ART[kind]} alt="" width="40" height="40" />}
        </span>
      ))}
      <span className="timeline-now" style={{ left: `${ply / plies * 100}%` }} aria-hidden="true" />
    </div>
  );
}
