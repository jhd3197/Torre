// /insights: what your games say, in a few pictures. Where they are lost, how the accuracy moves, the mistakes that
// cost most, the results by colour and opening, and your moves by grade. Everything counts bot games too
// (GET /api/findings), and every picture ends in one thing to do.
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import '../styles/_findings.scss';
import { AnalysisBanner } from '../components/AnalysisBanner';
import { Accuracy } from '../components/insights/Accuracy';
import { useFindings } from '../components/insights/findings';
import { Kinds } from '../components/insights/Kinds';
import { Mountains } from '../components/insights/Mountains';
import { Starts } from '../components/insights/Starts';
import { TooEarly } from '../components/insights/TooEarly';
import { MoveBrowser } from '../components/MoveBrowser';
import { Mascot } from '../components/Reward';
import { useAnalysis } from '../state/AppData';

export function InsightsPage() {
  const { t } = useTranslation('insights');
  const { section } = useParams();
  const { search, hash } = useLocation();
  const running = !!useAnalysis().analysis?.running;
  const { found, failed, retry } = useFindings(running);
  useEffect(() => { document.body.dataset.page = 'insights'; }, []);
  useEffect(() => { if (found && hash) document.getElementById(hash.slice(1))?.scrollIntoView?.(); }, [found, hash]);
  // The page had tabs once.
  if (section) return <Navigate to={{ pathname: '/insights', search, hash: section === 'openings' ? '#openings' : '' }} replace />;

  let body;
  if (!found) {
    body = failed ? (
      <div className="findings-note" role="alert">
        <Mascot pose="confused" size={150} />
        <p>{t('loadError')}</p>
        <button type="button" className="button primary" onClick={retry}>{t('status.retry')}</button>
      </div>
    ) : <div className="mountains is-waiting" role="status" aria-label={t('status.loading')} />;
  } else if (found.accuracy.length < found.enough.phases) {
    body = <><TooEarly found={found} />{found.starts.length > 0 && <Starts found={found} />}</>;
  } else {
    body = <>
      <div data-analysis-runner=""><AnalysisBanner /></div>
      <Mountains found={found} />
      <div className="findings-pair"><Accuracy found={found} /><Kinds found={found} /></div>
      <Starts found={found} />
      <MoveBrowser fresh={running} />
    </>;
  }
  return (
    <section id="insights" className="coach-hub findings" aria-label={t('label')}>
      {body}
    </section>
  );
}
