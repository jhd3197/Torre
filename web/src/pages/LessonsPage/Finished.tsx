import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { Confetti } from '../../components/Confetti';
import { Glyph } from '../../components/Glyph';
import { PlayerFigure } from '../../components/PlayerFace';
import { Mascot, Stars } from '../../components/Reward';
import { Tally, XpMark } from '../../components/XpMark';
import { Place } from '../../components/story/Place';
import { useSounds } from '../../hooks/useSounds';
import { api } from '../../lib/api';
import { STORY_ART } from '../../lib/art';
import { LessonArtwork } from '../../components/LessonArtwork';
import { gamePath, lessonPath, puzzlePath } from '../../lib/routes';
import { bossBeaten, gauntletDone, storyLessonFocus } from '../../lib/story';
import { STORY_CHAPTERS } from '../../data/story';
import { storyLessonPath } from '../../components/story/lessonResume';
import type { Lesson } from '../../types';
import type { Cinema } from './cinema';
import { LessonFooter } from './LessonChrome';
import { recoveredXp } from './receipt';
import { useCatalog } from './useCatalog';
import { useToast } from '../../state/AppData';

/** m:ss for the time a lesson took. */
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** The finish screen: stars, what the run cost and earned, and the road to the next lesson. */
export function Finished({ lesson, cinema, xp: confirmed, startedAt, climb, waiting = [] }: { lesson: Lesson; cinema: Cinema; xp: number; startedAt: number | null; climb?: ReactNode; waiting?: string[] }) {
  const { t } = useTranslation('lessons');
  const { catalog } = useCatalog();
  const [result, setResult] = useState<Lesson | null>(null);
  // The time stops when the screen arrives.
  const [seconds] = useState(() => (startedAt ? Math.round((Date.now() - startedAt) / 1000) : null));
  const sounds = useSounds('lesson');
  // Inside Story, "next" stays in the chapter (the lesson's category) and opens through the story entrance.
  const inStory = storyLessonFocus(lesson.slug);
  const pool = catalog?.lessons.filter(l => !inStory || l.category === lesson.category) ?? [];
  const others = pool.filter(l => l.slug !== lesson.slug && !l.completed);
  const position = pool.findIndex(l => l.slug === lesson.slug);
  const next = others.find(l => pool.indexOf(l) > position) ?? others[0];
  const nextPath = next && (inStory ? storyLessonPath(next) : lessonPath(next.slug));
  const chapter = inStory && pool.length && STORY_CHAPTERS.find(ch => ch.category === lesson.category);
  const challenge = chapter && !gauntletDone(chapter.id)
    ? { label: t('story:node.gauntlet'), to: `/story/gauntlet/${chapter.id}` }
    : chapter && !bossBeaten(chapter) ? { label: t('home:hero.start.boss'), to: `/story/boss/${chapter.id}` } : null;

  // The completion fanfare plays once, when the screen arrives.
  useEffect(() => sounds.complete(), [sounds]);

  // Stars and hints are derived from the step ledger; refetch so this run is counted.
  useEffect(() => {
    let live = true;
    api<Lesson>(`api/lessons/${encodeURIComponent(lesson.slug)}`)
      .then(l => { if (live) setResult(l); })
      .catch(() => { /* a backend without stars still gets the celebration */ });
    return () => { live = false; };
  }, [lesson.slug]);

  const xp = confirmed + recoveredXp(waiting, result);
  const stars = typeof result?.stars === 'number' ? result.stars : null;
  const scored = lesson.steps.filter(step => step.scored);
  const hints = scored.reduce((sum, step) => {
    const run = result?.stepResults?.[step.id];
    return sum + (run ? run.hintsUsed + run.revealsUsed : 0);
  }, 0);
  const help = hints ? t('finished.hintsUsed', { count: hints }) : t('finished.noHints');
  const closing = t('finished.closing', { title: lesson.title });
  const back = inStory ? { label: t('finished.backToMap'), to: '/story' } : { label: t('finished.backToPath'), to: lessonPath() };
  const primary = lesson.coach?.kind === 'placement' ? undefined
    : lesson.coach ? { label: t('finished.backToCoach'), to: '/coach' }
    : next && nextPath ? { label: t('finished.next', { title: next.title }), to: nextPath }
    : challenge ?? back;
  return (
    <>
      <Place category={lesson.category} className="lesson-done">
        <Confetti />
        <div className="done-stars">
          {stars !== null ? <Stars count={stars} size={76} animate /> : <Mascot pose="confetti" size={120} />}
        </div>
        <h2>{stars === 3 ? t('finished.perfect') : t('finished.title')}</h2>
        <p className="done-sub">
          <span><Trans t={t} i18nKey="finished.youFinished" values={{ title: lesson.title }} components={{ strong: <strong /> }} /></span>
          <button type="button" className={`teacher-listen${cinema.speaking ? ' speaking' : ''}`} aria-label={t('teacher.listen')}
            title={t('teacher.listen')} onClick={() => cinema.speak({ narration: closing })}>
            <Glyph name="sound" size={17} />
          </button>
        </p>

        <p className="done-run">
          {xp > 0 && <Tally icon={<XpMark size={34} />} label={`+${xp} ${t('finished.xp')}`}>+{xp}</Tally>}
          {scored.length > 0 && result && <span>{seconds === null ? help : t('finished.took', { help, time: clock(seconds) })}</span>}
        </p>

        {climb}
        {lesson.coach?.kind === 'placement' ? (
          <PlacementResult lesson={lesson} result={result} titles={Object.fromEntries((catalog?.lessons ?? []).map(l => [l.slug, l.title]))} />
        ) : !lesson.coach && next && nextPath ? (
          <div className="done-road">
            <span className="road-step done">
              <span className="step-stone">
                <LessonArtwork lesson={lesson} size={150} className="step-figure" />
                <span className="step-mark"><Glyph name="check" /></span>
              </span>
            </span>
            <PlayerFigure className="road-hero"><img className="road-hero" src={STORY_ART.hero} alt="" width="320" height="320" /></PlayerFigure>
            <Link className="road-step current" to={nextPath}>
              <span className="step-stone"><LessonArtwork lesson={next} size={150} className="step-figure" /></span>
              <strong>{next.title}</strong>
            </Link>
          </div>
        ) : null}

        {!lesson.coach && lesson.steps.some(step => step.kind === 'play') && <p className="done-review">{t('finished.reviewLater')}</p>}

        <div className="done-links">
          {inStory && (next || challenge) && !lesson.coach && <Link className="text-button" to="/story">{t('finished.backToMap')}</Link>}
          {lesson.coach?.game && <Link className="text-button" to={gamePath(lesson.coach.game)}>{t('finished.backToGame')}</Link>}
          <Link className="text-button" to={lessonPath(lesson.slug, 0)}>{t('finished.again')}</Link>
          {lesson.practice && <Link className="text-button" to={puzzlePath(lesson.practice)}>{t('finished.practise')}</Link>}
        </div>
      </Place>
      <LessonFooter tone="correct" primary={primary} />
    </>
  );
}

