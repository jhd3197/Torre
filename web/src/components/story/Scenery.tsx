// What the Story map needs to know about the page: how wide it is, and what has come into view.
import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';

/** The element's content width, tracked as it resizes (a fallback before layout, and in tests). */
export function useWidth(ref: RefObject<HTMLElement | null>, fallback: number): number {
  const [width, setWidth] = useState(fallback);
  // Before the first paint: the page scrolls to the next step, and that has to be where it will stay.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => { if (el.clientWidth > 0) setWidth(el.clientWidth); };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

/** Adds `.in` to each `.reveal` under the root as it scrolls into view (once). */
export function useReveal(root: RefObject<HTMLElement | null>, ready: unknown) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const targets = [...el.querySelectorAll<HTMLElement>('.reveal:not(.in)')];
    if (typeof IntersectionObserver === 'undefined') { targets.forEach(t => t.classList.add('in')); return; }
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('in');
        observer.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -6% 0px' });
    targets.forEach(t => observer.observe(t));
    return () => observer.disconnect();
  }, [root, ready]);
}
