// My progress, how far you have come. On torre.sh the site draws it (gateway/progress.py) and keeps a place in it for
// your skills, so they stand between the days you practiced and your crests, and one for your mini-games below those.
// The statistics that used to stand here are Insights now, so their old addresses lead there.
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import { SkillStairs } from '../components/progress/SkillStairs';
import { StudioSlot } from '../components/StudioSlot';
import { isHosted } from '../lib/studio';

const Records = lazy(() => import('../components/minigames/Records').then(module => ({ default: module.Records })));

export function ProgressPage() {
  const { section } = useParams();
  const { search } = useLocation();
  useEffect(() => { document.body.dataset.page = 'coach'; }, []);
  if (!isHosted() || section || new URLSearchParams(search).has('grade')) return <Navigate to={{ pathname: '/insights', search }} replace />;
  return <Journal />;
}

function Journal() {
  const { t } = useTranslation('coach');
  const page = useRef<HTMLElement>(null);
  // Undefined until the site has drawn its part, null when it keeps no place.
  const [place, setPlace] = useState<Element | null>();
  const [shelf, setShelf] = useState<Element | null>(null);
  useLayoutEffect(() => {
    const slot = page.current!.querySelector('torre-progress')!;
    const find = () => { setPlace(slot.querySelector('#progress-skills')); setShelf(slot.querySelector('#records[data-app]')); };
    find();
    const watch = new MutationObserver(find); // another language draws the site's part anew
    watch.observe(slot, { childList: true });
    return () => watch.disconnect();
  }, []);
  return (
    <section ref={page} className="coach-hub" aria-label={t('hub.myProgress')}>
      <StudioSlot name="progress" />
      {place ? createPortal(<SkillStairs />, place) : place === null && <SkillStairs />}
      {shelf && createPortal(<Suspense fallback={null}><Records /></Suspense>, shelf)}
    </section>
  );
}
