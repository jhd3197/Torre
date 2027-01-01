// /puzzles: today's set, rated puzzles by theme from the Lichess database (puzzles.py) with every miss tracked,
// and the unrated Streak and Storm runs. PuzzleStage is the one screen they are all solved on.
import '../styles/_lesson-screen.scss';
import '../styles/_puzzles.scss';
import '../styles/_puzzle-room.scss';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { PuzzleFrame, PuzzleStage } from '../components/puzzles/PuzzleStage';
import { Stuck } from '../components/Stuck';
import { Place } from '../components/story/Place';
import { Ideas, LastPuzzles, RoomWaiting, Shelf, TodayScene } from '../components/puzzles/Room';
import { TodaysPuzzles } from '../components/puzzles/TodaysPuzzles';
import { showRatings } from '../lib/settings';
import { api } from '../lib/api';
import { puzzlePath, PUZZLE_MISSED, PUZZLE_MIXED, PUZZLE_STORM, PUZZLE_STREAK, PUZZLE_TODAY, PUZZLE_WEAK } from '../lib/routes';
import { useToast } from '../state/AppData';
import type { Puzzle, PuzzleCatalog, PuzzleRunMode, PuzzleRunResult } from '../types';
import { LessonFooter } from './LessonsPage/LessonChrome';
import { Mascot } from '../components/Reward';
import { usePageTitle } from '../hooks/usePageTitle';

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

function themeTitle(t: TFunction<'puzzles'>, catalog: PuzzleCatalog | null, theme: string) {
  if (theme === PUZZLE_MIXED) return t('titles.mixed');
  if (theme === PUZZLE_MISSED) return t('titles.missed');
  if (theme === PUZZLE_WEAK) return t('titles.weak');
  if (isRun(theme)) return t(`titles.${theme}`);
  return catalog?.themes.find(th => th.slug === theme)?.title ?? t('titles.fallback');
}

// ── The room everything starts from ────────────────────────────────────────

function Overview() {
  const { t } = useTranslation('puzzles');
  const { catalog, error, load } = useCatalog();
  let body;
  if (error) body = <Stuck action={{ label: t('overview.tryAgain'), onClick: load }}>{error}</Stuck>;
  else if (!catalog) body = <RoomWaiting label={t('overview.loading')} />;
  else if (!catalog.total) body = <p className="puzzles-empty"><Trans t={t} i18nKey="overview.notInstalled" components={{ code: <code /> }} /></p>;
  else body = (
    <div className="puzzle-room">
      <div className="room-main">
        {catalog.today && <TodayScene today={catalog.today} />}
        <Shelf catalog={catalog} />
        <LastPuzzles attempts={catalog.recent} />
        {catalog.problems.length > 0 && (
          <details className="lesson-problems">
            <summary>{t('overview.problems', { count: catalog.problems.length })}</summary>
            <ul>{catalog.problems.map(p => <li key={p}>{p}</li>)}</ul>
          </details>
        )}
      </div>
      <Ideas catalog={catalog} />
    </div>
  );
  return <><h1 className="sr-only">{t('page.label')}</h1>{body}</>;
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
  usePageTitle({ title });
  let body;
  if (error) body = <Stuck action={{ label: t('overview.tryAgain'), onClick: error.again }}>{error.said}</Stuck>;
  else if (empty) {
    const all = { label: t('stream.allPuzzles'), to: puzzlePath() };
    body = (
      <>
        <Place category="tactics" className="lesson-done puzzle-done">
          <Mascot pose="happy" size={120} />
          <h2>{theme === PUZZLE_MISSED ? t('stream.emptyMissedTitle') : t('stream.emptyAllTitle')}</h2>
          <p className="done-sub">{theme === PUZZLE_MISSED ? t('stream.emptyMissedBody') : t('stream.emptyAllBody')}</p>
        </Place>
        {theme === PUZZLE_MIXED ? <LessonFooter primary={all} />
          : <LessonFooter primary={{ label: t('stream.ratedPuzzles'), to: puzzlePath(PUZZLE_MIXED) }} secondary={[all]} />}
      </>
    );
  } else if (!puzzle) body = <p className="puzzles-empty" role="status">{t('stream.loading')}</p>;
  else body = <PuzzleStage key={puzzle.id} puzzle={puzzle} onResult={r => setRating(r.rating)}
    next={{ label: t('solver.nextPuzzle'), onClick: () => void pick(puzzle.id), disabled: picking || puzzle.id !== id }} />;

  return (
    <PuzzleFrame title={title} exit={{ label: t('stream.allPuzzles'), to: puzzlePath() }}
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
  usePageTitle({ title: t(`titles.${mode}`) });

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
  if (error) body = <Stuck action={{ label: t('overview.tryAgain'), onClick: start }}>{error}</Stuck>;
  else if (over) {
    body = (
      <>
        <Place category="tactics" className="lesson-done puzzle-done" id="puzzle-run-over">
          <Mascot pose={over.result?.new_best ? 'happy' : 'thinking'} size={120} />
          <h2>{t(mode === PUZZLE_STREAK ? 'run.over' : left ? 'run.stormOver' : 'run.timeUp')}</h2>
          <p className="done-sub">
            {t('run.final', { count: over.score })}
            {over.tried && over.answer && <> {t('run.missedMove', { tried: over.tried, answer: over.answer })}</>}
          </p>
          {over.result && over.result.best > 0 && <p className="done-review">{over.result.new_best ? t('run.newBest') : t('run.best', { best: over.result.best })}</p>}
        </Place>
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
    <PuzzleFrame title={t(`titles.${mode}`)}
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
