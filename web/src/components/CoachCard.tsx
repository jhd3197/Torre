// The AI coach from /api/coach (coach.py): an LLM reads a brief of your numbers and answers with a
// headline, strengths, a week's plan and focus areas tied to saved, measurable activities. Without
// Prompture it offers to install it; without a model it offers the AI setup (AiSetupDialog), once on
// its own. Which model writes is Settings > AI's (lib/ai.ts). `useCoach` loads it once for the page:
// the model menu beside the way back and Rooky's report at the end read the same state.
import { isHosted } from '../lib/studio';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { AiSetupDialog } from './ai/AiSetupDialog';
import { StudioSlot } from './StudioSlot';
import { ModelPicker } from './ai/ModelPicker';
import { loadAi, modelName, resetAiStatus, saveAiSettings, type AiSource, type AiView } from '../lib/ai';
import { usePoll } from '../hooks/usePoll';
import { gameDate } from '../lib/gameDay';
import { lessonPath, puzzlePath } from '../lib/routes';
import { Glyph } from './Glyph';
import { Mascot } from './Reward';

export type CoachDrillKind = 'puzzles' | 'lessons' | 'openings' | 'play';

export interface CoachAdvice {
  headline: string;
  strengths: string[];
  focus: { title: string; why: string; drill: { kind: CoachDrillKind; target: string } }[];
  weekly_plan: string[];
}

export interface CoachTask {
  id: string; kind: CoachDrillKind; target: string; title: string; why: string;
  goal: number; progress: number; done: boolean;
}

export interface CoachData {
  tasks?: CoachTask[];
  available: boolean;
  model: string | null;
  /** Where the coach's model came from: its own choice, the default, or picked automatically. */
  source?: AiSource;
  reason: 'off' | 'prompture_missing' | 'no_model' | null;
  /** The one-time AI setup dialog was shown already. */
  setup_seen?: boolean;
  advice: CoachAdvice | null;
  fresh: boolean;
  generated_at: string | null;
  job: { running: boolean; error: string | null };
  install?: { running: boolean; error: string | null; done: boolean };
}

/** A coach answer or a model install takes tens of seconds; a slow check is plenty. */
const COACH_POLL_MS = 3000;
const busy = (data: CoachData) => !!data.job.running || !!data.install?.running;

export const drillPath = ({ kind, target }: { kind: CoachDrillKind; target: string }) =>
  kind === 'puzzles' ? puzzlePath(target || undefined)
    : kind === 'lessons' ? lessonPath(target || undefined)
      : kind === 'openings' ? '/openings'
        : '/play/bots';


export interface CoachState {
  coach: CoachData | null;
  failed: string | null;
  running: boolean;
  load: () => Promise<CoachData | null>;
  post: (path: string, body: object) => Promise<void>;
  chooseModel: (model: string) => Promise<void>;
  /** Install Prompture (Settings > AI's install), then follow it from the coach view. */
  install: () => Promise<void>;
}

export function useCoach(): CoachState {
  const [coach, setCoach] = useState<CoachData | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { schedule, cancel, signal } = usePoll();

  const load = useCallback(async (): Promise<CoachData | null> => {
    const live = signal();
    try {
      const data = await api<CoachData>('api/coach', undefined, live);
      if (live.aborted) return null;
      setCoach(data);
      setFailed(null);
      return data;
    } catch (error) {
      if (!live.aborted) setFailed((error as Error).message);
      return null;
    }
  }, [signal]);

  useEffect(() => { void load(); }, [load]);

  // While a job or an install runs, check back (through a failed check too).
  const follow = useCallback(async () => {
    const data = await load();
    if (!data || busy(data)) schedule(follow, COACH_POLL_MS);
  }, [load, schedule]);
  const running = !!coach && busy(coach);
  useEffect(() => {
    if (running) schedule(follow, COACH_POLL_MS);
    else cancel();
  }, [running, follow, schedule, cancel]);

  const post = useCallback((path: string, body: object) => {
    setFailed(null);
    return api<CoachData>(path, body).then(setCoach).catch((error: Error) => setFailed(error.message));
  }, []);
  // The coach's own model (Settings > AI's "Coach's advice"), then the coach view again.
  const chooseModel = useCallback(async (model: string) => {
    setFailed(null);
    try {
      await saveAiSettings({ features: { coach: model } });
      resetAiStatus();
      await load();
    } catch (error) { setFailed((error as Error).message); }
  }, [load]);
  const install = useCallback(async () => {
    setFailed(null);
    try {
      await api('api/ai/install', {});
      await load();
    } catch (error) { setFailed((error as Error).message); }
  }, [load]);
  return { coach, failed, running, load, post, chooseModel, install };
}

/** What Rooky says about the report while there is none, with the one thing to do about it. */
function Note({ children, alert = false }: { children: ReactNode; alert?: boolean }) {
  return (
    <section className="report-note" role={alert ? 'alert' : undefined}>
      <Mascot pose="notes" size={96} />
      <div>{children}</div>
    </section>
  );
}

