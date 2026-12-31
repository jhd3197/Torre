// The way through a land: the road, the steps standing on it like pieces on their bases, what grows beside it,
// and the hero in front of the step that is next.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { StoryChapter } from '../../data/story';
import { chapterBoss } from '../../data/storyBoss';
import { STORY_ART } from '../../lib/art';
import { bossStars, type StoryNode, type StoryNodeState } from '../../lib/story';
import { entryPath, heroSpot, heroWalk, meadows, trailPath, type Decor, type PathLayout } from '../../lib/storyScenery';
import { Glyph } from '../Glyph';
import { LessonArtwork } from '../LessonArtwork';
import { PlayerFigure } from '../PlayerFace';
import { Stars } from '../Reward';
import { PawnSign } from '../StartButton';
import { BossFigure, bossMood } from './Boss';
import { GAUNTLET_SIZE } from './GauntletNode';
import { resumeStep, storyLessonPath } from './lessonResume';

export function SceneryItem({ decor }: { decor: Decor }) {
  const style = (decor.kind === 'edge' ? {} : { left: decor.x, top: decor.y }) as CSSProperties;
  return (
    <img className={`scenery scenery-${decor.kind} scenery-${decor.side} reveal${decor.flip ? ' flip' : ''}`}
      src={decor.src} alt="" aria-hidden="true" loading="lazy" width="224" height="224" style={style} />
  );
}

/** The meadows, the road over them and the square in front of the boss's gate. What you have walked is trodden:
 *  a line of steps runs along it. */
export function Road({ layout, walked, rise }: { layout: PathLayout; walked: number; rise: number }) {
  const last = layout.points.length - 1;
  if (last < 0) return null;
  const whole = entryPath(layout, rise) + trailPath(layout).replace(/^M[-\d.,]+/, '');
  const split = Math.max(0, Math.min(walked, last));
  const [gateX, gateY] = layout.points[last];
  return (
    <svg className="road" width={layout.width} height={layout.height} aria-hidden="true">
      {meadows(layout).map(d => <path key={d} className="road-meadow" d={d} />)}
      <ellipse className="road-square" cx={gateX} cy={gateY + 34 * layout.scale} rx={Math.min(220 * layout.scale, layout.width * 0.46)} ry={96 * layout.scale} />
      <path className="road-edge" d={whole} />
      <path className="road-face" d={whole} />
      <path className="road-stones" d={whole} />
      <path className="road-steps" d={entryPath(layout, rise) + (split ? trailPath(layout, 0, split).replace(/^M[-\d.,]+/, '') : '')} />
    </svg>
  );
}

const HERO_KEY = 'torre-story-hero';

/** Where the hero stood on the last visit: they walk on from there when the player has got further. */
function lastSeen(chapterId: string, at: number): number {
  let from = at;
  try {
    const [chapter, step] = (localStorage.getItem(HERO_KEY) ?? '').split(':');
    if (chapter === chapterId && Number(step) < at) from = Math.max(0, Number(step));
    localStorage.setItem(HERO_KEY, `${chapterId}:${at}`);
  } catch { /* a private window: they simply stand there */ }
  return from;
}

