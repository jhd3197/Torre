import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useHostedAccount } from '../../hooks/useHostedAccount';

export function BotLeaderboardLink() {
  const { t } = useTranslation('profile');
  const account = useHostedAccount();
  if (!account) return null;
  return <Link className="button bot-leaderboard-link" to="/play/leaderboard">{t('leaderboard.title')}</Link>;
}
