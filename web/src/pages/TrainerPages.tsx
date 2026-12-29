// /train/mistakes/:id — replay an analyzed game and find a better move at each of your errors.
// /train/guess/:master/:game — replay a legend's game and guess their moves (trainer.py).
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { ChessBoard } from '../components/ChessBoard';
import '../styles/_lesson-screen.scss';
import '../styles/_puzzles.scss';
import '../styles/_practice-browser.scss';
import { judgeMove, useEngine, usePosition, type MoveJudgement } from '../hooks/useChess';
import { useMasters } from '../hooks/useMasters';
import { legendFigure } from '../data/legends';
import { useNarration } from '../hooks/useNarration';
import { usePlanning } from '../hooks/usePlanning';
import { useSounds } from '../hooks/useSounds';
import { api } from '../lib/api';
import { gradeIcon } from '../lib/grades';
import { gamePath, guessPath } from '../lib/routes';
import { sanText } from '../lib/notation';
import { saysWhy, whyItFails } from '../lib/whyItFails';
import { useGameData, useToast } from '../state/AppData';
import { ExplainMove, useCoachReady } from '../components/CoachExplain';
import { PuzzleFrame } from '../components/puzzles/PuzzleStage';
import { KeyMove } from '../components/ReviewSummary';
import { Mascot, type MascotPose } from '../components/Reward';
import type { Color, Grade, Judgment, Move } from '../types';
import { LessonFooter } from './LessonsPage/LessonChrome';
import { TeacherRow, type BubbleTone } from './LessonsPage/TeacherRow';

const NO_MOVES: Move[] = [];

export interface MistakeStop {
  /** No class: a chance let go that was no error by itself ("miss"). */
  ply: number; move_number: number; class: Judgment | null; played: string; played_san: string;
  fen: string; best: string; best_san: string;
}
interface Walkthrough {
  id: string | number; initialFen: string; moves: Move[]; mistakes: MistakeStop[];
  user_color: Color | null; opponent: string | null; date: string | null;
  progress: { best: number; total: number; runs: number } | null;
}
interface Answer { kind: 'found' | 'missed' | 'same' | 'shown'; move?: Move; judge?: MoveJudgement }

const REPLAY_STEP_MS = 350;
const LEAD_IN = 4; // half-moves shown before a mistake
const OPPONENT_DELAY_MS = 600;

const turnAt = (initialFen: string, ply: number): Color =>
  ((initialFen.split(' ')[1] === 'b' ? 1 : 0) + ply) % 2 ? 'black' : 'white';

function useLoad<T>(path: string | null) {
  const [state, setState] = useState<{ path: string | null; data: T | null; error: string | null }>({ path: null, data: null, error: null });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!path) return;
    setState({ path, data: null, error: null });
    const controller = new AbortController();
    api<T>(path, undefined, controller.signal)
      .then(data => setState({ path, data, error: null }))
      .catch(error => { if (!controller.signal.aborted) setState({ path, data: null, error: (error as Error).message }); });
    return () => controller.abort();
  }, [path, attempt]);
  const fresh = state.path === path;
  return { data: fresh ? state.data : null, error: fresh ? state.error : null, retry: () => setAttempt(n => n + 1) };
}

/** Why each slip went wrong and the rule to take from it, in Rooky's words, by ply (coach_lessons.slips).
 *  Nice to have: without them the page still has the moves and their grades. */
function useReasons(id: string) {
  const { data } = useLoad<{ slips?: { ply: number; line: string; idea: string; seek?: { rule: string } | null }[] }>(`api/games/${encodeURIComponent(id)}/coach`);
  // The idea guards your own pieces. A free one you walked past has a rule of its own.
  return useMemo(() => new Map((data?.slips ?? []).map(slip => [slip.ply, { line: slip.line, rule: slip.seek?.rule ?? slip.idea }])), [data]);
}
type Reasons = ReturnType<typeof useReasons>;