/** The player, on their way through the land. */
export function Hero({ layout, chapterId, at }: { layout: PathLayout; chapterId: string; at: number }) {
  const [from] = useState(() => lastSeen(chapterId, at));
  const [walking, setWalking] = useState(from < at && typeof CSS !== 'undefined' && !!CSS.supports?.('offset-path', 'path("M0,0 L1,1")'));
  const [seen, setSeen] = useState(false);
  const figure = useRef<HTMLSpanElement>(null);
  // They set off when you can see it.
  useEffect(() => {
    const el = figure.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setSeen(true);
      observer.disconnect();
    }, { threshold: 0.6 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const [left, top] = heroSpot(layout, at);
  const style: CSSProperties = walking
    ? { offsetPath: `path("${heroWalk(layout, from, at)}")`, offsetRotate: '0deg', offsetAnchor: '50% var(--feet)', '--walk': `${Math.min(2.4, 0.9 * (at - from))}s` } as CSSProperties
    : { left, top };
  return (
    <span ref={figure} className={`hero${walking ? ' walking' : ''}${seen ? ' seen' : ''}`} aria-hidden="true"
      style={style} onAnimationEnd={event => { if (event.animationName === 'hero-walk') setWalking(false); }}>
      <PlayerFigure><img src={STORY_ART.hero} alt="" width="320" height="320" /></PlayerFigure>
    </span>
  );
}

export function StoryStep({ chapter, node, state, at, width, botStars, stars, hero, left, next }: {
  chapter: StoryChapter; node: StoryNode; state: StoryNodeState; at: [number, number]; width: number;
  botStars: Record<string, number>; stars?: number;
  /** This is the one step the hero stands at: its button leads the page. */
  hero: boolean;
  /** Steps left before the boss. */
  left: number;
  /** What comes first, on a step that is still locked. */
  next?: string;
}) {
  const { t } = useTranslation('story');
  const isBoss = node.kind === 'boss';
  const boss = isBoss ? chapterBoss(chapter) : undefined;
  const to = node.kind === 'lesson' ? storyLessonPath(node.lesson!)
    : node.kind === 'gauntlet' ? `/story/gauntlet/${chapter.id}`
    : `/story/boss/${chapter.id}`;
  const title = node.kind === 'lesson' ? node.lesson!.title
    : node.kind === 'gauntlet' ? t('node.gauntlet')
    : boss?.name ?? chapter.bossBotId;
  const step = resumeStep(node.lesson);
  const skipped = !!node.lesson?.skipped;
  // How long it takes, or how strong they are: there for whoever asks, not on every step.
  const detail = skipped ? t('check.known')
    : step ? t('node.resumeStep', { step, total: node.lesson!.steps })
    : node.kind === 'lesson' ? t('node.minutes', { count: node.lesson!.minutes })
    : node.kind === 'gauntlet' ? t('node.puzzles', { count: GAUNTLET_SIZE })
    : boss ? t('node.rated', { elo: boss.elo }) : '';
  const shown = isBoss ? bossStars(chapter, botStars) : stars;
  const told = state === 'current' || skipped || isBoss;
  const go = t(step ? 'node.resume' : isBoss ? 'node.fight' : 'node.start');
  const body = (
    <>
      <span className="step-stone">
        {node.kind === 'lesson' ? <LessonArtwork lesson={node.lesson!} size={96} className="step-figure" lazy />
          : <img className="step-figure" src={isBoss ? STORY_ART.bossGate : STORY_ART.gauntlet} alt="" width="224" height="224" loading="lazy" />}
        {state === 'done' && !skipped && <span className="step-mark" aria-hidden="true"><Glyph name="check" /></span>}
        {state === 'locked' && isBoss && <img className="step-lock" src="art/ui3d/locked.webp" alt="" width="24" height="24" />}
      </span>
      <span className="step-words">
        <strong>{title}</strong>
        {told && detail && <span className="step-detail">{detail}</span>}
        {state === 'done' && shown !== undefined && !skipped && <Stars count={shown} size={17} label={t('node.stars', { stars: shown })} />}
        {state === 'current' && (hero ? <PawnSign className="step-go">{go}</PawnSign> : <span className="step-go button">{go}</span>)}
      </span>
    </>
  );
  const className = `step ${state}${node.kind !== 'lesson' ? ` ${node.kind}` : ''}`;
  const style = { left: at[0], top: at[1], width } as CSSProperties;
  const tip = state === 'locked' && next ? t('node.first', { title: next }) : told ? undefined : detail || undefined;
  return (
    <>
      {state === 'locked'
        ? <span className={className} style={style} data-tip={tip} role="img" aria-label={t('node.locked', { title })}>{body}</span>
        : <Link className={className} style={style} to={to} data-tip={tip}>{body}</Link>}
      {boss && (
        <div className="step-boss" style={{ left: at[0], top: at[1] }}>
          <BossFigure gate boss={boss} chapterId={chapter.id} left={left}
            mood={bossMood({ unlocked: true, beaten: state === 'done', left: state === 'current' ? 0 : left })} />
        </div>
      )}
    </>
  );
}
