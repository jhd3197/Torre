// Playing alone, for stars, or with Rooky at your side, for practice.
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Bot } from '../../data/bots';
import { createFlag } from '../../lib/settings';
import type { PlaySave } from '../../lib/storage';
import { Mascot, Star } from '../Reward';
import { HelpChoice } from './HelpChoice';

/** What you chose for your last game. */
export const rookyHelps = createFlag('chess-jd-rooky-helps', false);

/** The choice on a bot's card, and what the game then starts with. Rooky himself always helps. */
export function useRookyHelp(bot: Bot): { choice: ReactNode; starts: () => Partial<PlaySave> } {
  const { t } = useTranslation('play');
  const on = rookyHelps.use();
  if (bot.coach) return { choice: null, starts: () => ({ coached: true }) };
  return {
    starts: () => (on ? { coached: true } : {}),
    choice: <>
      <HelpChoice value={on ? 'rooky' : 'alone'} onChange={id => rookyHelps.set(id === 'rooky')} options={[
        { id: 'alone', art: <Star size={44} />, title: t('lobby.help.alone'), note: t('lobby.help.aloneNote') },
        { id: 'rooky', art: <Mascot pose="point-board" size={48} />, title: t('lobby.help.rooky'), note: t('lobby.help.rookyNote') },
      ]} />
      {on && <p className="bot-note">{t('lobby.help.noStars')}</p>}
    </>,
  };
}
