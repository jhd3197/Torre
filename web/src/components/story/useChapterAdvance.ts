import { useEffect, useState } from 'react';
import type { StoryChapter } from '../../data/story';
import { api } from '../../lib/api';
import { chapterNodes } from '../../lib/story';
import type { LessonCatalog } from '../../types';
import { storyLessonPath } from './lessonResume';

/** Keep the map as a fallback while looking up the first unfinished step in a newly opened chapter. */
export function useChapterAdvance(chapter?: StoryChapter) {
  const [to, setTo] = useState('/story');
  useEffect(() => {
    if (!chapter) return;
    const request = new AbortController();
    api<LessonCatalog>('api/lessons', undefined, request.signal).then(({ lessons }) => {
      const pool = lessons.filter(lesson => lesson.category === chapter.category);
      if (request.signal.aborted || !pool.length) return;
      const node = chapterNodes(chapter, pool).find(n => !n.done);
      if (node) setTo(node.lesson ? storyLessonPath(node.lesson) : `/story/${node.kind}/${chapter.id}`);
    }).catch(() => { /* The map is still available. */ });
    return () => request.abort();
  }, [chapter]);
  return chapter ? to : '/story';
}
