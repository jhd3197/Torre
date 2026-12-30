// One chapter of Story as a place: a horizon with hills and a scene, the chapter's name on a sign beside the
// road, its boss who comes out to meet you, and the road itself down to the gate where they wait.
import { useRef, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { STORY_CHAPTERS, type StoryChapter } from '../../data/story';
import { chapterBoss } from '../../data/storyBoss';
import { STORY_ART, STORY_BIOMES, storyChapterArt } from '../../lib/art';
import { bossStars, chapterNodes, nodeStates } from '../../lib/story';
import { chapterScenery, pathLayout, RIDGES, seeded } from '../../lib/storyScenery';
import type { LessonCard } from '../../types';
import { Star } from '../Reward';
import { BossFigure, bossMood } from './Boss';
import { Hero, Road, SceneryItem, StoryStep } from './Path';
import { useWidth } from './Scenery';

/** How far the road reaches up into the view, to the top of its hill. */
const RISE = 84;

export function Land({ chapter, index, lessons, unlocked, here, botStars, lessonStars }: {
  chapter: StoryChapter; index: number; lessons: LessonCard[]; unlocked: boolean;
  /** The player's next step is in this land: the hero stands here. */
  here: boolean;
  botStars: Record<string, number>; lessonStars: Record<string, number>;
}) {
  const { t } = useTranslation('story');
  const map = useRef<HTMLDivElement>(null);
  const width = useWidth(map, 860);
  const boss = chapterBoss(chapter);
  const previous = index ? chapterBoss(STORY_CHAPTERS[index - 1])?.name : undefined;
  const nodes = chapterNodes(chapter, lessons, botStars);
  const states = nodeStates(nodes, unlocked);
  const done = nodes.filter(node => node.done).length;
  const complete = done === nodes.length;
  const current = states.indexOf('current');
  // The steps still between the player and the boss.
  const left = nodes.slice(0, -1).filter(node => !node.done).length;
  const earned = lessons.reduce((sum, l) => sum + (lessonStars[l.slug] ?? 0), 0) + bossStars(chapter, botStars);
  const available = lessons.length * 3 + 3;
  const mirrored = index % 2 === 1;
  const biome = STORY_BIOMES[chapter.category];
  const layout = pathLayout(nodes.length, width, mirrored, current);
  const scenery = biome && unlocked ? chapterScenery(chapter.id, biome, layout, nodes.map(node => node.lesson?.title ?? t('node.gauntlet'))) : [];
  const ridge = RIDGES[chapter.category];
  const column = (layout.width - 2 * layout.gutter) / layout.cols;
  const next = current >= 0 ? nodes[current].lesson?.title ?? t('node.gauntlet') : undefined;
  const tree = (n: number) => biome?.trees[Math.floor(seeded(`${chapter.id}:ridge${n}`) * biome.trees.length)];
  return (
    <section className={`land land-${chapter.category}${unlocked ? '' : ' locked'}${mirrored ? ' mirrored' : ''}`}
      style={{ '--s': layout.scale, zIndex: STORY_CHAPTERS.length - index } as CSSProperties}
      aria-labelledby={unlocked ? `story-${chapter.id}` : undefined} aria-label={unlocked ? undefined : t('chapter.lockedLabel', { number: index + 1 })}>
      <div className="land-view">
        <img className="land-cloud a" src={STORY_ART.cloud} alt="" width="224" height="224" loading="lazy" />
        <img className="land-cloud b" src={STORY_ART.cloud} alt="" width="224" height="224" loading="lazy" />
        {index === 0 && <img className="land-birds" src={STORY_ART.birds} alt="" width="224" height="224" />}
        {ridge && (
          <svg className="land-ridge" viewBox="0 0 1200 160" preserveAspectRatio="none" aria-hidden="true">
            <path className="far" d={ridge.far} /><path className="near" d={ridge.near} />
          </svg>
        )}
        {biome && [1, 2, 3].map(n => <img key={n} className={`land-tree t${n}`} src={tree(n)} alt="" width="224" height="224" loading="lazy" />)}
        {biome && <img className="land-scene" src={complete ? STORY_ART.complete : biome.edges[0] ?? storyChapterArt(chapter.id)}
          data-complete={complete || undefined} alt="" width="640" height="547" />}
        <div className="land-sign">
          <div className="sign-board" data-tip={chapter.tagline}>
            <h2 id={`story-${chapter.id}`}>{chapter.title}</h2>
            {unlocked ? (
              <span className="sign-progress" aria-label={`${t('chapter.steps', { done, total: nodes.length })}, ${t('chapter.stars', { earned, available })}`}
                data-tip={t('chapter.stars', { earned, available })} role="img">
                <span className="sign-bar"><i style={{ width: `${nodes.length ? (done / nodes.length) * 100 : 0}%` }} /></span>
                <span>{done} / {nodes.length}</span>
                {earned > 0 && <span className="sign-stars"><Star size={17} />{earned}</span>}
              </span>
            ) : (
              // How it opens is what its boss says.
              <img className="sign-lock" src="art/ui3d/locked.webp" width="26" height="26"
                alt={previous ? t('chapter.beatBoss', { boss: previous }) : t('chapter.finishPrevious')}
                data-tip={previous ? t('chapter.beatBoss', { boss: previous }) : t('chapter.finishPrevious')} />
            )}
          </div>
        </div>
        {boss && (
          <div className="land-boss">
            <BossFigure boss={boss} chapterId={chapter.id} left={left} previous={previous} eager={here}
              mood={bossMood({ unlocked, beaten: nodes[nodes.length - 1].done, left: current === nodes.length - 1 ? 0 : Math.max(1, left) })} />
          </div>
        )}
      </div>
      {unlocked && (
        <div className="land-path" ref={map} style={{ height: layout.height }}>
          <Road layout={layout} walked={current >= 0 ? current : done} rise={RISE * layout.scale} />
          {scenery.map((decor, k) => <SceneryItem key={k} decor={decor} />)}
          {nodes.map((node, i) => (
            <StoryStep key={node.lesson?.slug ?? node.kind} chapter={chapter} node={node} state={states[i]} hero={here && i === current}
              at={layout.points[i]} width={node.kind === 'boss' ? 260 : Math.min(230, column - 8)} botStars={botStars} left={left} next={next}
              stars={node.lesson ? lessonStars[node.lesson.slug] ?? 0 : undefined} />
          ))}
          {here && current >= 0 && <Hero layout={layout} chapterId={chapter.id} at={current} />}
        </div>
      )}
    </section>
  );
}