export function MistakesPage() {
  const { t } = useTranslation('trainer');
  const { id = '' } = useParams();
  const path = `api/trainer/mistakes/${encodeURIComponent(id)}`;
  const { data, error, retry } = useLoad<Walkthrough>(path);
  // The inaccuracies are a round of their own, offered once the big ones are done.
  const all = useLoad<Walkthrough>(data ? `${path}?inaccuracies=1` : null).data;
  const [small, setSmall] = useState(false);
  const reasons = useReasons(id);

  useEffect(() => { document.body.dataset.page = 'train'; }, []);

  if (error || !data) {
    return (
      <PuzzleFrame title={t('mistakes.title')} exit={{ label: t('mistakes.backToGame'), to: gamePath(id) }}>
        {error ? <p className="puzzles-empty" role="alert">{error} <button type="button" className="text-button" onClick={retry}>{t('tryAgain')}</button></p>
          : <p className="puzzles-empty" role="status">{t('loading')}</p>}
      </PuzzleFrame>
    );
  }
  const big = new Set(data.mistakes.map(stop => stop.ply));
  const smaller = all?.mistakes.filter(stop => !big.has(stop.ply)) ?? [];
  return (
    <section id="trainer-mistakes" aria-label={t('mistakes.label')}>
      <Walk key={`${id}-${small}`} data={data} stops={small ? smaller : data.mistakes} reasons={reasons}
        smaller={small ? 0 : smaller.length} onSmaller={() => setSmall(true)} saves={!small} />
    </section>
  );
}

const leadIn = (stop: MistakeStop | undefined) => Math.max(0, (stop?.ply ?? 1) - 1 - LEAD_IN);