/** Rooky's report on your games: what he read, what goes well, and the tasks it leads to. */
export function CoachCard({ state }: { state: CoachState }) {
  const { t, i18n } = useTranslation('coach');
  const { coach, failed, running, load, post, install } = state;

  if (!coach) return failed ? <Note alert><p>{t('loadFailed')}</p>
    <button type="button" className="button" onClick={() => void load()}>{t('retry')}</button></Note> : null;

  // Whoever runs this Torre turned AI off: nothing to set up. A host may offer its own way in.
  if (coach.reason === 'off') return <Note><p>{t('setup.off')}</p><StudioSlot name="ai" /></Note>;

  if (coach.reason === 'prompture_missing') {
    if (isHosted()) return <Note><p>{t('hub.offline')}</p></Note>;
    const progress = coach.install;
    return (
      <Note>
        <p>{t('setup.prompture_missing')}</p>
        {progress?.running
          ? <p role="status">{t('setup.installing')}</p>
          : <button type="button" className="button" onClick={() => void install()}>{t('setup.install')}</button>}
        {(failed ?? progress?.error) && !progress?.running && <p role="alert">{t('setup.installFailed', { error: failed ?? progress?.error })}</p>}
      </Note>
    );
  }

  if (!coach.available) return <NoModel coach={coach} failed={failed} load={load} />;

  const advice = coach.advice, tasks = coach.tasks ?? [];
  const error = failed ?? coach.job.error;
  const write = (
    <button type="button" className="button" disabled={running || coach.fresh} aria-busy={running} onClick={() => void post('api/coach', {})}>
      {running ? t('thinking') : advice ? t('regenerate') : t('ask')}
    </button>
  );
  const trouble = error && !running && <p role="alert">{t('error', { error })}</p>;
  if (!advice) return <Note><p>{t('about')}</p>{write}{trouble}</Note>;

  const written = gameDate(coach.generated_at?.slice(0, 10));
  return (
    <section className="coach-letter" aria-labelledby="coach-notes-title" aria-busy={running}>
      <Mascot pose="notes" size={150} />
      <div className="letter-sheet">
        <h2 id="coach-notes-title">{t('notes.title')}</h2>
        <p className="letter-headline">{advice.headline}</p>
        <div className="letter-parts">
          {advice.strengths.length > 0 && <ul className="letter-good" aria-label={t('strengths')}>
            {advice.strengths.map(line => <li key={line}><Glyph name="check" />{line}</li>)}
          </ul>}
          <ul className="letter-tasks" aria-label={t('focus')}>
            {tasks.length ? tasks.map(task => <Task key={task.id} task={task} />) : advice.focus.map(area => (
              <li key={area.title}><p><strong>{area.title}</strong> {area.why}</p><Link to={drillPath(area.drill)}>{t(`drill.${area.drill.kind}`)}</Link></li>
            ))}
          </ul>
        </div>
        <div className="letter-foot">
          {write}
          <p role="status">{running ? '' : [written && t('savedAt', { date: written.toLocaleDateString(i18n.language || 'en', { day: 'numeric', month: 'long' }) }),
            coach.fresh ? t('saved') : t('stale')].filter(Boolean).join(' ')}</p>
        </div>
        {trouble}
      </div>
    </section>
  );
}

/** No model yet: say so and offer the setup, opening it on its own the first time (then never again). */
function NoModel({ coach, failed, load }: { coach: CoachData; failed: string | null; load: () => Promise<CoachData | null> }) {
  const { t } = useTranslation('coach');
  const [open, setOpen] = useState(!coach.setup_seen);
  useEffect(() => {
    if (!coach.setup_seen) api('api/ai/seen', {}).catch(() => {});
  }, [coach.setup_seen]);
  const close = (saved: boolean) => {
    setOpen(false);
    if (saved) void load();
  };
  return (
    <Note>
      <p>{t('setup.no_model')}</p>
      <button type="button" className="button" onClick={() => setOpen(true)}>{t('setup.button')}</button>
      {failed && <p role="alert">{failed}</p>}
      <AiSetupDialog open={open} onClose={close} />
    </Note>
  );
}

/** One of the report's tasks: what to do, where, and one dot for each time it is asked. */
function Task({ task }: { task: CoachTask }) {
  const { t } = useTranslation('coach');
  return (
    <li data-done={task.done || undefined}>
      <p><strong>{task.title || t(`tasks.kind.${task.kind}`)}</strong> {t(`tasks.goal.${task.kind}`, { count: task.goal })}</p>
      <span className="task-dots" role="img" aria-label={t('tasks.progress', { count: task.progress, goal: task.goal })}>
        {Array.from({ length: Math.min(task.goal, 12) }, (_, i) => <i key={i} data-on={i < task.progress || undefined} />)}
      </span>
      <Link to={drillPath(task)}>{task.done ? t('tasks.again') : t(`drill.${task.kind}`)}</Link>
    </li>
  );
}

/** The header chip naming the coach's model, opening the model picker and a way to the AI settings. */
export function ModelMenu({ state }: { state: CoachState }) {
  const { t } = useTranslation('coach');
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<AiView | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', escape); };
  }, [open]);
  // What can be picked is asked for when the menu first opens.
  useEffect(() => {
    if (open && !view) loadAi().then(setView, () => { /* the settings link still works */ });
  }, [open, view]);

  const { coach, chooseModel } = state;
  if (!coach?.available || !coach.model) return null;
  const name = modelName(coach.model, view?.models);
  // A model on this computer reads better without its provider, and says where it runs.
  const local = /^(ollama|lmstudio)\//.test(coach.model);
  return (
    <div className="coach-model-menu" ref={box}>
      <button type="button" className="coach-chip" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(on => !on)}
        title={t('menu.change')}>
        <span className="coach-chip-dot" aria-hidden="true" />
        {local ? t('menu.local', { model: name }) : name}
      </button>
      {open && <div className="coach-model-panel" role="group" aria-label={t('menu.change')}>
        <p>{coach.source === 'auto' ? t('modelAuto', { model: name }) : t('model', { model: name })}</p>
        {view && <ModelPicker providers={view.providers} value={coach.model} label={t('menu.change')}
          onPick={model => void chooseModel(model).then(() => setOpen(false))} />}
        <Link className="coach-notes-act" to="/settings/ai" onClick={() => setOpen(false)}>{t('menu.settings')}</Link>
      </div>}
    </div>
  );
}
