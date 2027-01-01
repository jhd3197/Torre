// The chapter's boss on the map. They step out when their land comes into view, wave and say one line: another
// one when you are close, when you have beaten them, and when you scroll back up to them. A tap gets an answer
// too. All of it moves once and then stands still.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { Bot } from '../../data/bots';
import { bossArt } from '../../lib/art';

export type BossMood = 'locked' | 'wait' | 'near' | 'ready' | 'beaten';
/** This many steps before the boss, they start counting them. */
const NEAR = 3;
/** They wave this long, then they wait. */
const GREETING = 2600;

export function bossMood({ unlocked, beaten, left }: { unlocked: boolean; beaten: boolean; left: number }): BossMood {
  if (beaten) return 'beaten';
  if (!unlocked) return 'locked';
  return left <= 0 ? 'ready' : left <= NEAR ? 'near' : 'wait';
}

export interface Arrival { times: number; fromAbove: boolean }

/** How often the element has come into view, and whether the last time was by scrolling back up. */
export function useArrivals(ref: RefObject<HTMLElement | null>, threshold = 0.4): Arrival {
  const [arrival, setArrival] = useState<Arrival>({ times: 0, fromAbove: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') { setArrival({ times: 1, fromAbove: false }); return; }
    let inside = false, above = false;
    const observer = new IntersectionObserver(entries => {
      const entry = entries[entries.length - 1];
      if (!entry.isIntersecting) above = entry.boundingClientRect.top < 0;
      if (entry.isIntersecting === inside) return;
      inside = entry.isIntersecting;
      if (inside) setArrival(old => ({ times: old.times + 1, fromAbove: above }));
    }, { threshold });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, threshold]);
  return arrival;
}

export function BossFigure({ boss, chapterId, mood, left, previous, eager, gate, greets }: {
  boss: Bot; chapterId: string; mood: BossMood; left: number; previous?: string; eager?: boolean;
  /** At their own gate they do not repeat what they said where their land begins. */
  gate?: boolean;
  /** Face to face, they say hello first. */
  greets?: boolean;
}) {
  const { t } = useTranslation('story');
  const stand = useRef<HTMLButtonElement>(null);
  const { times, fromAbove } = useArrivals(stand);
  // What a tap answers with, until they are met again.
  const [taps, setTaps] = useState(0);
  useEffect(() => { setTaps(0); }, [times]);
  const back = times > 1 && fromAbove && (mood === 'wait' || mood === 'near');
  const line = mood === 'locked' ? (previous ? t('says.locked', { boss: previous }) : t('says.wait'))
    : back ? t('says.back')
    : mood === 'near' ? t('says.near', { count: left })
    : mood === 'ready' ? t('says.ready')
    : t(`says.${chapterId}.${mood}` as 'says.wait');
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    setSettled(false);
    if (!times) return;
    const timer = setTimeout(() => setSettled(true), GREETING);
    return () => clearTimeout(timer);
  }, [times, taps]);
  const pose = mood === 'beaten' ? 'beaten' : settled ? 'waiting' : back && !taps ? 'surprised' : 'waving';
  const said = (taps % 2 === 1) !== !!greets ? boss.hello ?? line : line;
  const talks = times > 0 && (!gate || taps > 0 || mood !== 'wait');
  return (
    <button ref={stand} type="button" className={`boss-stand${times ? ' out' : ''}${times > 1 || taps ? ' again' : ''}`}
      aria-label={t('says.name', { name: boss.name, line: said })} onClick={() => setTaps(n => n + 1)}>
      {talks && <span className="boss-says" key={`${times}-${taps}`} aria-hidden="true">{said}</span>}
      <span className="boss-body" key={times + taps} aria-hidden="true">
        <img src={bossArt(boss, pose)} alt="" width="360" height="480" loading={eager ? undefined : 'lazy'} />
      </span>
    </button>
  );
}
