// /lessons: every lesson, by topic, for going straight to one. Story is the guided way through the same lessons, so
// this shows them in its places: seven islands in the sky, and the land of the picked one below.
import { useEffect, useState, type CSSProperties } from 'react';
import '../../styles/_practice-browser.scss';
import '../../styles/_places.scss';
import '../../styles/_lesson-library.scss';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageTools } from '../../components/PageTools';
import { Stuck } from '../../components/Stuck';
import { STORY_CHAPTERS } from '../../data/story';
import { api } from '../../lib/api';
import { storyChapterArt } from '../../lib/art';
import { lessonPath } from '../../lib/routes';
import { RIDGES } from '../../lib/storyScenery';
import { useToast } from '../../state/AppData';
import type { DrillDeck, LessonCard, LessonCategory } from '../../types';
import { LessonStone } from './LessonStone';
import { useCatalog } from './useCatalog';

export function LessonList() {
  const { t } = useTranslation('lessons');
  const { catalog, error, load } = useCatalog();
  const [params, setParams] = useSearchParams();
  const query = params.get('search') ?? '';
  // Exercises from finished lessons that are due again (spaced review in Train).
  const [due, setDue] = useState(0);
  useEffect(() => {
    let live = true;
    api<DrillDeck>('api/drills?only=lessons').then(deck => { if (live) setDue(deck.lesson_due ?? 0); }, () => { /* the review is a bonus */ });
    return () => { live = false; };
  }, []);

  if (error) return <Stuck action={{ label: t('list.tryAgain'), onClick: load }}>{error}</Stuck>;
  if (catalog && !catalog.lessons.length) return <p className="lessons-empty">{t('list.empty')}</p>;
  const all = catalog?.lessons ?? [];
  const topics = STORY_CHAPTERS.map(({ id, category }) => {
    const lessons = all.filter(l => l.category === category);
    return { id, category, lessons, done: lessons.filter(l => l.completed).length };
  }).filter(topic => !catalog || topic.lessons.length);
  // The one in the address, else where there is something left to learn.
  const picked = topics.find(topic => topic.category === params.get('topic')) ?? topics.find(topic => topic.done < topic.lessons.length) ?? topics[0];
  const search = query.trim().toLowerCase();
  const found = search ? all.filter(item => [item.title, item.unitTitle, item.summary, t(`categories.${item.category}`)].join(' ').toLowerCase().includes(search)) : null;
  const lessons = found ?? picked.lessons;
  const titles = Object.fromEntries(all.map(l => [l.slug, l.title]));
  const done = new Set(all.filter(l => l.completed).map(l => l.slug));
  const firstOf = (lesson: LessonCard) => lesson.requires.filter(r => !done.has(r)).map(r => titles[r]);

  return (
    <div className="lesson-library">
      <PageTools>
        <input type="search" className="lesson-search" value={query} aria-label={t('findLesson')} placeholder={t('findLesson')}
          onChange={event => setParams(event.target.value ? { search: event.target.value } : { topic: picked.category }, { replace: true, preventScrollReset: true })} />
      </PageTools>
      {due > 0 && (
        <p className="lessons-review" role="status">{t('list.reviewDue', { count: due })}{' '}
          <Link className="text-button" to="/train?only=lessons">{t('list.reviewNow')}</Link></p>
      )}
      <div className={`lesson-land place-${found ? 'basics' : picked.category}`}>
        <nav className="lesson-topics" aria-label={t('list.topics')}>
          {topics.map(topic => {
            const count = t('list.groupDone', { done: topic.done, total: topic.lessons.length });
            return (
              <Link key={topic.id} to={`?topic=${topic.category}`} replace preventScrollReset data-tip={catalog ? count : undefined}
                aria-current={!found && topic === picked ? 'true' : undefined}>
                <img src={storyChapterArt(topic.id)} alt="" width="640" height="640" />
                <strong>{t(`categories.${topic.category}`)}</strong>
                {topic.done > 0 && <span className="topic-bar" aria-hidden="true"><i style={{ '--done': topic.done / topic.lessons.length } as CSSProperties} /></span>}
              </Link>
            );
          })}
        </nav>
        <svg className="lesson-ridge" viewBox="0 70 1200 90" preserveAspectRatio="none" aria-hidden="true"><path d={RIDGES[found ? 'basics' : picked.category].near} /></svg>
        <section className="lesson-ground" aria-labelledby="lesson-ground">
          <h2 className="sr-only" id="lesson-ground">{found ? t('findLesson') : t(`categories.${picked.category}`)}</h2>
          {!catalog && <p className="sr-only" role="status">{t('list.loading')}</p>}
          {found && !found.length && <p className="lesson-nothing" role="status">{t('noLesson')}</p>}
          <ul key={found ? 'found' : picked.category}>
            {lessons.map(lesson => <LessonStone key={lesson.slug} lesson={lesson} first={firstOf(lesson)} topic={found ? t(`categories.${lesson.category}`) : undefined} />)}
          </ul>
          {!found && picked.lessons.length - picked.done >= 2 && <CheckTopic category={picked.category} />}
        </section>
      </div>
      {catalog && catalog.problems.length > 0 && (
        <details className="lesson-problems">
          <summary>{t('list.problems', { count: catalog.problems.length })}</summary>
          <ul>{catalog.problems.map(p => <li key={p}>{p}</li>)}</ul>
        </details>
      )}
    </div>
  );
}

/** A placement check over the topic's lessons not taken yet: pass one and skip that lesson. */
function CheckTopic({ category }: { category: LessonCategory }) {
  const { t } = useTranslation('lessons');
  const navigate = useNavigate();
  const toast = useToast();
  const [checking, setChecking] = useState(false);
  function start() {
    setChecking(true);
    api<{ slug: string }>('api/lessons/placement', { category })
      .then(({ slug }) => navigate(lessonPath(slug)))
      .catch(e => toast((e as Error).message))
      .finally(() => setChecking(false));
  }
  return <button type="button" className="text-button" disabled={checking} onClick={start}>{t('list.placement')}</button>;
}
