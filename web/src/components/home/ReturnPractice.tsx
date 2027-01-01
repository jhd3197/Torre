import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { resumeStep, storyLessonPath } from '../story/lessonResume';
import { api } from '../../lib/api';
import { HOME_ART, PROGRESS_ART, PUZZLE_ART, PAGE_ART } from '../../lib/art';
import { continueNode, type CatalogState } from '../../lib/nextStep';
import { lessonPath, puzzlePath, PUZZLE_MISSED } from '../../lib/routes';
import { availableMove } from '../../lib/returnMove';
import { loadPlay } from '../../lib/storage';
import { isHosted } from '../../lib/studio';
import { useGameData } from '../../state/AppData';
import type { DrillCard, DrillDeck, PuzzleCatalog } from '../../types';

export interface FollowUp {
  to: string; title: string; detail: string; action: string; art: string; retryGame?: string; onOpen?: () => void;
}

/** One return action, in the same place as a game in progress. */
export function ReturnLink({ task, phone }: { task: FollowUp; phone: boolean }) {
  return <Link className={(phone ? 'phone-resume' : 'home-resume') + ' home-recall'} to={task.to}
    state={task.retryGame ? { retryGame: task.retryGame } : undefined} onClick={task.onOpen}>
    <img src={task.art} alt="" width="46" height="46" />
    <span className={phone ? 'phone-resume-text' : undefined}><strong>{task.title}</strong>
      {!phone && <br />}<span>{task.detail}</span></span>
    <b className={phone ? undefined : 'home-resume-go'}>{task.action}</b>
  </Link>;
}

export function ReturnPractice({ catalog, puzzles, phone, name }: {
  catalog: CatalogState; puzzles: PuzzleCatalog | null; phone: boolean; name?: string;
}) {
  const { t } = useTranslation('home');
  const { games } = useGameData();
  const [exercise, setExercise] = useState<DrillCard | null>(null);
  const lessons = catalog && catalog !== 'failed' ? catalog.lessons : [];
  const hasPractice = lessons.some(l => l.completed && !l.skipped) || games.some(g => g.user_accuracy != null);
  useEffect(() => {
    if (!hasPractice) return;
    const controller = new AbortController();
    api<DrillDeck>('api/drills', undefined, controller.signal)
      .then(deck => { if (!controller.signal.aborted) setExercise(deck.card); })
      .catch(() => { /* The other practice links remain available. */ });
    return () => controller.abort();
  }, [hasPractice]);
  const lesson = lessons.filter(l => resumeStep(l) && l.updated).sort((a, b) => b.updated!.localeCompare(a.updated!))[0];
  const current = lesson && catalog && catalog !== 'failed' ? continueNode(catalog)?.node.lesson : null;
  const recent = puzzles?.recent?.[0];
  const puzzleAt = Date.parse(recent?.at ?? '') || 0;
  const lessonAt = Math.max(0, ...lessons.map(l => Date.parse(l.updated ?? l.completed ?? '') || 0));
  const practiceAt = Math.max(puzzleAt, lessonAt);
  const due = puzzles?.review_id;
  const themes = puzzles?.themes?.filter(th => th.attempted > 0 && th.attempted < th.count)
    .sort((a, b) => b.attempted - a.attempted) ?? [];
  const theme = themes.find(th => recent?.themes?.includes(th.title)) ?? themes[0];
  const anotherPuzzle = theme && {
    art: PUZZLE_ART[theme.slug] ?? PAGE_ART.Puzzles, to: puzzlePath(theme.slug), title: t('practice.again'),
    detail: t('practice.fresh', { theme: theme.title }), action: t('resume.continue'),
  };
  const last = loadPlay();
  const retryAt = availableMove(last);
  // Do not offer a review from another player's archive on a shared device.
  const retry = last && name && retryAt > practiceAt && (!isHosted() || games.some(g => g.id === last.gameId)) ? {
    to: '/play', retryGame: last.gameId, art: HOME_ART.break, title: t('practice.retryGame', { name }),
    detail: t('practice.retryDetail'), action: t('practice.reviewOne'),
  } : null;
  const task = retry ?? (due ? {
    art: PUZZLE_ART.missed, to: puzzlePath(PUZZLE_MISSED, due), title: t('practice.remember'),
    detail: t('practice.recall'), action: t('practice.reviewOne'),
  } : anotherPuzzle && puzzleAt > lessonAt ? anotherPuzzle : lesson ? {
    art: PROGRESS_ART.study, to: current?.slug === lesson.slug ? storyLessonPath(lesson) : lessonPath(lesson.slug, lesson.step),
    title: t('practice.returnLesson', { title: lesson.title }),
    detail: t('practice.returnStep', { step: lesson.step + 1, total: lesson.steps }), action: t('resume.continue'),
  } : exercise ? {
    art: HOME_ART.train, to: exercise.source === 'lesson' ? '/train?only=lessons' : '/train',
    title: exercise.source === 'lesson' ? t('practice.lessonReview') : t('practice.gameReview'),
    detail: exercise.lesson_title || exercise.opponent || t('practice.recall'), action: t('practice.reviewOne'),
  } : anotherPuzzle);
  return task ? <ReturnLink task={task} phone={phone} /> : null;
}
