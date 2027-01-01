// /puzzles: today's set is the scene that leads, the other ways to solve stand on a shelf, and the ideas of the
// game lie on a board to touch. A tap on one says what it is; nothing opens until its button is pressed.
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { Glyph } from '../Glyph';
import { PawnButton } from '../StartButton';
import { PUZZLE_ART } from '../../lib/art';
import { relativeTime } from '../../lib/format';
import { puzzlePath, PUZZLE_MISSED, PUZZLE_MIXED, PUZZLE_STORM, PUZZLE_STREAK, PUZZLE_TODAY, PUZZLE_WEAK } from '../../lib/routes';
import type { PuzzleAttempt, PuzzleCatalog, PuzzleTheme } from '../../types';
import { signed } from './words';

const PERSONAL = 'from-your-games';
const percent = (part: number, whole: number) => whole ? Math.round(part / whole * 100) : 0;

// ── Today's set ───────────────────────────────────────────────────────────

const UNIT = 52, KNOB = 9;
/** One piece of the strip: a knob on its right side, a hole on its left, straight edges at both ends. */
function piecePath(i: number, total: number) {
  const x = i * UNIT, right = x + UNIT, mid = UNIT / 2;
  const knob = i < total - 1 ? `V${mid - 6}c${KNOB} -7 ${KNOB + 5} 1 ${KNOB + 5} 6s-5 13 -${KNOB + 5} 6V${UNIT}` : `V${UNIT - 9}a9 9 0 0 1 -9 9`;
  const hole = i ? `H${x}V${mid + 6}c${KNOB} 7 ${KNOB + 5} -1 ${KNOB + 5} -6s-5 -13 -${KNOB + 5} -6V0` : 'H9a9 9 0 0 1 -9 -9V9a9 9 0 0 1 9 -9';
  return `M${i ? x : 9} 0H${i < total - 1 ? right : right - 9}${i < total - 1 ? '' : 'a9 9 0 0 1 9 9'}${knob}${hole}Z`;
}

/** The set as one long jigsaw: each solved puzzle puts a golden piece in. */
function Strip({ done, total }: { done: number; total: number }) {
  const { t } = useTranslation('puzzles');
  return (
    <svg className="today-strip" viewBox={`-2 -2 ${total * UNIT + 4} ${UNIT + 10}`} role="img" aria-label={t('today.progress', { done, total })}>
      {Array.from({ length: total }, (_, i) => (
        <g key={i} className={i < done ? 'in' : i === done ? 'next' : undefined} style={{ animationDelay: `${0.25 + i * 0.09}s` }}>
          <path className="piece-edge" d={piecePath(i, total)} transform="translate(0 5)" />
          <path className="piece" d={piecePath(i, total)} />
        </g>
      ))}
    </svg>
  );
}

export function TodayScene({ today }: { today: NonNullable<PuzzleCatalog['today']> }) {
  const { t } = useTranslation('puzzles');
  const { done, total } = today;
  const finished = done >= total;
  return (
    <section className={finished ? 'today-scene finished' : 'today-scene'} aria-labelledby="today-puzzles">
      <img className="today-cloud a" src="art/home/cloud-long.webp" alt="" width="320" height="320" />
      <img className="today-cloud b" src="art/home/cloud-puff.webp" alt="" width="320" height="320" />
      <svg className="today-hills" viewBox="0 0 1200 200" preserveAspectRatio="none" aria-hidden="true">
        <path className="far" d="M0 92C180 20 330 34 520 88S880 128 1200 40V200H0Z" />
        <path className="near" d="M0 128C230 82 470 156 720 132S1050 84 1200 112V200H0Z" />
      </svg>
      <img className="today-island" src={finished ? 'art/home/rook-nap.webp' : 'art/home/puzzles.webp'} alt=""
        width={finished ? 320 : 640} height={finished ? 320 : 640} fetchPriority="high" />
      <div className="today-words">
        <h2 id="today-puzzles">{finished ? t('today.done') : t('today.title')}</h2>
        <Strip done={done} total={total} />
        {finished ? <Link className="button" to={puzzlePath(PUZZLE_TODAY)}>{t('today.finish')}</Link>
          : <PawnButton to={puzzlePath(PUZZLE_TODAY)}>{t('room.start', { number: done + 1 })}</PawnButton>}
      </div>
    </section>
  );
}