/** A placement check's outcome: the lessons whose check you solved cleanly (first try, no hint),
 *  offered to be marked known, and the ones worth taking. */
function PlacementResult({ lesson, result, titles }: { lesson: Lesson; result: Lesson | null; titles: Record<string, string> }) {
  const { t } = useTranslation('lessons');
  const [marked, setMarked] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  if (!result) return null;
  const checks = Object.entries(lesson.coach?.lessons ?? {});
  const clean = (stepId: string) => {
    const run = result.stepResults?.[stepId];
    return !!run?.firstTry && !run.hintsUsed && !run.revealsUsed;
  };
  const known = checks.filter(([stepId]) => clean(stepId)).map(([, slug]) => slug);
  const toTake = checks.filter(([stepId]) => !clean(stepId)).map(([, slug]) => slug);
  return (
    <div className="placement-result">
      <p>{known.length ? t('placement.known', { count: known.length }) : t('placement.noneKnown')}</p>
      {known.length > 0 && <ul>{known.map(slug => <li key={slug}>{titles[slug] ?? slug}</li>)}</ul>}
      {known.length > 0 && (marked
        ? <p className="placement-marked">{t('placement.marked', { count: known.length })}</p>
        : <button type="button" className="button primary squishy finished-go" disabled={busy} onClick={() => {
            setBusy(true);
            api('api/lessons/skip', { slugs: known }).then(() => setMarked(true), e => toast((e as Error).message)).finally(() => setBusy(false));
          }}>{t('placement.mark', { count: known.length })}</button>)}
      {toTake.length > 0 && <>
        <p>{t('placement.toTake')}</p>
        <ul>{toTake.map(slug => <li key={slug}><Link className="text-button" to={lessonPath(slug)}>{titles[slug] ?? slug}</Link></li>)}</ul>
      </>}
      <Link className="text-button" to={lessonPath()}>{t('finished.backToPath')}</Link>
    </div>
  );
}
