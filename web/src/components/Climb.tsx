// After a win or a finished set: your row climbs this week's list, past the names it passes. It shows the list as
// it was at once and moves when the server has counted, so nothing around it waits or jumps.
import '../styles/_week.scss';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PlayerFace } from './PlayerFace';
import { displayName, lookOf, type Standings } from './ranking/standings';
import { useArrivals } from './story/Boss';
import { formatNumber } from '../lib/format';
import { climb, useWeek, type Climb as Climbed } from '../lib/week';

/** Rows in view: one less on a low phone, where the buttons need the room. */
const inView = () => (typeof innerHeight === 'number' && innerHeight < 620 ? 3 : 4);
/** How long it takes to pass one name; a long climb goes faster. */
const STEP = 340;
const LONGEST = 2200;
/** The result is read first. */
const PAUSE = 650;

const reducedMotion = () => typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts the names passed, one after the other, once `go` holds. */
function usePassing(names: number, go: boolean, step: number) {
  const [passed, setPassed] = useState(0);
  const still = useRef(reducedMotion());
  useEffect(() => {
    if (!go || passed >= names) return;
    if (still.current) { setPassed(names); return; }
    const timer = setTimeout(() => setPassed(passed + 1), passed ? step : PAUSE);
    return () => clearTimeout(timer);
  }, [go, passed, names, step]);
  return passed;
}

/** `before` is the list from while the game was on (useWeekBefore); `saved` says the server has the result. */
export function Climb({ before, saved }: { before: Standings | null; saved: boolean }) {
  const { i18n } = useTranslation();
  const me = before?.joined ? before.rows.find(row => row.me) : undefined;
  const after = useWeek(!!me && saved);
  if (!before || !me || after === null) return null;
  const change = climb(before, after ?? before, i18n.language);
  return change && change.others.length ? <Ladder change={change} known={!!after} name={displayName(me)} /> : null;
}

function Ladder({ change, known, name }: { change: Climbed; known: boolean; name: string }) {
  const { t } = useTranslation(['story', 'profile']);
  const box = useRef<HTMLAnchorElement>(null);
  const seen = useArrivals(box, 0.7).times > 0;
  const { others, was, now, had, points, from, to, next } = change;
  const [view] = useState(inView);
  const names = was - now;
  const step = Math.min(STEP, LONGEST / Math.max(1, names));
  const passed = usePassing(names, known && seen, step);
  const there = passed === names;
  const at = was - passed;
  const rows = others.length + 1;
  // The window starts with the player at its end, the ones to beat above them, and follows them up.
  const start = Math.max(0, Math.min(was - (view - 1), rows - view));
  const top = Math.min(start, Math.max(0, at - 1));
  const place = there ? to : from && Math.round(from - (from - (to ?? from)) * passed / names);
  const headline = !known ? t('week.title') : from && to && to < from ? t('climb.up', { from, to })
    : to && !from ? t('climb.entered', { to }) : to ? t('climb.same', { to }) : t('week.title');
  const more = !next ? t('climb.lead') : t('profile:leaderboard.toPlace.points', { count: next.missing, place: next.place });
  return (
    <Link ref={box} className="climb" to="/leaderboard" aria-label={known ? `${headline}. ${more}` : headline}>
      <span className="week-head">
        <img src="art/ui3d/victory.webp" alt="" width="40" height="40" />
        <strong>{there ? headline : t('week.title')}</strong>
      </span>
      <span className="climb-view" style={{ '--rows': Math.min(view, rows), '--top': top, '--step': `${step}ms` } as CSSProperties}>
        {others.map(({ row, place: theirs }, i) => {
          const below = i >= at;
          const index = below ? i + 1 : i;
          return (
            <span key={row.alias} className="week-row" data-out={index < top || index >= top + view || undefined} style={{ '--at': index } as CSSProperties}>
              <span className="week-number">{formatNumber(theirs - (!below && row.points < points && i < was ? 1 : 0))}</span>
              <PlayerFace className="player-face" name={displayName(row)} look={lookOf(row)} />
              <bdi>{displayName(row)}</bdi>
              <b>{formatNumber(row.points)}</b>
            </span>
          );
        })}
        <span className={`week-row mine${there ? '' : ' climbing'}`} style={{ '--at': at } as CSSProperties}>
          <span className="week-number">{place ? formatNumber(place) : ''}</span>
          <PlayerFace className="player-face" name={name} />
          <bdi>{t('week.you')}</bdi>
          {known && points > had && <em>+{formatNumber(points - had)}</em>}
          <b>{formatNumber(known ? points : had)}</b>
        </span>
      </span>
      <span className="week-note">{known && there ? more : ''}</span>
    </Link>
  );
}
