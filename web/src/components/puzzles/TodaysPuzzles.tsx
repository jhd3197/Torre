// /puzzles/today: the day's set on one screen, a bar per puzzle and the finish (daily_set.py picks it for the player).
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Climb } from '../Climb';
import { Confetti } from '../Confetti';
import { Glyph } from '../Glyph';
import { Stars } from '../Reward';
import { Stuck } from '../Stuck';
import { Tally, XpMark } from '../XpMark';
import { Place } from '../story/Place';
import { FlameIcon } from '../story/Streak';
import { refreshProfile, useProfile } from '../../hooks/useProfile';
import { usePageTitle } from '../../hooks/usePageTitle';
import { useSounds } from '../../hooks/useSounds';
import { languageTag } from '../../i18n';
import { api } from '../../lib/api';
import { PAGE_ART } from '../../lib/art';
import { puzzlePath } from '../../lib/routes';
import { useWeekBefore } from '../../lib/week';
import { showRatings } from '../../lib/settings';
import type { Puzzle, PuzzleAttempt, TodaySet } from '../../types';
import type { Standings } from '../ranking/standings';
import { LessonFooter } from '../../pages/LessonsPage/LessonChrome';
import { DailyMail } from './DailyMail';
import { PuzzleFrame, PuzzleStage } from './PuzzleStage';
import { signed } from './words';

const DAY = 86_400_000;

/** The step to open: the puzzle of the day for somebody who comes from its email, else the first one left. */
function opening(set: TodaySet, fromEmail: boolean): number | null {
  const day = set.steps.findIndex(step => step.kind === 'day' && !step.result);
  const left = fromEmail && day >= 0 ? day : set.steps.findIndex(step => !step.result);
  return left < 0 ? null : left;
}

