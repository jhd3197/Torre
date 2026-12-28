// /puzzles: today's set, rated puzzles by theme from the Lichess database (puzzles.py) with every miss tracked,
// and the unrated Streak and Storm runs. PuzzleStage is the one screen they are all solved on.
import '../styles/_lesson-screen.scss';
import '../styles/_puzzles.scss';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { LeaderboardLink } from '../components/LeaderboardLink';
import { Segments } from '../components/Segments';
import { PuzzleFrame, PuzzleStage } from '../components/puzzles/PuzzleStage';
import { TodayBars } from '../components/puzzles/TodayBars';
import { TodaysPuzzles } from '../components/puzzles/TodaysPuzzles';
import { signed } from '../components/puzzles/words';
import { showRatings } from '../lib/settings';
import { api } from '../lib/api';
import { relativeTime } from '../lib/format';
import { puzzlePath, PUZZLE_MISSED, PUZZLE_MIXED, PUZZLE_STORM, PUZZLE_STREAK, PUZZLE_TODAY, PUZZLE_WEAK } from '../lib/routes';
import { useToast } from '../state/AppData';
import type { Puzzle, PuzzleAttempt, PuzzleCatalog, PuzzleRunMode, PuzzleRunResult, PuzzleTheme } from '../types';
import { LessonFooter } from './LessonsPage/LessonChrome';
import { Mascot } from '../components/Reward';
import { PUZZLE_ART } from '../lib/art';
import { usePageTitle } from '../hooks/usePageTitle';
import { Glyph } from '../components/Glyph';

const STORM_SECONDS = 180;
const STORM_PENALTY = 10; // seconds off the Storm clock for a wrong move
const isRun = (theme?: string): theme is PuzzleRunMode => theme === PUZZLE_STREAK || theme === PUZZLE_STORM;

export function PuzzlesPage() {
  const { theme, id } = useParams();
  const { t } = useTranslation('puzzles');
  useEffect(() => { document.body.dataset.page = 'puzzles'; }, []);
  return (
    <section id="puzzles" className="puzzles" aria-label={t('page.label')}>
      {isRun(theme) ? <PuzzleRun key={theme} mode={theme} />
        : theme === PUZZLE_TODAY ? <TodaysPuzzles />
        : theme ? <PuzzleStream key={theme} theme={theme} id={id} /> : <Overview />}
    </section>
  );
}

