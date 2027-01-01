import { useLayoutEffect, useState, type RefObject } from 'react';

/** How many pixels at the foot of a stage lie under the card beside it, so whoever stands there stands above it.
 *  `key` names what the card is about: another bot has a card of its own. */
export function useFloor(stage: RefObject<HTMLElement | null>, card: string, key: string): number {
  const [floor, setFloor] = useState(0);
  useLayoutEffect(() => {
    const ground = stage.current, cover = ground?.parentElement?.querySelector(card);
    if (!ground || !cover) return;
    const measure = () => setFloor(Math.max(0, Math.round(ground.getBoundingClientRect().bottom - cover.getBoundingClientRect().top)));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(cover);
    observer.observe(ground);
    return () => observer.disconnect();
  }, [stage, card, key]);
  return floor;
}
