// A bot in a list of many: the face, what it goes by for short and how strong it is.
import { useTranslation } from 'react-i18next';
import { nameAmong } from '../../lib/botName';
import type { BotPick, Roster } from '../../hooks/useRoster';
import { Glyph } from '../Glyph';
import { BotFace } from './BotFace';

export function BotCell({ pick, roster, chosen, onPick }: {
  pick: BotPick; roster: Roster;
  /** On the wide page one of them is always the chosen one. */
  chosen?: boolean;
  onPick: (pick: BotPick) => void;
}) {
  const { t } = useTranslation('play');
  const { bot } = pick, won = roster.beaten(pick), locked = !!roster.lock(pick), strength = roster.strength(bot);
  return (
    <button type="button" className="bot-cell" aria-pressed={chosen} data-locked={locked || undefined}
      aria-label={[bot.name, strength, won && t('phone.beaten')].filter(Boolean).join(', ')} onClick={() => onPick(pick)}>
      <BotFace bot={bot} />
      {(won || locked) && <span className="bot-cell-mark"><Glyph name={locked ? 'lock' : 'star'} /></span>}
      <strong>{nameAmong(bot, roster.shared)}</strong>
      <small>{strength}</small>
    </button>
  );
}
