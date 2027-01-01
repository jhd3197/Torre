// The Coach page, from /api/coach/home (coach_home.py): the one weakness you work on now. On a piece of ground stands
// the coach's board with the slips from your own games, Rooky with a sentence or two about them, and a sign with the
// weakness and the others you could work on. In front of it are the opponents of your last games. Below, the steps
// that fix it. Everything comes from one loop: the skill ledger feeds the focus, and every answer goes back into it.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AnalysisBanner } from './AnalysisBanner';
import { CoachCard, type CoachState } from './CoachCard';
import { Confetti } from './Confetti';
import { CursorRook } from './CursorRook';
import { Glyph } from './Glyph';
import { MiniBoard } from './MiniBoard';
import { Mascot } from './Reward';
import { RookSpeaker } from './RookSpeaker';
import { PawnButton } from './StartButton';
import { GameLine } from './weakness/GameLine';
import { DemoBoard, Ground } from './weakness/Ground';
import { MomentBoard } from './weakness/MomentBoard';
import { FixTrail } from './weakness/FixTrail';
import { fixSteps, nextStep } from './weakness/fixSteps';
import { api } from '../lib/api';
import { lessonArt } from '../lib/art';
import { START_FEN } from '../lib/format';
import { gamePath } from '../lib/routes';
import { useAnalysis, useToast } from '../state/AppData';
import type { Color } from '../types';

export type SkillTrend = 'better' | 'worse' | 'steady' | 'new';

export interface SkillRow {
  skill: string; family: string; name: string; title: string; idea: string;
  mastery: number; confidence: number; trend: SkillTrend; events: number;
  week: { ok: number; missed: number; games_missed: number };
  evidence: { src: string; at: string; ref: { game?: string; ply?: number; opponent?: string | null; puzzle?: string } }[];
}

interface GameRef { game: string; date: string | null; opponent: string | null; bot: string | null }

/** A slip in one of your games. `allowed`: your move let the opponent do it. `missed`: you could have done it yourself. */
export interface SkillMoment extends GameRef {
  ply: number; kind: 'missed' | 'allowed'; number: number; fen: string; color: Color; move: string; san: string;
  reply: string | null; reply_san: string | null; before: number; after: number;
  /** Rooky's recorded sentence about it, and what to do next time. */
  line: string; rule: string;
  solved: boolean;
}

export interface FocusRow extends SkillRow {
  since: string; start: number; pinned: boolean; themes: string[]; lessons: string[];
  fresh: { count: number; ok: number; pct: number | null };
  goal: { count: number; pct: number };
  /** Your newest analyzed games, oldest first. Empty for a skill that games cannot show. */
  history: (GameRef & { ok: boolean; ply: number | null })[];
  /** The slip of each of those games, newest first. */
  moments: SkillMoment[];
  slips: { total: number; solved: number };
  practice: { count: number; ok: number };
  /** Since it became the focus: a game with Rooky at the board, and the games without him. */
  watched: boolean;
  alone: { games: number; clean: number } | null;
}

export interface SessionCardData {
  slug: string; title: string; summary: string; skill: string | null; steps: number; minutes: number; step: number;
  completed: string | null; kinds: string[];
}

export interface GameLessonCard {
  slug: string; game: string; opponent: string | null; date: string | null; result: number | null;
  color: string | null; moments: number; skills: string[]; completed: string | null; step: number;
}

export interface CoachHomeData {
  day: string;
  briefing: string[];
  /** What Rooky says on this page, in recorded lines. */
  says: string[];
  focus: FocusRow[];
  session: SessionCardData | null;
  changes: { kind: 'graduated' | 'added' | 'expired'; skill: string; title: string }[];
  graduated: { skill: string; on: string; title: string }[];
  skills: SkillRow[];
  games: GameLessonCard[];
  hasGames: boolean;
}

export function useCoachHome() {
  const [home, setHome] = useState<CoachHomeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback((signal?: AbortSignal) =>
    api<CoachHomeData>('api/coach/home', undefined, signal)
      .then(data => { setHome(data); setError(null); })
      .catch(e => { if (!signal?.aborted) setError((e as Error).message); }), []);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);
  return { home, error, load, setHome };
}

export function CoachHome({ coach }: { coach: CoachState }) {
  const { home, error, load, setHome } = useCoachHome();
  const running = !!useAnalysis().analysis?.running;
  const ran = useRef(running);
  // Games read while you wait here can bring the first weakness, or another one.
  useEffect(() => {
    if (ran.current && !running) void load();
    ran.current = running;
  }, [running, load]);
  if (!home) return <Waiting error={error} retry={() => void load()} />;
  if (!home.hasGames || !home.focus.length) return <FirstGames says={home.says} />;
  return <Weakness key={home.focus[0].skill} home={home} setHome={setHome}><CoachCard state={coach} /></Weakness>;
}

const Empty = () => <DemoBoard><MiniBoard fen={START_FEN} /></DemoBoard>;