export function TodaysPuzzles() {
  const { t } = useTranslation('puzzles');
  const [params] = useSearchParams();
  const piece = params.get('piece') ?? '';
  // The email's own board (?open=day), or a piece that was tapped under it.
  const [picked, setPicked] = useState(/^[kqrbnp]$/.test(piece) ? piece : null);
  const [fromEmail] = useState(!!picked || params.get('open') === 'day');
  const [set, setSet] = useState<TodaySet | null>(null);
  // The step on the board, or null for the finish.
  const [at, setAt] = useState<number | null>(null);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Counts the steps shown, so a step that could not be saved starts over when it comes back.
  const [turn, setTurn] = useState(0);
  const [finishedNow, setFinishedNow] = useState(false);
  const fetched = useRef(new Map<string, Promise<Puzzle>>());
  const week = useWeekBefore(!!set && at !== null);
  usePageTitle({ title: t('today.title') });

  const fetchPuzzle = useCallback((id: string) => {
    const known = fetched.current.get(id);
    if (known) return known;
    const found = api<Puzzle>(`api/puzzles/${encodeURIComponent(id)}`);
    found.catch(() => fetched.current.delete(id));
    fetched.current.set(id, found);
    return found;
  }, []);

  const open = useCallback(async (more = false, dayFirst = false) => {
    setError(null);
    try {
      const found = await api<TodaySet>('api/puzzles/today', more ? {} : undefined);
      setFinishedNow(false);
      setPuzzle(null);
      setSet(found);
      setAt(opening(found, dayFirst));
    } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { void open(false, fromEmail); }, [open, fromEmail]);

  // An app left open overnight starts the new day's set, unless one is in the middle.
  const wake = useEffectEvent(() => {
    if (document.hidden || !set || set.day === new Date().toISOString().slice(0, 10) || (at !== null && set.done)) return;
    setPicked(null); // it was tapped under yesterday's board
    void open();
  });
  useEffect(() => {
    const onWake = () => wake();
    document.addEventListener('visibilitychange', onWake);
    return () => document.removeEventListener('visibilitychange', onWake);
  }, []);

  const step = set && at !== null ? set.steps[at] : undefined;
  const id = step?.id;
  useEffect(() => {
    if (!id) return;
    let live = true;
    fetchPuzzle(id).then(p => { if (live) setPuzzle(p); }, e => { if (live) setError((e as Error).message); });
    return () => { live = false; };
  }, [id, fetchPuzzle]);

  const nextStep = () => {
    if (!set || at === null) return -1;
    const later = set.steps.findIndex((s, i) => i > at && !s.result);
    return later >= 0 ? later : set.steps.findIndex((s, i) => i !== at && !s.result);
  };

  function record(attempt: PuzzleAttempt) {
    refreshProfile();
    if (!set || at === null || !step || step.result) return; // a second go does not change how the first one went
    const result = attempt.result === 'missed' ? 'missed' : (attempt.score ?? 0) >= 1 ? 'clean' : 'solved';
    setSet({
      ...set, steps: set.steps.map((s, i) => i === at ? { ...s, result } : s),
      done: set.done + 1, clean: set.clean + (result === 'clean' ? 1 : 0),
      rating: attempt.rating, gain: set.gain + attempt.delta, xp: set.xp + (attempt.xp ?? 0),
    });
    // The site keeps the daily streak: tell its script how the puzzle of the day went.
    if (step.kind === 'day' && set.number) {
      window.dispatchEvent(new CustomEvent('torre-daily', { detail: { number: set.number, solved: attempt.result === 'solved', misses: (attempt.misses ?? []).length } }));
    }
    const next = nextStep();
    if (next >= 0) void fetchPuzzle(set.steps[next].id).catch(() => { /* asked for again when it is its turn */ });
  }

  function goOn() {
    if (!set || at === null) return;
    const next = step?.result ? nextStep() : nextStep() >= 0 ? nextStep() : at;
    setTurn(n => n + 1);
    if (next >= 0) return setAt(next);
    setFinishedNow(true);
    setAt(null);
  }

  let body;
  if (error) body = <Stuck action={{ label: t('overview.tryAgain'), onClick: () => void open(false, fromEmail) }}>{error}</Stuck>;
  else if (!set) body = <p className="puzzles-empty" role="status">{t('today.loading')}</p>;
  else if (!set.steps.length) body = <p className="puzzles-empty">{t('today.empty')} <Link className="text-button" to={puzzlePath()}>{t('stream.allPuzzles')}</Link></p>;
  else if (at === null) body = <Finish set={set} now={finishedNow} week={week} onMore={() => void open(true)} />;
  else if (!puzzle) body = <p className="puzzles-empty" role="status">{t('stream.loading')}</p>;
  else {
    const shown = set.steps.findIndex(s => s.id === puzzle.id);
    const kind = set.steps[shown]?.kind;
    const last = set.steps.every((s, i) => i === at || s.result);
    body = (
      <PuzzleStage key={`${set.set}-${puzzle.id}-${turn}`} puzzle={puzzle} onResult={record} picked={kind === 'day' ? picked : null}
        tag={kind && kind !== 'new' ? t(`today.kind.${kind}`) : undefined}
        next={{ label: last ? t('today.finish') : t('today.next'), onClick: goOn, disabled: puzzle.id !== id }}>
        <Steps set={set} at={shown} />
      </PuzzleStage>
    );
  }

  return (
    <PuzzleFrame title={t('today.title')} exit={{ label: t('stream.allPuzzles'), to: puzzlePath() }}
      middle={set && set.steps.length > 0 && (
        <div className="lesson-bars" role="img" aria-label={t('today.progress', { done: set.done, total: set.steps.length })}>
          {set.steps.map((s, i) => <span key={s.id} className={s.result ? `done ${s.result}` : i === at ? 'current' : ''} />)}
        </div>
      )}
      end={set && set.steps.length > 0 && <span className="lesson-top-count" aria-hidden="true">{Math.min(set.done + (at === null ? 0 : step?.result ? 0 : 1), set.steps.length)} / {set.steps.length}</span>}>
      {body}
    </PuzzleFrame>
  );
}

/** The set's steps beside the board on a wide screen. What an unsolved puzzle is about stays a secret. */
function Steps({ set, at }: { set: TodaySet; at: number }) {
  const { t } = useTranslation('puzzles');
  return (
    <section className="lesson-in-this">
      <ol className="lesson-outline outline-aside" aria-label={t('today.title')}>
        {set.steps.map((step, i) => (
          <li key={step.id} className={step.result ? `done ${step.result}` : i === at ? 'current' : 'ahead'} aria-current={i === at ? 'step' : undefined}>
            <span className="outline-dot" aria-hidden="true">{step.result && <Glyph name={step.result === 'missed' ? 'cross' : 'check'} />}</span>
            <span className="outline-title">{t(`today.kind.${step.kind}`)}</span>
            {step.result && <span className="outline-section">{t(`today.result.${step.result}`)}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The set is done: how it went, the streak it keeps, and another one for whoever wants more. */
function Finish({ set, now, week, onMore }: { set: TodaySet; now: boolean; week: Standings | null; onMore: () => void }) {
  const { t, i18n } = useTranslation('puzzles');
  const streak = useProfile()?.streak;
  const ratings = showRatings.use();
  const sounds = useSounds();
  useEffect(() => { if (now) sounds.complete(); }, [now, sounds]);
  const total = set.steps.length;
  const midnight = new Date((Math.floor(Date.now() / DAY) + 1) * DAY);
  const time = midnight.toLocaleTimeString(languageTag(i18n.language), { hour: 'numeric', minute: '2-digit' });
  return (
    <>
      <Place category="tactics" className="lesson-done puzzle-done">
        {now && <Confetti />}
        <div className="done-stars"><Stars count={set.clean >= total - 1 ? 3 : set.clean >= total / 2 + 1 ? 2 : 1} size={76} animate={now} /></div>
        <h2>{set.set === 1 ? t('today.done') : t('today.doneMore', { number: set.set })}</h2>
        <p className="done-sub">{t(set.clean === total ? 'today.allClean' : set.clean ? 'today.firstTry' : 'today.noneClean', { clean: set.clean, total })}</p>
        {now && set.xp > 0 && <Climb before={week} saved />}
        <p className="done-run">
          {set.xp > 0 && <Tally icon={<XpMark size={34} />} label={`+${set.xp} ${t('today.xp')}`}>+{set.xp}</Tally>}
          {ratings && !!set.gain && <Tally icon={<img src={PAGE_ART.Puzzles} alt="" width="36" height="36" />} label={`${t('today.rating')}: ${signed(set.gain)}`}>{signed(set.gain)}</Tally>}
          {streak && <Tally icon={<FlameIcon lit={streak.doneToday} size={30} />} label={`${t('today.streak')}: ${streak.count}`}>{streak.count}</Tally>}
        </p>
        <p className="done-review">{t('today.tomorrow', { time })}</p>
        <DailyMail />
      </Place>
      <LessonFooter tone="correct" primary={{ label: t('today.more', { count: total }), onClick: onMore }}
        secondary={[{ label: t('stream.allPuzzles'), to: puzzlePath() }]} />
    </>
  );
}