/** One mistake at a time, on the puzzles' screen: what you played and why it failed, and the position to do better in. */
function Walk({ data, stops, reasons, smaller, onSmaller, saves }: {
  data: Walkthrough; stops: MistakeStop[]; reasons: Reasons;
  /** How many inaccuracies are left for a second round. */
  smaller: number; onSmaller: () => void;
  /** The first round's score is kept as the game's best. */
  saves: boolean;
}) {
  const { t } = useTranslation('trainer');
  const { t: tPuzzle } = useTranslation('puzzles');
  const { t: tLesson } = useTranslation('lessons');
  const toast = useToast();
  const navigate = useNavigate();
  const coach = useNarration();
  const sounds = useSounds();
  const { engineAvailable } = useGameData();
  const explains = useCoachReady();
  const [index, setIndex] = useState(0);
  const [cursor, setCursor] = useState(() => leadIn(stops[0]));
  const [outcomes, setOutcomes] = useState<(boolean | null)[]>(() => stops.map(() => null));
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [preview, setPreview] = useState<Move[]>([]);
  const [hinted, setHinted] = useState(false);
  const [details, setDetails] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(data.progress);
  const posted = useRef(false);
  /** The try on the board. An engine answer that comes after it was taken back is dropped. */
  const turn = useRef(0);

  const stop = stops[index] ?? null;
  const done = index >= stops.length;
  const target = stop ? stop.ply - 1 : data.moves.length;
  const shownMoves = useMemo(() => data.moves.slice(0, cursor), [data.moves, cursor]);
  const { board, current } = usePosition(data.initialFen, [...shownMoves, ...preview]);
  const over = answer?.kind === 'found' || answer?.kind === 'shown';
  const { result } = useEngine(data.initialFen, shownMoves, over && answer.move?.uci !== stop?.best && engineAvailable, 100);
  const replaying = cursor !== target || !current;
  const planning = usePlanning(board);
  const found = outcomes.filter(Boolean).length;

  // The last moves before the mistake play by themselves, so you see how it came about.
  useEffect(() => {
    if (cursor === target || done) return;
    const timer = setTimeout(() => setCursor(c => Math.min(c + 1, target)), REPLAY_STEP_MS);
    return () => clearTimeout(timer);
  }, [cursor, target, done]);

  useEffect(() => {
    if (!done || posted.current || !stops.length || !saves) return;
    posted.current = true;
    api<{ best: number; total: number; runs: number }>('api/trainer/mistakes/result', { gameId: data.id, found, total: stops.length })
      .then(setSaved).catch(e => toast((e as Error).message));
  }, [done, data.id, found, saves, stops.length, toast]);

  const clear = () => { turn.current++; setBusy(false); setAnswer(null); setPreview([]); setDetails(false); };
  const go = (to: number) => { coach.stop(); clear(); setHinted(false); setIndex(to); setCursor(leadIn(stops[to])); };
  function settle(result: boolean, next: Answer) {
    // The first try is the one that counts.
    setOutcomes(list => list.map((v, i) => (i === index && v === null ? result : v)));
    setAnswer(next);
  }

  async function play(uci: string) {
    if (!stop || answer || replaying || busy) return;
    const lead = data.moves.slice(0, stop.ply - 1);
    if (uci === stop.played) {
      const move = { uci, san: stop.played_san };
      sounds.wrong();
      setPreview([move]);
      return settle(false, { kind: 'same', move });
    }
    const mine = ++turn.current;
    if (uci === stop.best) {
      // The review knows this one already. The engine is only asked what the opponent answers.
      const move = { uci, san: stop.best_san };
      sounds.correct();
      setPreview([move]);
      settle(true, { kind: 'found', move });
      judgeMove(data.initialFen, lead, uci, uci)
        .then(judge => { if (mine === turn.current) setAnswer(found => found && { ...found, judge }); }, () => { /* only the reply */ });
      return;
    }
    setBusy(true);
    setPreview([{ uci, san: uci }]);
    try {
      const judged = await judgeMove(data.initialFen, lead, uci, stop.best);
      if (mine !== turn.current) return;
      const move = { uci, san: judged.line[0] ?? uci }, good = judged.verdict === 'good';
      if (good) sounds.correct(); else sounds.wrong();
      // A move that fails shows what answers it.
      setPreview(!good && judged.uci[1] ? [move, { uci: judged.uci[1], san: judged.line[1] }] : [move]);
      settle(good, { kind: good ? 'found' : 'missed', move, judge: judged });
    } catch (e) {
      if (mine !== turn.current) return;
      setPreview([]);
      toast((e as Error).message);
    } finally { if (mine === turn.current) setBusy(false); }
  }

  function help() {
    if (!stop) return;
    if (!hinted) { clear(); return setHinted(true); }
    const best = { uci: stop.best, san: stop.best_san };
    setPreview([best]);
    settle(false, { kind: 'shown', move: best });
  }

  const frame = (body: ReactNode) => (
    <PuzzleFrame title={t('mistakes.title')} exit={{ label: t('mistakes.backToGame'), to: gamePath(data.id) }}
      middle={stops.length ? (
        <div className="lesson-bars" role="img" aria-label={`${Math.min(index + 1, stops.length)} / ${stops.length}`}>
          {stops.map((s, i) => <span key={s.ply} className={i === index ? 'current' : outcomes[i] ? 'solved' : outcomes[i] === false ? 'missed' : ''} />)}
        </div>
      ) : undefined}
      end={stops.length ? <span className="lesson-top-count" aria-hidden="true">{Math.min(index + 1, stops.length)} / {stops.length}</span> : undefined}>
      {body}
    </PuzzleFrame>
  );
  const more = smaller > 0 && <button type="button" className="button" onClick={onSmaller}>{t('mistakes.smaller', { count: smaller })}</button>;
  const back = { label: t('mistakes.backToGame'), to: gamePath(data.id) };

  if (!stops.length) {
    return frame(<>
      <div className="lesson-done puzzle-done">
        <Mascot pose="trophy" size={132} />
        <h2>{t('mistakes.none')}</h2>
        {more}
      </div>
      <LessonFooter tone="correct" primary={back} />
    </>);
  }
  const moveTitle = (s: MistakeStop) => t('games:game.keyMomentMove', { move: s.move_number, san: sanText(s.played_san) });
  if (done) {
    return frame(<>
      <div className="lesson-done puzzle-done" id="mistakes-summary">
        <Mascot pose={found === stops.length ? 'trophy' : found ? 'proud' : 'hug'} size={132} />
        <h2>{t('mistakes.summary', { found, total: stops.length })}</h2>
        {saves && saved && saved.best > found && <p className="done-sub">{t('mistakes.previous', saved)}</p>}
        <ol className="mistakes-list">
          {stops.map((s, i) => (
            <li key={s.ply}><KeyMove grade={s.class ?? 'miss'} title={moveTitle(s)}
              detail={outcomes[i] ? t('mistakes.right') : t('mistakes.best', { best: sanText(s.best_san) })}
              onOpen={() => navigate(gamePath(data.id, s.ply), { state: { fromCoach: true } })} /></li>
          ))}
        </ol>
        {more}
      </div>
      <LessonFooter tone="correct" primary={back} secondary={[{ label: t('mistakes.restart'), onClick: () => {
        posted.current = false;
        setOutcomes(stops.map(() => null));
        go(0);
      } }]} />
    </>);
  }

  const side = turnAt(data.initialFen, stop.ply - 1);
  const flipped = (data.user_color ?? side) === 'black';
  const grade: Grade = stop.class ?? 'miss';
  const reason = reasons.get(stop.ply);
  const best = { uci: stop.best, san: stop.best_san };
  // What there is to look back at: the move you played, the better one and what follows it.
  const line = answer?.move?.uci === stop.best ? answer.judge : result?.lines[0] && { uci: result.lines[0].uci, line: result.lines[0].moves };
  const views: [string, Move[]][] = [
    [t('playedMove'), [{ uci: stop.played, san: stop.played_san }]],
    ...(answer?.kind === 'found' && answer.move && answer.move.uci !== stop.best ? [[t('tryMove'), [answer.move]] as [string, Move[]]] : []),
    [t('bestMove'), [best]],
    ...(line?.uci?.[0] === stop.best && line.uci[1] ? [[t('response'), [best, { uci: line.uci[1], san: line.line[1] }]] as [string, Move[]]] : []),
  ];

  const strong = { strong: <strong /> };
  const said = (key: string, values: object) => <Trans t={t} i18nKey={`mistakes.${key}`} values={values} components={strong} />;
  const tag = (
    <span className="grade-tag"><img src={gradeIcon(grade)} alt="" width="24" height="24" />{t(`games:game.gradeTable.${grade}`)}
      <small>{t('mistakes.move', { number: stop.move_number })}</small></span>
  );
  function say(): { pose: MascotPose; tone?: BubbleTone; tag: ReactNode; text: ReactNode } {
    const san = answer?.move && sanText(answer.move.san);
    if (answer?.kind === 'found') return { pose: 'clap', tone: 'good', tag: t('mistakes.right'),
      text: <>{answer.move?.uci === stop.best ? said('foundBest', { move: san }) : said('foundAlso', { move: san, best: sanText(stop.best_san) })} {reason?.rule}</> };
    if (answer?.kind === 'shown') return { pose: 'nod', tag: t('mistakes.shown'), text: <>{said('foundBest', { move: san })} {reason?.rule}</> };
    if (answer?.kind === 'same') return { pose: 'confused', tone: 'bad', tag: t('mistakes.wrong'), text: said('same', { move: san }) };
    if (answer) return { pose: 'confused', tone: 'bad', tag: t('mistakes.wrong'),
      text: <>{said('missed', { move: san })} {answer.judge && saysWhy(answer.judge) && whyItFails(tLesson, answer.judge, tLesson(side === 'white' ? 'side.black' : 'side.white'))}</> };
    if (busy) return { pose: 'ready', tag, text: t('mistakes.checking') };
    if (replaying) return { pose: 'ready', tag, text: t('mistakes.replaying') };
    if (!engineAvailable) return { pose: 'point-board', tag, text: <>{said('prompt', { played: sanText(stop.played_san) })} {reason?.line} {t('noEngine')}</> };
    if (hinted) return { pose: 'idea', tone: 'hint', tag, text: <Trans t={tPuzzle} i18nKey="solver.hint" components={strong} /> };
    return { pose: 'point-board', tag, text: <>{said('prompt', { played: sanText(stop.played_san) })} {reason?.line} {t('mistakes.find')}</> };
  }
  const rooky = say();

  return frame(<>
    <div className="lesson-stage">
      <div className="lesson-board">
        <ChessBoard board={board} flipped={flipped} planning={planning} lastMove={preview.at(-1)?.uci ?? data.moves[cursor - 1]?.uci ?? null}
          movable={answer || replaying || !engineAvailable ? false : side} onMove={play} busy={busy}
          annotations={hinted && !answer ? [{ from: stop.best.slice(0, 2), to: stop.best.slice(0, 2) }] : []} />
      </div>
      <aside className={`lesson-aside${details ? ' show-details' : ''}`} aria-live="polite">
        <TeacherRow pose={rooky.pose} tone={rooky.tone} tag={rooky.tag} speaking={coach.speaking} onListen={text => coach.speak({ narration: text })}>
          {rooky.text}
        </TeacherRow>
        {over ? (
          <div className="puzzle-details" id="puzzle-details">
            <ExplainMove fen={stop.fen} move={stop.played_san} open={details}>
              {text => <TeacherRow pose="point-board" tag={tag} speaking={coach.speaking}
                onListen={said => coach.speak({ narration: said })}>{text}</TeacherRow>}
            </ExplainMove>
            <div className="practice-tools mistake-views">
              {views.map(([label, moves]) => {
                const key = moves.map(move => move.uci).join(' ');
                return <button key={key} type="button" aria-pressed={key === preview.map(move => move.uci).join(' ')}
                  onClick={() => setPreview(moves)}><span>{label}</span> {sanText(moves.at(-1)?.san ?? '')}</button>;
              })}
            </div>
            {(answer?.kind === 'shown' || answer?.move?.uci !== stop.best) && (
              <div className="lesson-actions"><button className="text-button" type="button" onClick={clear}>{t('mistakes.retry')}</button></div>
            )}
          </div>
        ) : stops.length > 1 && (
          <section className="lesson-in-this">
            <ol className="mistakes-list">
              {stops.map((s, i) => (
                <li key={s.ply}><KeyMove grade={s.class ?? 'miss'} title={moveTitle(s)} current={i === index} onOpen={() => go(i)}
                  detail={outcomes[i] ? t('mistakes.right') : t(`games:game.gradeTable.${s.class ?? 'miss'}`)} /></li>
              ))}
            </ol>
          </section>
        )}
      </aside>
    </div>
    <LessonFooter tone={answer?.kind === 'found' ? 'correct' : answer && !over ? 'wrong' : 'neutral'}
      primary={over ? { label: index + 1 < stops.length ? t('mistakes.next') : t('mistakes.finish'), onClick: () => go(index + 1) }
        : answer ? { label: t('mistakes.retry'), onClick: clear } : { label: tLesson('play.makeMove'), disabled: true }}
      secondary={over ? [{ label: details ? tPuzzle('solver.less') : explains ? t('mistakes.why') : tPuzzle('solver.more'), onClick: () => setDetails(v => !v), expanded: details, controls: 'puzzle-details' }] : []}
      hint={over ? undefined : {
        label: hinted ? tPuzzle('solver.showSolution') : tPuzzle('solver.hintButton'), word: hinted ? tPuzzle('solver.solutionWord') : tPuzzle('solver.hintButton'),
        used: Number(hinted), total: 2, onClick: help, disabled: replaying || busy,
      }} />
  </>);
}

