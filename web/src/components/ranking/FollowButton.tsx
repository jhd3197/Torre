import { useTranslation } from 'react-i18next';
import { Glyph } from '../Glyph';
import { displayName, type Player } from './standings';

/** A small figure with a plus, or a check once you follow them. Only you see whom you follow. */
export function FollowButton({ player, busy, onFollow }: { player: Player; busy: boolean; onFollow: (player: Player) => void }) {
  const { t } = useTranslation('profile', { keyPrefix: 'leaderboard' });
  const label = t(player.following ? 'unfollowName' : 'followName', { name: displayName(player) });
  return (
    <button type="button" className="follow-button" aria-pressed={player.following} aria-label={label} data-tip={label} disabled={busy} onClick={() => onFollow(player)}>
      <Glyph name={player.following ? 'followed' : 'follow'} size={24} />
    </button>
  );
}