function useCatalog() {
  const [catalog, setCatalog] = useState<PuzzleCatalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    try { setCatalog(await api<PuzzleCatalog>('api/puzzles')); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  return { catalog, error, load };
}

const percent = (part: number, whole: number) => whole ? Math.round(part / whole * 100) : 0;

function themeTitle(t: TFunction<'puzzles'>, catalog: PuzzleCatalog | null, theme: string) {
  if (theme === PUZZLE_MIXED) return t('titles.mixed');
  if (theme === PUZZLE_MISSED) return t('titles.missed');
  if (theme === PUZZLE_WEAK) return t('titles.weak');
  if (isRun(theme)) return t(`titles.${theme}`);
  return catalog?.themes.find(th => th.slug === theme)?.title ?? t('titles.fallback');
}

// ── Overview ───────────────────────────────────────────────────────────────

type ThemeFilter = 'all' | 'started' | 'new';
const FILTERS: ThemeFilter[] = ['all', 'started', 'new'];
const FILTER_LABEL = { all: 'overview.filterAll', started: 'overview.filterStarted', new: 'overview.filterNew' } as const;

function Overview() {
  const { t } = useTranslation('puzzles');
  const { catalog, error, load } = useCatalog();
  let body;
  if (error) body = <p className="puzzles-empty" role="alert">{error} <button type="button" className="text-button" onClick={load}>{t('overview.tryAgain')}</button></p>;
  else if (!catalog) body = <p className="puzzles-empty" role="status">{t('overview.loading')}</p>;
  else if (!catalog.total) body = <p className="puzzles-empty"><Trans t={t} i18nKey="overview.notInstalled" components={{ code: <code /> }} /></p>;
  else body = <OverviewBody catalog={catalog} />;
  return (
    <div className="puzzles-overview">
      <header className="puzzles-heading">
        <h1 className="puzzles-title">{t('page.label')}</h1>
        <LeaderboardLink metric="puzzles" />
      </header>
      {body}
    </div>
  );
}

function OverviewBody({ catalog }: { catalog: PuzzleCatalog }) {
  const { t } = useTranslation('puzzles');
  const [showRules, setShowRules] = useState(false);
  const [params, setParams] = useSearchParams();
  const filter = FILTERS.find(key => key === params.get('status')) ?? 'all';
  const query = params.get('search') ?? '';
  const update = (name: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const mine = catalog.themes.find(theme => theme.slug === 'from-your-games' && theme.count > theme.attempted);
  // The server picks the weak themes (puzzles.weak_themes), the same ones the "weak" batch draws from.
  const weak = (catalog.weak ?? []).flatMap(slug => catalog.themes.filter(th => th.slug === slug));
  const words = query.trim().toLowerCase();
  const shown = catalog.themes.filter(th =>
    (filter === 'all' || (filter === 'started') === th.attempted > 0)
    && (!words || `${th.title} ${th.summary}`.toLowerCase().includes(words)));
  const total = catalog.themes.length;
  const solved = catalog.recent.filter(a => a.result === 'solved').length;
  const best = (mode: PuzzleRunMode) => catalog.runs?.[mode].best ?? 0;

  return (
    <>
      {catalog.today && <TodayCard today={catalog.today} />}
      <div className="puzzle-top">
        <RatingCard catalog={catalog} />
        <nav className="puzzle-modes" aria-label={t('overview.modesLabel')}>
          <Link className="puzzle-go" to={puzzlePath(PUZZLE_MIXED)}>
            <img src={PUZZLE_ART[PUZZLE_MIXED]} alt="" width="44" height="44" />
            <span><strong>{t('overview.solveRated')}</strong><small>{t('overview.solveRatedSub', { rating: catalog.rating })}</small></span>
          </Link>
          <ModeTile to={puzzlePath(PUZZLE_MISSED)} art={PUZZLE_ART[PUZZLE_MISSED]} warm title={t('overview.retry')}
            sub={catalog.missed ? t('overview.retryDue', { count: catalog.missed }) : t('overview.retryNone')} />
          <ModeTile to={puzzlePath(PUZZLE_STREAK)} art={PUZZLE_ART.streak} title={t('titles.streak')} hint={t('run.streakRules')}
            sub={best(PUZZLE_STREAK) ? t('overview.streakSub', { best: best(PUZZLE_STREAK) }) : t('overview.streakNew')} />
          <ModeTile to={puzzlePath(PUZZLE_STORM)} art={PUZZLE_ART.storm} warm title={t('titles.storm')} hint={t('run.stormRules')}
            sub={best(PUZZLE_STORM) ? t('overview.stormSub', { best: best(PUZZLE_STORM) }) : t('overview.stormNew')} />
          {mine && <ModeTile to={puzzlePath(mine.slug)} title={mine.title} art={PUZZLE_ART[mine.slug]}
            sub={t('personalFresh', { total: mine.count - mine.attempted, missed: mine.missed })} />}
          {weak.length > 0 && <ModeTile to={puzzlePath(PUZZLE_WEAK)} art={PUZZLE_ART[PUZZLE_WEAK]} title={t('titles.weak')} sub={weak.map(th => th.title).join(', ')} />}
          <button type="button" className={`puzzle-rules-toggle${weak.length ? ' wide' : ''}`} aria-expanded={showRules} aria-controls="puzzle-rules" onClick={() => setShowRules(v => !v)}>
            {showRules ? t('overview.hideRules') : t('overview.showRules')} <span aria-hidden="true"><Glyph name={showRules ? 'up' : 'down'} /></span>
          </button>
        </nav>
      </div>

      {showRules && (
        <div className="puzzle-rules" id="puzzle-rules">
          {(['first', 'help', 'miss', 'runs'] as const).map(key => (
            <div key={key}><strong>{t(`overview.rules.${key}Title`)}</strong><p>{t(`overview.rules.${key}Text`)}</p></div>
          ))}
        </div>
      )}

      <div className="puzzle-tools">
        <Segments className="bots-segments puzzle-filter" role="group" aria-label={t('overview.filterLabel')}>
          {FILTERS.map(key => (
            <button key={key} type="button" aria-pressed={filter === key} className={filter === key ? 'selected' : ''} onClick={() => update('status', key === 'all' ? '' : key)}>{t(FILTER_LABEL[key])}</button>
          ))}
        </Segments>
        <input type="search" className="puzzle-search" value={query} onChange={e => update('search', e.target.value)}
          placeholder={t('overview.search')} aria-label={t('overview.searchLabel')} />
        <span className="puzzle-count" role="status">
          {shown.length === total ? t('overview.themeCount', { count: total }) : t('overview.themesShown', { shown: shown.length, total })}
        </span>
      </div>

      {catalog.groups.map(group => {
        const items = shown.filter(th => th.group === group);
        return items.length > 0 && (
          <section key={group} className="puzzle-group" aria-labelledby={`puzzles-${group}`}>
            <div className="puzzle-group-head">
              <h2 id={`puzzles-${group}`}>{t(`groups.${group}` as const)}</h2>
              <span>{t('overview.themeCount', { count: items.length })}</span>
            </div>
            <div className="puzzle-cards">{items.map(th => <ThemeCard key={th.slug} theme={th} />)}</div>
          </section>
        );
      })}
      {shown.length === 0 && <p className="puzzle-no-match">{t('overview.noMatch')}</p>}

      {catalog.recent.length > 0 && (
        <section className="puzzle-history" aria-labelledby="puzzle-history-title">
          <div className="puzzle-group-head">
            <h2 id="puzzle-history-title">{t('overview.recentTitle')}</h2>
            <span className="puzzle-count">{t('overview.recentSummary', { solved, missed: catalog.recent.length - solved })}</span>
          </div>
          <ol>{catalog.recent.map((a, i) => <AttemptRow key={`${a.id}-${a.at}-${i}`} attempt={a} />)}</ol>
        </section>
      )}

      {catalog.problems.length > 0 && (
        <details className="lesson-problems">
          <summary>{t('overview.problems', { count: catalog.problems.length })}</summary>
          <ul>{catalog.problems.map(p => <li key={p}>{p}</li>)}</ul>
        </details>
      )}
    </>
  );
}

/** The day's set, first on the page: a bar per puzzle and the way in. */
function TodayCard({ today }: { today: NonNullable<PuzzleCatalog['today']> }) {
  const { t } = useTranslation('puzzles');
  const { done, total } = today;
  const finished = done >= total;
  return (
    <Link className={`puzzle-today${finished ? ' done' : ''}`} to={puzzlePath(PUZZLE_TODAY)}>
      <Mascot pose={finished ? 'happy' : 'ready'} size={84} />
      <span className="puzzle-today-text">
        <strong>{t('today.title')}</strong>
        <small>{finished ? t('today.cardDone') : done ? t('today.progress', { done, total }) : t('today.card', { count: total })}</small>
        <TodayBars done={done} total={total} />
      </span>
      <span className="puzzle-today-go">{finished ? t('today.finish') : done ? t('today.resume') : t('today.start')}</span>
    </Link>
  );
}

function RatingCard({ catalog }: { catalog: PuzzleCatalog }) {
  const { t } = useTranslation('puzzles');
  const firstTries = catalog.themes.reduce((sum, th) => sum + th.solved_first, 0);
  const week = catalog.week ?? 0;
  return (
    <div className="puzzle-rating-card">
      <div className="puzzle-rating-main">
        <span className="puzzle-label">{t('overview.ratingLabel')}</span>
        <strong id="puzzle-rating">{catalog.rating}</strong>
        <span className="puzzle-sub">
          {catalog.rated ? t('overview.ratedCount', { count: catalog.rated }) : t('overview.provisional')}
          {week !== 0 && <> · <span className={week > 0 ? 'up' : 'down'}>{t('overview.week', { delta: signed(week) })}</span></>}
        </span>
      </div>
      <Trend points={catalog.trend} />
      {catalog.rated > 0 && (
        <dl className="puzzle-rating-stats">
          <div><dt>{t('overview.firstTry')}</dt><dd>{percent(firstTries, catalog.rated)}%</dd></div>
          {catalog.avg_seconds != null && <div><dt>{t('overview.avgSolve')}</dt><dd>{t('attempt.seconds', { seconds: catalog.avg_seconds })}</dd></div>}
        </dl>
      )}
    </div>
  );
}

function ModeTile({ to, art, title, sub, hint, warm }: { to: string; art?: string; title: string; sub: string; hint?: string; warm?: boolean }) {
  return (
    <Link className="puzzle-mode" to={to} title={hint}>
      <span className={`puzzle-mode-art${warm ? ' warm' : ''}`}>{art && <img src={art} alt="" width="26" height="26" />}</span>
      <span><strong>{title}</strong><small>{sub}</small></span>
    </Link>
  );
}

function Trend({ points }: { points: number[] }) {
  const { t } = useTranslation('puzzles');
  if (points.length < 2) return null;
  const low = Math.min(...points), high = Math.max(...points), span = high - low || 1;
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${(i / (points.length - 1) * 300).toFixed(1)} ${(76 - (p - low) / span * 70).toFixed(1)}`).join(' ');
  return (
    <svg className="puzzle-trend" viewBox="0 0 300 80" preserveAspectRatio="none" role="img" aria-label={t('trend.label', { count: points.length, from: points[0], to: points.at(-1) })}>
      <path className="area" d={`${line} L300 80 L0 80 Z`} />
      <path className="line" d={line} />
    </svg>
  );
}

function ThemeCard({ theme }: { theme: PuzzleTheme }) {
  const { t } = useTranslation('puzzles');
  const stats = { tried: theme.attempted, percent: percent(theme.solved_first, theme.attempted), missed: theme.missed };
  const started = theme.attempted > 0;
  return (
    <Link className={`puzzle-card${started ? ' started' : ''}`} to={puzzlePath(theme.slug)}>
      <span className="puzzle-card-head">
        <span className="puzzle-card-art">{PUZZLE_ART[theme.slug] && <img src={PUZZLE_ART[theme.slug]} alt="" width="40" height="40" loading="lazy" />}</span>
        <span>
          <h3>{theme.title}</h3>
          <span className="puzzle-card-meta">{t('themeCard.meta', { count: theme.count, low: theme.low, high: theme.high })}</span>
        </span>
      </span>
      <p>{theme.summary}</p>
      <span className="puzzle-card-progress" aria-hidden="true"><i style={{ width: `${percent(theme.attempted, theme.count)}%` }} /></span>
      <span className="puzzle-card-foot">
        <span className="puzzle-card-status">{started ? t(theme.missed ? 'themeCard.statusWithMissed' : 'themeCard.status', stats) : t('themeCard.notStarted')}</span>
        <span className="puzzle-card-cta">{started ? t('themeCard.continue') : t('themeCard.start')}</span>
      </span>
    </Link>
  );
}

function AttemptRow({ attempt }: { attempt: PuzzleAttempt }) {
  const { t } = useTranslation('puzzles');
  const solved = attempt.result === 'solved';
  const help = [attempt.hint && t('attempt.hint'), attempt.revealed && t('attempt.solutionShown')].filter(Boolean).join(', ');
  return (
    <li className={`puzzle-attempt ${attempt.result}`}>
      <span className="puzzle-attempt-mark" aria-label={solved ? t('attempt.solved') : t('attempt.missed')}><Glyph name={solved ? 'check' : 'cross'} /></span>
      <span className="puzzle-attempt-what">
        <Link to={puzzlePath(PUZZLE_MIXED, attempt.id)}>{attempt.themes?.join(', ') || t('attempt.puzzle')}</Link>
        {(attempt.misses.length > 0 || help) && (
          <span className="puzzle-attempt-detail">
            {attempt.misses.length > 0 && t('attempt.tried', { moves: attempt.misses.join(', ') })}
            {attempt.misses.length > 0 && help && ' · '}{help}
          </span>
        )}
      </span>
      <span className="puzzle-attempt-meta">{attempt.puzzle_rating}{attempt.seconds != null && ` · ${t('attempt.seconds', { seconds: attempt.seconds })}`} · {relativeTime(attempt.at)}</span>
      <span className={`puzzle-delta${attempt.delta > 0 ? ' up' : attempt.delta < 0 ? ' down' : ''}`}>
        {attempt.rated ? signed(attempt.delta) : t('attempt.unrated')}
      </span>
    </li>
  );
}

// ── Solving ────────────────────────────────────────────────────────────────

function PuzzleStream({ theme, id }: { theme: string; id?: string }) {
  const { t } = useTranslation('puzzles');
  const navigate = useNavigate();
  const { catalog } = useCatalog();
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const ratingsShown = showRatings.use();
  const [picking, setPicking] = useState(false);
  const [empty, setEmpty] = useState(false);
  const [error, setError] = useState<{ said: string; again: () => void } | null>(null);
  const [loads, setLoads] = useState(0);
  useEffect(() => { if (catalog) setRating(r => r ?? catalog.rating); }, [catalog]);

  const pick = useCallback(async (after?: string) => {
    setError(null);
    setPicking(true);
    try {
      const query = new URLSearchParams({ theme, ...(after ? { after } : {}) });
      const next = await api<{ id: string | null }>(`api/puzzles/next?${query}`);
      if (next.id) navigate(puzzlePath(theme, next.id), { replace: !after });
      else setEmpty(true);
    } catch (e) { setError({ said: (e as Error).message, again: () => void pick(after) }); }
    setPicking(false);
  }, [navigate, theme]);

  useEffect(() => { if (!id) void pick(); }, [id, pick]);
  // The solved puzzle stays on the board until the next one has loaded, so nothing flashes in between.
  useEffect(() => {
    if (!id) return;
    let live = true;
    setEmpty(false);
    setError(null);
    api<Puzzle>(`api/puzzles/${encodeURIComponent(id)}`)
      .then(p => { if (live) setPuzzle(p); })
      .catch(e => { if (live) setError({ said: (e as Error).message, again: () => setLoads(n => n + 1) }); });
    return () => { live = false; };
  }, [id, loads]);

  const title = themeTitle(t, catalog, theme);
  usePageTitle({ title, art: PUZZLE_ART[theme] });
  let body;
  if (error) body = <p className="puzzles-empty" role="alert">{error.said} <button type="button" className="text-button" onClick={error.again}>{t('overview.tryAgain')}</button></p>;
  else if (empty) {
    const all = { label: t('stream.allPuzzles'), to: puzzlePath() };
    body = (
      <>
        <div className="lesson-done puzzle-done">
          <Mascot pose="happy" size={120} />
          <h2>{theme === PUZZLE_MISSED ? t('stream.emptyMissedTitle') : t('stream.emptyAllTitle')}</h2>
          <p className="done-sub">{theme === PUZZLE_MISSED ? t('stream.emptyMissedBody') : t('stream.emptyAllBody')}</p>
        </div>
        {theme === PUZZLE_MIXED ? <LessonFooter primary={all} />
          : <LessonFooter primary={{ label: t('stream.ratedPuzzles'), to: puzzlePath(PUZZLE_MIXED) }} secondary={[all]} />}
      </>
    );
  } else if (!puzzle) body = <p className="puzzles-empty" role="status">{t('stream.loading')}</p>;
  else body = <PuzzleStage key={puzzle.id} puzzle={puzzle} onResult={r => setRating(r.rating)}
    next={{ label: t('solver.nextPuzzle'), onClick: () => void pick(puzzle.id), disabled: picking || puzzle.id !== id }} />;

  return (
    <PuzzleFrame kicker={t('page.label')} title={title} exit={{ label: t('stream.allPuzzles'), to: puzzlePath() }}
      end={rating !== null && ratingsShown && <span className="puzzle-top-stat">{t('stream.yourRating', { rating })}</span>}>
      {body}
    </PuzzleFrame>
  );
}

/** Streak (no mistakes, rising difficulty) or Storm (STORM_SECONDS to solve as many as possible): unrated runs. */
function PuzzleRun({ mode }: { mode: PuzzleRunMode }) {
  const { t } = useTranslation('puzzles');
  const toast = useToast();
  const { catalog } = useCatalog();
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [first, setFirst] = useState(true);
  const [score, setScore] = useState(0);
  const [left, setLeft] = useState(STORM_SECONDS);
  const [penalized, setPenalized] = useState(false);
  const [over, setOver] = useState<{ score: number; tried?: string; answer?: string; result?: PuzzleRunResult } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const served = useRef<string[]>([]);
  const points = useRef(0);
  const ended = useRef(false);
  const deadline = useRef(0);
  usePageTitle({ title: t(`titles.${mode}`), art: PUZZLE_ART[mode] });

  const finish = useCallback(async (tried?: string, answer?: string) => {
    if (ended.current) return;
    ended.current = true;
    const final = points.current;
    setOver({ score: final, tried, answer });
    try {
      const result = await api<PuzzleRunResult>('api/puzzles/run', { mode, score: final });
      setOver(o => o && { ...o, result });
    } catch (e) { toast((e as Error).message); }
  }, [mode, toast]);

  // The next puzzle climbs with the number served; none from this run comes back.
  const next = useCallback(async () => {
    setError(null);
    const at = served.current;  // a new list for every run and every puzzle: an answer that comes too late is dropped
    try {
      const query = new URLSearchParams({ run: mode, index: String(served.current.length) });
      if (served.current.length) query.set('exclude', served.current.join(','));
      const found = await api<{ id: string | null }>(`api/puzzles/next?${query}`);
      if (ended.current || served.current !== at) return;
      if (!found.id) return void finish();
      const p = await api<Puzzle>(`api/puzzles/${encodeURIComponent(found.id)}`);
      if (ended.current || served.current !== at) return;
      setFirst(!served.current.length);
      served.current = [...served.current, p.id];
      setPuzzle(p);
    } catch (e) { setError((e as Error).message); }
  }, [mode, finish]);

  const start = useCallback(() => {
    served.current = []; points.current = 0; ended.current = false;
    deadline.current = Date.now() + STORM_SECONDS * 1000;
    setScore(0); setLeft(STORM_SECONDS); setPenalized(false); setOver(null); setPuzzle(null);
    void next();
  }, [next]);
  useEffect(() => { start(); }, [start]);

  useEffect(() => {
    if (mode !== PUZZLE_STORM || over) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setLeft(remaining);
      if (!remaining) void finish();
    }, 250);
    return () => clearInterval(timer);
  }, [mode, over, finish]);

  const run = useMemo(() => ({
    onSolve: () => { points.current += 1; setScore(points.current); setPenalized(false); void next(); },
    onFail: (tried: string, answer: string) => {
      if (mode === PUZZLE_STREAK) return void finish(tried, answer);
      deadline.current -= STORM_PENALTY * 1000;
      setLeft(Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)));
      setPenalized(true);
      void next();
    },
  }), [mode, next, finish]);

  const best = catalog?.runs?.[mode].best ?? 0;
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  let body;
  if (error) body = <p className="puzzles-empty" role="alert">{error} <button type="button" className="text-button" onClick={start}>{t('overview.tryAgain')}</button></p>;
  else if (over) {
    body = (
      <>
        <div className="lesson-done puzzle-done" id="puzzle-run-over">
          <Mascot pose={over.result?.new_best ? 'happy' : 'thinking'} size={120} />
          <h2>{t(mode === PUZZLE_STREAK ? 'run.over' : left ? 'run.stormOver' : 'run.timeUp')}</h2>
          <p className="done-sub">
            {t('run.final', { count: over.score })}
            {over.tried && over.answer && <> {t('run.missedMove', { tried: over.tried, answer: over.answer })}</>}
          </p>
          {over.result && over.result.best > 0 && <p className="done-review">{over.result.new_best ? t('run.newBest') : t('run.best', { best: over.result.best })}</p>}
        </div>
        <LessonFooter primary={{ label: t('run.again'), onClick: start }} secondary={[{ label: t('stream.allPuzzles'), to: puzzlePath() }]} />
      </>
    );
  } else if (!puzzle) body = <p className="puzzles-empty" role="status">{t('stream.loading')}</p>;
  else body = (
    <PuzzleStage key={puzzle.id} puzzle={puzzle} run={run} tag={first && t(mode === PUZZLE_STREAK ? 'overview.streakNew' : 'overview.stormNew')}>
      {first && <p className="puzzle-info puzzle-run-rules">{t(`run.${mode}Rules`)}</p>}
    </PuzzleStage>
  );

  return (
    <PuzzleFrame kicker={t('page.label')} title={t(`titles.${mode}`)}
      exit={over ? { label: t('stream.allPuzzles'), to: puzzlePath() } : { label: t('run.end'), onClick: () => void finish() }}
      end={!over && <>
        {penalized && <span className="puzzle-delta down" role="status">{t('run.penalty', { seconds: STORM_PENALTY })}</span>}
        {mode === PUZZLE_STORM && <span className="puzzle-top-stat puzzle-top-clock" id="puzzle-run-clock" aria-label={t('run.clockLabel', { time: clock })}>{clock}</span>}
        <span className="puzzle-top-stat" id="puzzle-run-score">{t('run.score', { score })}</span>
        {best > 0 && <span className="puzzle-top-best">{t('run.best', { best })}</span>}
      </>}>
      {body}
    </PuzzleFrame>
  );
}
