import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useNarration } from '../../hooks/useNarration';
import { api } from '../../lib/api';
import { PlayView } from '../../pages/LessonsPage/PlayView';
import type { PlayStep, StoryCheckResult } from '../../types';
import { Mascot } from '../Reward';
import { Stuck } from '../Stuck';
import { Place } from './Place';
import { Glyph } from '../Glyph';
import { Toast } from '../Toast';

/** One position of the check, made up by the server (story_check.py): `task` says what to do in it,
 *  `squares` where the right piece and the tempting one stand. */
interface Exercise { slug: string; title: string; task: string; squares: { take?: string; leave?: string }; step: PlayStep }
interface Outcome { placement: StoryCheckResult; eligible: string[]; next: string | null }

/** Rook, bishop, queen and knight each have their own question and share its hint and answer. */
const TWO_CAPTURES = ['rook', 'bishop', 'queen', 'knight'];

/** The real lesson board and hints, with this attempt's results kept out of the XP ledger. */
export function StoryCheckPage() {
  const { t } = useTranslation('story');
  const navigate = useNavigate();
  const fromBots = useLocation().state?.fromBots === true;
  const exitPath = fromBots ? '/play/bots' : '/story';
  const exitLabel = fromBots ? t('profile:empty.play') : t('page.return');
  const voice = useNarration();
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [at, setAt] = useState(0);
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const frame = useRef<HTMLElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    api<{ exercises: Exercise[] }>('api/story/placement', undefined, controller.signal)
      .then(data => setExercises(data.exercises))
      .catch(e => { if (!controller.signal.aborted) setError((e as Error).message); });
    return () => controller.abort();
  }, [tries]);
  useEffect(() => {
    if (frame.current) {
      frame.current.focus({ preventScroll: true });
      frame.current.scrollTop = 0;
    }
  }, [at, outcome]);

  const exercise = exercises[at];
  // Every position of a task asks the same thing, so its words live here and not with the position.
  const step = useMemo<PlayStep | null>(() => {
    if (!exercise) return null;
    const guarded = TWO_CAPTURES.includes(exercise.task), words = `check.tasks.${guarded ? 'guarded' : exercise.task}`;
    return { ...exercise.step, prompt: t(guarded ? `check.tasks.${exercise.task}` : `${words}.prompt`), hint: t(`${words}.hint`), success: t(`${words}.success`, exercise.squares) };
  }, [exercise, t]);
  const last = at + 1 === exercises.length;
  function next() {
    if (busy) return;
    voice.stop();
    const answers = { ...results, [exercise.slug]: results[exercise.slug] ?? false };
    setResults(answers);
    if (!last) { setAt(at + 1); return; }
    setError(null);
    setBusy(true);
    api<Outcome>('api/story/placement', { results: answers })
      .then(setOutcome)
      .catch(e => setError((e as Error).message))
      .finally(() => setBusy(false));
  }

  function skip(slugs: string[]) {
    setError(null);
    setBusy(true);
    api('api/lessons/skip', { slugs })
      .then(() => navigate('/story', { replace: true, state: { jumpToNext: true } }))
      .catch(e => setError((e as Error).message))
      .finally(() => setBusy(false));
  }

  const back = <Link className="text-button" to={exitPath} replace>{exitLabel}</Link>;
  const level = outcome && t(`check.${outcome.placement.band}`);
  return (
    <main>
      <h1 className="sr-only">{t('check.start')}</h1>
      <section ref={frame} className="lesson-screen story-check" tabIndex={-1} aria-label={t('check.start')}>
        {!step || (!outcome && (busy || error)) ? (
          <div className="lessons-empty">
            {error ? <Stuck action={{ label: t('gauntlet.retry'), onClick: exercise ? next : () => setTries(n => n + 1) }}>{error}</Stuck>
              : <p role="status">{t('page.loading')}</p>}
            {back}
          </div>
        ) : outcome ? (
          <Place category="basics" className="lesson-done check-done">
            <Mascot pose={outcome.placement.band === 'ready' ? 'clap' : 'salute'} size={150} />
            <h2>{level}</h2>
            <p className="done-sub">{t(outcome.placement.score ? 'check.score' : 'check.encourage', { ...outcome.placement })}</p>
            {outcome.eligible.length > 0 && (
              <div className="story-check-lessons">
                <strong>{t('check.canSkip')}</strong>
                <ul>
                  {exercises.filter(item => outcome.eligible.includes(item.slug)).map(item =>
                    <li key={item.slug}><Glyph name="check" /> {item.title}</li>)}
                </ul>
                <p>{t('check.replay')}</p>
              </div>
            )}
            {outcome.next && <strong>{t('check.next', { title: outcome.next })}</strong>}
            {error && <p role="alert">{error}</p>}
            {outcome.eligible.length > 0 ? (
              <>
                <button type="button" className="button primary squishy" disabled={busy} onClick={() => skip(outcome.eligible)}>
                  {t('check.skip', { count: outcome.eligible.length })}
                </button>
                {back}
              </>
            ) : (
              <Link className="button primary squishy" to={exitPath} replace state={{ jumpToNext: !fromBots }}>{exitLabel}</Link>
            )}
          </Place>
        ) : (
          <>
            <header className="lesson-top">
              <Link className="lesson-exit" to={exitPath} replace aria-label={exitLabel}><Glyph name="cross" /></Link>
              <div className="lesson-top-name">
                <span>{t('check.start')}</span>
                <strong>{exercise.title}</strong>
              </div>
              <div className="lesson-bars" role="progressbar" aria-label={t('check.start')}
                aria-valuenow={at} aria-valuemin={0} aria-valuemax={exercises.length}>
                {exercises.map((item, i) => <span key={item.slug} className={i < at ? 'done' : i === at ? 'current' : ''} />)}
              </div>
              <span className="lesson-top-count">{at + 1} / {exercises.length}</span>
            </header>
            <PlayView key={exercise.slug} step={step} cinema={{ ...voice, autoplay: false, slug: exercise.slug }}
              report={run => setResults(prev => ({ ...prev, [exercise.slug]: run.firstTry && !run.hintsUsed && !run.revealsUsed }))}
              onContinue={next} pass={{ label: t('check.pass'), onClick: next }} last={last} />
          </>
        )}
        <Toast />
      </section>
    </main>
  );
}