// ── The shelf ─────────────────────────────────────────────────────────────

function Thing({ slug, name, tip, children }: { slug: string; name: string; tip: string; children?: ReactNode }) {
  return (
    <li>
      <Link to={puzzlePath(slug)} data-tip={tip}>
        <img src={PUZZLE_ART[slug]} alt="" width="256" height="256" />
        <strong>{name}</strong>
        {children && <span>{children}</span>}
      </Link>
    </li>
  );
}

export function Shelf({ catalog }: { catalog: PuzzleCatalog }) {
  const { t } = useTranslation('puzzles');
  const mine = catalog.themes.find(theme => theme.slug === PERSONAL && theme.count > theme.attempted);
  // The server picks the weak themes (puzzles.weak_themes), the same ones the "weak" batch draws from.
  const weak = (catalog.weak ?? []).flatMap(slug => catalog.themes.filter(theme => theme.slug === slug));
  const best = (mode: 'streak' | 'storm') => catalog.runs?.[mode]?.best ?? 0;
  const rated = [t('room.ratedTip'),
    ...(catalog.week ? [t('overview.week', { delta: signed(catalog.week) })] : []),
    ...(catalog.rated && catalog.solved_first != null ? [t('room.firstTry', { percent: percent(catalog.solved_first, catalog.rated) })] : [])];
  return (
    <nav className="puzzle-shelf" aria-label={t('overview.modesLabel')}>
      <ul>
        <Thing slug={PUZZLE_MIXED} name={t('room.rated')} tip={rated.join(' ')}>{catalog.rating}</Thing>
        <Thing slug={PUZZLE_STREAK} name={t('room.streak')} tip={t('run.streakRules')}>{best('streak') > 0 && t('run.best', { best: best('streak') })}</Thing>
        <Thing slug={PUZZLE_STORM} name={t('room.storm')} tip={t('run.stormRules')}>{best('storm') > 0 && t('run.best', { best: best('storm') })}</Thing>
        {catalog.missed > 0 && <Thing slug={PUZZLE_MISSED} name={t('overview.retry')} tip={t('room.missedTip')}>{t('room.waiting', { count: catalog.missed })}</Thing>}
        {mine && <Thing slug={mine.slug} name={t('groups.yours')} tip={mine.summary}>{t('room.left', { count: mine.count - mine.attempted })}</Thing>}
        {weak.length > 0 && <Thing slug={PUZZLE_WEAK} name={t('titles.weak')} tip={weak.map(theme => theme.title).join(', ')} />}
      </ul>
    </nav>
  );
}

// ── The ideas ─────────────────────────────────────────────────────────────

/** Squares in a row of the board. */
const FILES = 6;
const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -FILES, ArrowDown: FILES };

