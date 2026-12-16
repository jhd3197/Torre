import type { LessonCard } from '../../types';

export function resumeStep(lesson?: LessonCard) {
  return lesson && !lesson.completed && lesson.step > 0 && lesson.step < lesson.steps ? lesson.step + 1 : null;
}

export function storyLessonPath(lesson: LessonCard) {
  const step = resumeStep(lesson);
  return `/story/lesson/${lesson.slug}${step ? '/' + step : ''}`;
}
