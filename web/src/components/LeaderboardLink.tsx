import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useHostedAccount } from '../hooks/useHostedAccount';

export function LeaderboardLink({ metric }: { metric: 'stars' | 'puzzles' }) {
  const { t } = useTranslation('profile');
  const account = useHostedAccount();
  if (!account) return null;
  const title = t('leaderboard.title');
  return (
    <Link className="button bot-leaderboard-link" to={`/leaderboard?metric=${metric}`}
      aria-label={title} title={title}>
      <img src="art/ui3d/victory.webp" alt="" width="24" height="24" />
      <span>{title}</span>
    </Link>
  );
}
