import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useWelcoming } from '../FirstRunContext';
import { useHostedAccount } from '../../hooks/useHostedAccount';
import { api } from '../../lib/api';
import { formatNumber } from '../../lib/format';
import { weeklyRace, type RaceList } from '../../lib/weeklyRace';
import { displayName, WIN } from '../ranking/standings';
import '../../styles/_week.scss';

// One request on return. An old gateway, a private player or an empty week
// leaves Home alone. Recheck on coming back to a tab or crossing midnight UTC.
export function WeeklyRace() {
  const account = useHostedAccount();
  const welcome = useWelcoming();
  const [list, setList] = useState<RaceList | null>(null);
  const { t, i18n } = useTranslation('story');
  useEffect(() => {
    if (!account || welcome) return;
    let controller: AbortController | undefined;
    let timer: number;
    let checked = 0;
    const load = () => {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      checked = Date.now();
      api<RaceList>('auth/bot-leaderboard?race=1', undefined, request.signal)
        .then(data => { if (!request.signal.aborted) setList(data?.race ? data : null); })
        .catch(() => { if (!request.signal.aborted) setList(null); });
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setList(null);
        if (!document.hidden) load();
        else checked = 0;
      }, 86400000 - checked % 86400000 + 1000);
    };
    const resume = () => { if (!document.hidden && Date.now() - checked > 60000) load(); };
    load();
    document.addEventListener('visibilitychange', resume);
    return () => {
      controller?.abort();
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [account, welcome]);

  const race = weeklyRace(list, i18n.language);
  if (!race || !account || welcome) return null;
  const { place, points, today, target, runnerUp, passed, toTop, top } = race;
  const rank = place ? t('race.rank', { place }) : t('week.title');
  const score = t('race.score', { count: points, score: formatNumber(points) });
  const gap = target ? target.points - points : 0;
  const detail = passed.length ? t('climb.passed', { names: displayName(passed[0]) })
    : target ? t(gap ? 'race.chase' : 'race.tie', { count: gap, name: displayName(target) })
    : runnerUp ? t('race.ahead', { count: points - runnerUp.points, name: displayName(runnerUp) })
    : toTop ? t('week.need', { count: toTop, top }) : t('climb.lead');
  return (
    <section className="home-race" aria-label={t('week.title')}>
      <Link className="race-table" to="/leaderboard" aria-label={`${rank}. ${score}. ${detail}. ${t('week.open')}`}>
        <img src="art/ui3d/victory.webp" width="46" height="46" alt="" />
        <span>
          <strong>{rank} · {score}</strong>
          <span>{detail}</span>
        </span>
      </Link>
      {today > 0 && <span className="race-today">{t('race.today', { score: formatNumber(today) })}</span>}
      <Link className="race-play" to="/play/bots">
        <strong>{t('race.play')}</strong>
        <span>{t('race.win', { count: WIN.points })}</span>
      </Link>
    </section>
  );
}