export function Ideas({ catalog }: { catalog: PuzzleCatalog }) {
  const { t } = useTranslation('puzzles');
  const [params, setParams] = useSearchParams();
  const board = useRef<HTMLDivElement>(null);
  const themes = catalog.themes.filter(theme => theme.slug !== PERSONAL);
  const of = (slug?: string | null) => themes.find(theme => theme.slug === slug);
  // The one in the address, else the one most worth it, else the first.
  const picked = of(params.get('idea')) ?? of(catalog.weak?.[0]) ?? themes[0];
  const [touched, setTouched] = useState(false);
  if (!picked) return null;

  function pick(theme: PuzzleTheme) {
    setTouched(true);
    const next = new URLSearchParams(params);
    next.set('idea', theme.slug);
    setParams(next, { replace: true, preventScrollReset: true });
  }
  function onKey(event: KeyboardEvent) {
    const step = STEPS[event.key];
    const target = step && themes[themes.indexOf(picked) + step];
    if (!target) return;
    event.preventDefault();
    pick(target);
    board.current?.querySelectorAll<HTMLElement>('[role="radio"]')[themes.indexOf(target)]?.focus();
  }
  const size = Math.ceil(themes.length / FILES) * FILES;
  return (
    <section className="ideas" aria-labelledby="ideas-title">
      <h2 id="ideas-title">{t('room.ideas')}</h2>
      <div className="idea-note" aria-live="polite">
        <img key={picked.slug} className={touched ? 'hop' : undefined} src={PUZZLE_ART[picked.slug]} alt="" width="256" height="256" />
        <div>
          <h3>{picked.title}</h3>
          <p>{picked.summary}</p>
          {picked.attempted > 0 && <small>{t('room.tried', { tried: picked.attempted, count: picked.count, percent: percent(picked.solved_first, picked.attempted) })}</small>}
        </div>
        <Link className="button" to={puzzlePath(picked.slug)}>{t('room.practise')}</Link>
      </div>
      <div ref={board} className="idea-board" role="radiogroup" aria-labelledby="ideas-title" onKeyDown={onKey}>
        {Array.from({ length: size }, (_, i) => {
          const theme = themes[i];
          const shade = (Math.floor(i / FILES) + i % FILES) % 2 ? 'dark' : 'light';
          return theme ? (
            <button key={theme.slug} type="button" role="radio" className={shade} aria-checked={theme === picked} aria-label={theme.title}
              data-tip={theme.title} tabIndex={theme === picked ? 0 : -1} onClick={() => pick(theme)}>
              <img src={PUZZLE_ART[theme.slug]} alt="" width="256" height="256" loading="lazy" />
            </button>
          ) : <span key={i} className={shade} />;
        })}
      </div>
    </section>
  );
}

// ── The last puzzles ──────────────────────────────────────────────────────

/** How the last ones went, one mark each. A tap opens the puzzle again. */
const LAST = 12;

export function LastPuzzles({ attempts }: { attempts: PuzzleAttempt[] }) {
  const { t } = useTranslation('puzzles');
  if (!attempts.length) return null;
  return (
    <section className="last-puzzles" aria-labelledby="last-puzzles-title">
      <h2 id="last-puzzles-title">{t('room.last')}</h2>
      <ol>
        {attempts.slice(0, LAST).map((attempt, i) => {
          const solved = attempt.result === 'solved', tried = attempt.misses ?? [];
          const said = [solved ? t('attempt.solved') : t('attempt.missed'), attempt.themes?.join(', ') || t('attempt.puzzle'),
            tried.length > 0 && t('attempt.tried', { moves: tried.join(', ') }), attempt.rated && !!attempt.delta && signed(attempt.delta),
            attempt.at && relativeTime(attempt.at)].filter(Boolean).join(' · ');
          return (
            <li key={`${attempt.id}-${attempt.at}-${i}`}>
              <Link className={attempt.result} to={puzzlePath(PUZZLE_MIXED, attempt.id)} aria-label={said} data-tip={said}><Glyph name={solved ? 'check' : 'cross'} /></Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The room before the puzzles have loaded: everything has its place already. */
export function RoomWaiting({ label }: { label: string }) {
  const [late, setLate] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setLate(true), 900); return () => clearTimeout(timer); }, []);
  return (
    <div className="puzzle-room waiting" role="status" aria-label={label}>
      <div className="room-main"><div className="today-scene">{late && <p>{label}</p>}</div><div className="puzzle-shelf" /></div>
      <div className="ideas"><div className="idea-note" /><div className="idea-board" /></div>
    </div>
  );
}
