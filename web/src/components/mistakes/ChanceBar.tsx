// Your chances to win in the position on the board. They start where they stood before your move and fall to what it
// left you, so the bar shows what there is to win back.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motionReduced } from '../../lib/settings';

const FALL_AFTER = 600; // ms

export function ChanceBar({ before: was, now: left }: { before: number; now: number }) {
  const before = Math.round(was), now = Math.round(left);
  const { t } = useTranslation('train');
  const [drawn, setDrawn] = useState(() => (motionReduced() ? now : before));
  useEffect(() => {
    const timer = setTimeout(() => setDrawn(now), motionReduced() ? 0 : FALL_AFTER);
    return () => clearTimeout(timer);
  }, [now]);
  const words = t('chance', { before, now });
  return (
    <span className="chance" data-tip={words} data-low={drawn < before - 5 || undefined}>
      <span className="chance-name" aria-hidden="true">{t('chances')}</span>
      <span className="chance-bar" aria-hidden="true"><i style={{ width: `${drawn}%` }} /><b style={{ left: `${before}%` }} /></span>
      <strong aria-hidden="true">{t('percent', { value: drawn })}</strong>
      <span className="sr-only">{words}</span>
    </span>
  );
}