function Waiting({ error, retry }: { error: string | null; retry: () => void }) {
  const { t } = useTranslation('coach');
  return (
    <Ground className="is-empty" board={<Empty />}>
      <div className="ground-notice" role={error ? 'alert' : 'status'}>
        <Mascot pose={error ? 'confused' : 'magnify'} size={190} />
        <p>{error ? t('fix.failed') : t('fix.loading')}</p>
        {error && <button type="button" className="button primary" onClick={retry}>{t('fix.retry')}</button>}
      </div>
    </Ground>
  );
}

/** Nothing to look at yet: a game is what the coach needs, or a look at the ones you have. */
function FirstGames({ says }: { says: string[] }) {
  const { t } = useTranslation('coach');
  const { analysis } = useAnalysis();
  if (analysis?.running || analysis?.remaining) return (
    <Ground className="is-empty" board={<Empty />}>
      <div className="ground-notice">
        <Mascot pose={analysis.running ? 'magnify' : 'study'} size={190} />
        {!analysis.running && <p>{t('fix.unread', { count: analysis.remaining })}</p>}
        <AnalysisBanner plain />
      </div>
    </Ground>
  );
  return (
    <Ground className="is-empty" board={<Empty />}>
      <RookSpeaker lines={says} figure={<CursorRook size={190} />} />
      <div className="ground-actions">
        <Link className="button primary" to="/play/bots">{t('fix.play')}</Link>
        <Link className="button" to="/import">{t('fix.import')}</Link>
      </div>
    </Ground>
  );
}

function Weakness({ home, setHome, children }: { home: CoachHomeData; setHome: (home: CoachHomeData) => void; children: ReactNode }) {
  const { t } = useTranslation('coach');
  const toast = useToast();
  const top = home.focus[0], { moments, history } = top;
  // The moment on the board; it counts as picked once the player chose it, and then Rooky talks about it.
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState(false);
  const [round, setRound] = useState(0);
  const moment = moments.at(at);
  const pick = (index: number) => { setAt((index + moments.length) % moments.length); setPicked(true); };
  const choose = (skill: string) =>
    api<CoachHomeData>('api/coach/focus', { action: 'choose', skill }).then(setHome).catch(e => toast((e as Error).message));

  const steps = fixSteps(home, t);
  const next = nextStep(steps);
  const graduated = home.changes.some(change => change.kind === 'graduated');
  const words = moment && (picked || home.says.length < 2) ? [moment.line, moment.rule] : home.says;
  const often = (row: FocusRow) => {
    const count = row.history.filter(game => !game.ok).length;
    return row.history.length ? t('fix.often', { count, total: row.history.length }) : null;
  };
  const others = home.focus.slice(1);

  return (
    <div className="coach-fix">
      {graduated && <Confetti />}
      <Ground
        board={moment ? (
          <DemoBoard caption={<>
            {moments.length > 1 && <button type="button" className="demo-turn" aria-label={t('fix.previous')} onClick={() => pick(at + 1)}><Glyph name="left" /></button>}
            <Link to={gamePath(moment.game, moment.ply)} state={{ fromCoach: true, returnTo: '/coach' }}>
              {moment.opponent ? t('fix.moment', { opponent: moment.opponent, move: moment.number }) : t('fix.momentNoName', { move: moment.number })}</Link>
            <button type="button" className="demo-turn is-again" aria-label={t('fix.again')} data-tip={t('fix.again')} onClick={() => setRound(round + 1)}><Glyph name="again" /></button>
            {moments.length > 1 && <button type="button" className="demo-turn" aria-label={t('fix.next')} onClick={() => pick(at - 1)}><Glyph name="right" /></button>}
          </>}>
            <MomentBoard key={`${moment.game}:${moment.ply}:${round}`} moment={moment} />
          </DemoBoard>
        ) : <DemoBoard><img className="demo-picture" src={lessonArt(top.skill, null, { kind: 'session', skill: top.skill, game: null })} alt="" width="400" height="400" /></DemoBoard>}
        sign={
          <div className="ground-sign">
            <div className="sign-plank is-now"><h2>{top.title}</h2>{often(top) && <p>{often(top)}</p>}</div>
            {others.length > 0 && <div className="sign-others" role="group" aria-label={t('fix.choices')}>
              {others.map(row => (
                <button key={row.skill} type="button" className="sign-plank" onClick={() => void choose(row.skill)} aria-label={t('fix.choose', { skill: row.title })}>
                  <strong>{row.title}</strong>{often(row) && <small>{t('fix.count', { count: row.history.filter(game => !game.ok).length, total: row.history.length })}</small>}
                </button>
              ))}
            </div>}
          </div>
        }
        line={<GameLine history={history} open={moment?.game ?? null} onOpen={game => pick(moments.findIndex(m => m.game === game))} />}>
        <RookSpeaker lines={words} autoKey={picked ? null : `coach:${home.day}`} figure={graduated ? <Mascot pose="trophy" size={190} /> : <CursorRook size={190} />} />
        {next && <PawnButton className="ground-next" to={next.to} state={next.state}>{next.action}</PawnButton>}
      </Ground>
      <FixTrail steps={steps} />
      {children}
    </div>
  );
}
