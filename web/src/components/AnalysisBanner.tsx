// Saved games the engine has not gone through yet: Rooky offers to, and shows how far it is. `plain` leaves the words
// to the page around it.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isHosted } from '../lib/studio';
import { useAnalysis, useToast } from '../state/AppData';
import { Mascot, type MascotPose } from './Reward';

const SECONDS_PER_GAME = 2; // several games at a time on half the cores

export function AnalysisBanner({ plain }: { plain?: boolean }) {
  const { analysis: status, startAnalysis, stopAnalysis } = useAnalysis();
  const toast = useToast();
  const { t } = useTranslation('board');
  const [busy, setBusy] = useState(false);
  if (!status) return null;

  const act = (action: () => Promise<void>) => async () => {
    setBusy(true);
    try { await action(); } catch (error) { toast((error as Error).message); } finally { setBusy(false); }
  };
  const strip = (pose: MascotPose, words: React.ReactNode, action?: React.ReactNode) => (
    <div className={`analysis-runner ${plain ? 'is-plain' : ''}`} role={status.running ? 'status' : undefined}>
      {!plain && <Mascot pose={pose} size={92} />}
      {words && <div className="analysis-words">{words}</div>}
      {action}
    </div>
  );

  if (status.running) {
    const { current } = status;
    return strip('magnify', <>
      <strong>{current?.mining ? t('analysis.mining') : t('analysis.running')}</strong>
      <span>{t('analysis.progress', { done: status.done, total: status.total })}{current && !current.mining && `, ${t('analysis.versus', { opponent: current.opponent || t('analysis.unknown') })}`}</span>
      <progress max={status.total} value={status.done} aria-label={t('analysis.progressLabel')} />
    </>, <button type="button" className="button" disabled={busy} onClick={act(stopAnalysis)}>{t('analysis.stop')}</button>);
  }
  if (status.error && !status.batchLimit) {
    return strip('confused', <><strong>{t('analysis.stopped')}</strong><span>{status.error}</span></>,
      <button type="button" className="button primary" disabled={busy} onClick={act(startAnalysis)}>{t('analysis.retry')}</button>);
  }
  if (!status.remaining) return null;
  if (!status.engine) {
    return strip('shrug', <><strong>{t('analysis.notAnalyzed', { count: status.remaining })}</strong>{!isHosted() && <span>{t('analysis.install')}</span>}</>);
  }
  const start = (label: string) => <button type="button" className="button primary" disabled={busy} onClick={act(startAnalysis)}>{label}</button>;
  if (status.batchLimit) {
    return strip('study', !plain || status.error ? <>
      {!plain && <strong>{t('analysis.notAnalyzedYet', { count: status.remaining })}</strong>}
      {status.error && <span>{status.error}</span>}
    </> : null, start(t('analysis.batch', { count: Math.min(status.remaining, status.batchLimit) })));
  }
  const minutes = Math.max(1, Math.round(status.remaining * SECONDS_PER_GAME / 60));
  return strip('study', <>
    {!plain && <strong>{status.outdated ? t('analysis.toAnalyze', { count: status.remaining, outdated: status.outdated })
      : t('analysis.notAnalyzedYet', { count: status.remaining })}</strong>}
    <span>{t('analysis.estimate', { minutes })}</span>
  </>, start(t('analysis.all')));
}