// ---- Guess the move ----

interface MasterGameRow { index: number; white: string; black: string; side: Color; year: number | null; result: string; event: string; moves: number; best: number | null }
interface MasterGames { master: { id: string; name: string }; games: MasterGameRow[] }
interface MasterGame {
  index: number; master: string; name: string; side: Color; initialFen: string; moves: Move[];
  white: string; black: string; year: number | null; result: string; event: string;
  progress: { best: number; runs: number } | null;
}
interface GuessResult {
  exact: boolean; critical: boolean; san: string; master: string; master_san: string;
  best: string; best_san: string; points: number; loss: number;
}

const GUESS_POINTS = 10;
const LIST_LIMIT = 60;

export function GuessMovePage() {
  const { t } = useTranslation('trainer');
  const { master, game } = useParams();
  useEffect(() => { document.body.dataset.page = 'train'; }, []);
  const index = game !== undefined && /^\d+$/.test(game) ? Number(game) : undefined;
  return (
    <section id="trainer-guess" className="train" aria-label={t('guess.label')}>
      <header className="lesson-header">
        <h2>{t('guess.title')}</h2>
        {master && <Link className="text-button" to={guessPath()}>{t('guess.allLegends')}</Link>}
      </header>
      {!master ? <LegendPicker /> : index === undefined ? <GameList master={master} /> : <GuessGame key={`${master}/${index}`} master={master} index={index} />}
    </section>
  );
}

