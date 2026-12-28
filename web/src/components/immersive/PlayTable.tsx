import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Lens } from './models';
import { mountPlane } from './perspective';
import { layer } from './views';

// Keep the same component, buttons and live position mounted in all three views.
export function PlayTable({ scene, children, lens, journey }: { scene: ReactNode; children: ReactNode; lens: Lens; journey?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const active = !!scene && !journey;
  useLayoutEffect(() => {
    if (!active) return;
    const surface = root.current?.querySelector<HTMLElement>('.board-wrap');
    if (surface) return mountPlane(surface, lens);
  }, [active, lens]);
  return (
    <div
      ref={root}
      className={journey ? 'journey-table' : active ? 'play-table' : 'flat-table'}
      style={journey ? { backgroundImage: 'url("' + layer('walnut') + '")' } : { '--table-depth': lens.depth } as React.CSSProperties}
    >
      {scene}
      {children}
    </div>
  );
}
