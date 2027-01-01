// The Coach page: the one weakness you work on now, and the way to fix it (components/CoachHome.tsx).
// The AI coach is read once here, for the model menu beside the way back and for the coach's notes below.
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ModelMenu, useCoach } from '../components/CoachCard';
import { CoachHome } from '../components/CoachHome';
import { PageTools } from '../components/PageTools';

export function CoachPage() {
  const { t } = useTranslation('coach');
  const coach = useCoach();
  useEffect(() => { document.body.dataset.page = 'coach'; }, []);
  return (
    <section className="coach-hub" aria-label={t('hub.label')}>
      <PageTools><ModelMenu state={coach} /></PageTools>
      <CoachHome coach={coach} />
    </section>
  );
}