// Keep only one unfinished public master game in this tab. Store the next
// unanswered ply so a critical move cannot be scored twice after a reload.
const RESUME_KEY = 'torre-master-drill-v1';
interface Checkpoint {
  master: string; index: number; white: string; black: string;
  playing: Color; cursor: number; total: number;
  score: { points: number; max: number; critical: number };
}

function readCheckpoint(): Checkpoint | null {
  try {
    const item: Checkpoint = JSON.parse(sessionStorage.getItem(RESUME_KEY) ?? 'null');
    if (!item || !['white', 'black'].includes(item.playing) || typeof item.master !== 'string'
        || typeof item.white !== 'string' || typeof item.black !== 'string'
        || ![item.index, item.total, item.cursor, item.score.points, item.score.max, item.score.critical].every(v => Number.isSafeInteger(v) && v >= 0)
        || item.cursor >= item.total || item.score.points > item.score.max) return null;
    return item;
  } catch { return null; }
}

function ResumeLink() {
  const { t } = useTranslation('trainer');
  const [saved] = useState(readCheckpoint);
  return saved && <Link className="button primary" to={guessPath(saved.master, saved.index)}>
    {t('resumeGuess', { ...saved, number: Math.floor(saved.cursor / 2) + 1 })}
  </Link>;
}

