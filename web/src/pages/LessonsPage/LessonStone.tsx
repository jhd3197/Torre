import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Glyph } from '../../components/Glyph';
import { LessonArtwork } from '../../components/LessonArtwork';
import { lessonPath } from '../../lib/routes';
import type { LessonCard } from '../../types';

/** One lesson in the library, on its stone: ringed yellow when it was begun, checked when it is done. What it
 *  teaches, and what to take first, is there for whoever points at it. */
export function LessonStone({ lesson, first, topic }: { lesson: LessonCard; first: string[]; topic?: string }) {
  const { t } = useTranslation('lessons');
  const started = !lesson.completed && lesson.step > 0 && lesson.step < lesson.steps;
  const tip = first.length && !lesson.completed ? `${lesson.summary} ${t('tile.bestAfter', { lessons: first.join(', ') })}` : lesson.summary;
  return (
    <li>
      <Link className={`lesson-stone${lesson.completed ? ' done' : started ? ' current' : ''}`} to={lessonPath(lesson.slug)} data-tip={tip}>
        <span className="step-stone">
          <LessonArtwork className="step-figure" lesson={lesson} size={96} lazy />
          {lesson.completed && <span className="step-mark" aria-hidden="true"><Glyph name="check" /></span>}
        </span>
        <strong>{lesson.title}</strong>
        {lesson.completed && <span className="sr-only">{lesson.skipped ? t('tile.known') : t('tile.completed')}</span>}
        {started && <small>{t('tile.step', { step: lesson.step + 1, total: lesson.steps })}</small>}
        {topic && !started && <small>{topic}</small>}
      </Link>
    </li>
  );
}
