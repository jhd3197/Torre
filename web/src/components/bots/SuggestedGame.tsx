import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { botPicture, type Bot } from '../../data/bots';
import type { BotCollection } from '../../data/collections';
import type { BotSuggestion } from '../../lib/botSuggestion';

export interface BotPick { bot: Bot; collection: BotCollection }

/** Both actions lead to setup. A saved game stays intact until the player chooses Start. */
export function SuggestedGame({ pick, coach, reason, onPick }: {
  pick: BotPick; coach: BotPick; reason: BotSuggestion['reason']; onPick: (choice: BotPick) => void;
}) {
  const { t } = useTranslation('play');
  return (
    <div className="suggested-game">
      <img src={botPicture(pick.bot)} alt="" width="72" height="72" />
      <div>
        <strong>{pick.bot.name} · {pick.bot.elo}</strong>
        <p>{t(`suggest.${reason}`)}{' '}
          {reason === 'start' && <Link className="text-button" to="/story/placement" state={{ fromBots: true }}>{t('story:check.start')}</Link>}
        </p>
      </div>
      <button className="bots-button solid" type="button" onClick={() => onPick(pick)}>{t('suggest.try', { name: pick.bot.name })}</button>
      <button className="bots-button" type="button" onClick={() => onPick(coach)}>{t('suggest.coach')}</button>
    </div>
  );
}