function LegendPicker() {
  const { t } = useTranslation('trainer');
  const { masters, loaded } = useMasters();
  if (!loaded) return <p className="train-empty" role="status">{t('loading')}</p>;
  if (!masters.length) return <p className="train-empty">{t('guess.noLegends')}</p>;
  return (
    <section className="lesson-group">
      <ResumeLink />
      <p className="train-prompt">{t('guess.pickLegend')}</p>
      <div className="lesson-cards">
        {masters.map(m => {
          const portrait = legendFigure(m.id);
          return <Link key={m.id} className="lesson-card" to={guessPath(m.id)}>
            {portrait && <img className="card-art" src={portrait} alt="" width="72" height="72" loading="lazy" />}
            <span className="lesson-meta">{t('guess.legendGames', { count: m.games })}</span>
            <h3>{m.name}</h3>
          </Link>;
        })}
      </div>
    </section>
  );
}

function GameList({ master }: { master: string }) {
  const { t } = useTranslation('trainer');
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const { data, error, retry } = useLoad<MasterGames>(`api/trainer/masters/${encodeURIComponent(master)}`);
  if (error) return <p className="train-empty" role="alert">{error} <button type="button" className="text-button" onClick={retry}>{t('tryAgain')}</button></p>;
  if (!data) return <p className="train-empty" role="status">{t('loading')}</p>;
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = data.games.filter(g => {
    const text = `${g.white} ${g.black} ${g.event} ${g.year ?? ''}`.toLowerCase();
    return words.every(w => text.includes(w));
  });
  const random = () => { if (matches.length) navigate(guessPath(master, matches[Math.floor(Math.random() * matches.length)].index)); };
  return (
    <section className="lesson-group" aria-labelledby="guess-games-title">
      <h3 id="guess-games-title">{data.master.name}</h3>
      <div className="train-actions">
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} aria-label={t('guess.search')} placeholder={t('guess.search')} />
        <button type="button" className="button primary" onClick={random} disabled={!matches.length}>{t('guess.random')}</button>
      </div>
      <p className="train-detail">{t('guess.matches', { shown: Math.min(LIST_LIMIT, matches.length), total: matches.length })}</p>
      <div className="lesson-cards">
        {matches.slice(0, LIST_LIMIT).map(g => (
          <Link key={g.index} className="lesson-card" to={guessPath(master, g.index)}>
            <span className="lesson-meta">{t('guess.gameMeta', { event: g.event || '?', year: g.year ?? '?', moves: g.moves, result: g.result })}</span>
            <h3>{t('guess.vs', { white: g.white, black: g.black })}</h3>
            {g.best != null && <span className="lesson-status">{t('guess.best', { score: g.best })}</span>}
          </Link>
        ))}
      </div>
    </section>
  );
}

