// A land of the Story as a whole screen: its sky, its hills and the ground in front, for whoever stands there.
import '../../styles/_places.scss';
import type { ReactNode } from 'react';
import { STORY_ART } from '../../lib/art';
import { RIDGES } from '../../lib/storyScenery';

export function Place({ category, className = '', id, children }: { category: string; className?: string; id?: string; children: ReactNode }) {
  const name = Object.hasOwn(RIDGES, category) ? category : 'basics';
  return (
    <div id={id} className={`place place-${name} ${className}`.trim()}>
      <img className="place-cloud" src={STORY_ART.cloud} alt="" width="224" height="224" />
      <svg className="place-ridge" viewBox="0 0 1200 160" preserveAspectRatio="none" aria-hidden="true">
        <path className="far" d={RIDGES[name].far} /><path className="near" d={RIDGES[name].near} />
      </svg>
      {children}
    </div>
  );
}