function GuessGame({ master, index }: { master: string; index: number }) {
  const { t } = useTranslation('trainer');
  const toast = useToast();
  const { engineAvailable } = useGameData();
  const { data, error, retry } = useLoad<MasterGame>(`api/trainer/masters/${encodeURIComponent(master)}/${index}`);
  const [side, setSide] = useState<Color | null>(null);
  const [started, setStarted] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [score, setScore] = useState({ points: 0, max: 0, critical: 0 });
  const [feedback, setFeedback] = useState<GuessResult | null>(null);
  const [paused, setPaused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<{ best: number; runs: number; improved?: boolean } | null>(null);
  const posted = useRef(false);

  const [checkpoint] = useState(readCheckpoint);
  const resume = data && checkpoint && checkpoint.master === master && checkpoint.index === index &&
    checkpoint.total === data.moves.length && checkpoint.white === data.white && checkpoint.black === data.black ? checkpoint : null;
  const moves = data?.moves ?? NO_MOVES;
  const initialFen = data?.initialFen ?? '';
  const playing: Color = side ?? data?.side ?? 'white';
  const finished = started && !!data && cursor >= moves.length;
  const turn = data ? turnAt(initialFen, cursor) : 'white';
  const shownMoves = useMemo(() => moves.slice(0, cursor), [moves, cursor]);
  const { board, current } = usePosition(initialFen, shownMoves, !!data);
  const planning = usePlanning(board);

  useEffect(() => { if (data) setSaved(data.progress); }, [data]);

  useEffect(() => {
    if (!started || !data) return;
    const next = cursor + Number(paused);
    try {
      if (next >= moves.length) sessionStorage.removeItem(RESUME_KEY);
      else {
        const snapshot: Checkpoint = { master, index, white: data.white, black: data.black, playing, cursor: next, score, total: moves.length };
        sessionStorage.setItem(RESUME_KEY, JSON.stringify(snapshot));
      }
    } catch { /* Private browsing can disable storage. */ }
  }, [started, data, master, index, playing, cursor, paused, score, moves.length]);

  // The other side's moves play themselves.
  useEffect(() => {
    if (!started || paused || finished || turn === playing) return;
    const timer = setTimeout(() => setCursor(c => c + 1), OPPONENT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [started, paused, finished, turn, playing, cursor]);

  useEffect(() => {
    if (!finished || posted.current || !score.max) return;
    posted.current = true;
    api<{ best: number; runs: number; improved: boolean }>('api/trainer/masters/result', { masterId: master, index, score: score.points, max: score.max })
      .then(setSaved).catch(e => toast((e as Error).message));
  }, [finished, master, index, score, toast]);

  const guess = useCallback(async (uci: string) => {
    if (!data || !current || busy || paused || finished || turn !== playing) return;
    setBusy(true);
    try {
      const result = await api<GuessResult>('api/trainer/guess', {
        initialFen, moves: moves.slice(0, cursor).map(m => m.uci), move: uci, expected: moves[cursor].uci });
      setScore(s => ({ points: s.points + result.points, max: s.max + GUESS_POINTS, critical: s.critical + (result.critical ? 1 : 0) }));
      setFeedback(result);
      if (result.critical) setPaused(true);
      else setCursor(c => c + 1);
    } catch (e) { toast((e as Error).message); }
    finally { setBusy(false); }
  }, [data, current, busy, paused, finished, turn, playing, initialFen, moves, cursor, toast]);

  if (error) return <p className="train-empty" role="alert">{error} <button type="button" className="text-button" onClick={retry}>{t('tryAgain')}</button></p>;
  if (!data) return <p className="train-empty" role="status">{t('loading')}</p>;

  const player = playing === 'white' ? data.white : data.black;
  const strong = { strong: <strong /> };
  const restart = () => {
    posted.current = false;
    setCursor(0); setScore({ points: 0, max: 0, critical: 0 }); setFeedback(null); setPaused(false); setStarted(true);
  };
  const heading = (
    <p className="train-source">{t('guess.vs', { white: data.white, black: data.black })} · {t('guess.gameMeta', { event: data.event || '?', year: data.year ?? '?', moves: Math.ceil(moves.length / 2), result: data.result })}</p>
  );

  let panel;
  if (!started) {
    panel = <>
      {heading}
      <label className="train-prompt">{t('guess.playAs')}{' '}
        <select value={playing} onChange={e => setSide(e.target.value as Color)}>
          <option value="white">{data.white}</option>
          <option value="black">{data.black}</option>
        </select>
      </label>
      {!engineAvailable && <p className="train-detail">{t('noEngine')}</p>}
      <div className="train-actions">
        {resume && <button type="button" className="button primary" disabled={!engineAvailable} onClick={() => {
          setSide(resume.playing); setCursor(resume.cursor); setScore(resume.score); setStarted(true);
        }}>{t('resumeGuess', { ...resume, number: Math.floor(resume.cursor / 2) + 1 })}</button>}
        <button className={resume ? 'button' : 'button primary'} type="button" onClick={restart} disabled={!engineAvailable}>{t('guess.start')}</button>
      </div>
    </>;
  } else if (finished) {
    const percent = score.max ? Math.round((100 * score.points) / score.max) : 0;
    panel = <div id="guess-summary">
      {heading}
      <h3>{t('guess.doneTitle')}</h3>
      <p>{t('guess.done', { score: score.points, max: score.max, percent })}</p>
      {score.critical > 0 && <p className="train-detail">{t('guess.criticalCount', { count: score.critical })}</p>}
      {saved?.improved && <p className="train-verdict correct">{t('guess.newBest')}</p>}
      {saved && <p className="train-detail">{t('guess.previous', saved)}</p>}
      <div className="train-actions">
        <button className="button primary" type="button" onClick={restart}>{t('guess.again')}</button>
        <Link className="text-button" to={guessPath(master)}>{t('guess.otherGame')}</Link>
      </div>
    </div>;
  } else {
    let said = null;
    if (feedback) {
      const values = { move: feedback.san, master: feedback.master_san, player, loss: feedback.loss, points: feedback.points };
      said = <p className={`train-verdict ${feedback.points >= GUESS_POINTS / 2 ? 'correct' : 'missed'}`}>
        <Trans t={t} i18nKey={feedback.exact ? 'guess.exact' : feedback.loss ? 'guess.close' : 'guess.better'} values={values} components={strong} /></p>;
    }
    panel = <>
      {heading}
      <p className="train-source" id="guess-score">{t('guess.score', { score: score.points, max: score.max })}</p>
      {said}
      {paused && feedback ? <>
        <p className="train-prompt"><Trans t={t} i18nKey="guess.critical" values={{ master: feedback.master_san }} components={strong} /></p>
        <div className="train-actions">
          <button className="button primary" type="button" onClick={() => { setPaused(false); setCursor(c => c + 1); }}>{t('guess.continue')}</button>
        </div>
      </> : <p className="train-prompt">{turn === playing && current
        ? <Trans t={t} i18nKey="guess.yourTurn" values={{ player }} components={strong} />
        : t('guess.waiting')}</p>}
    </>;
  }

  const masterMove = paused && feedback ? feedback.master : null;
  return (
    <div className="train-layout">
      <div className="train-board-column">
        <ChessBoard board={board} flipped={playing === 'black'} planning={planning} lastMove={moves[cursor - 1]?.uci ?? null}
          movable={started && current && !finished && !paused && !busy && turn === playing && engineAvailable ? playing : false}
          onMove={guess} busy={busy} bestMove={masterMove} />
      </div>
      <aside className="train-panel" aria-live="polite">{panel}</aside>
    </div>
  );
}
