// Someone about as strong as the player, from the people of the countries, the themes and the regulars.
import type { Bot } from '../data/bots';
import type { BotCollection } from '../data/collections';
import { useBotCollections } from './useBotCollections';

export interface NextOpponent { bot: Bot; collection: BotCollection }

export function useNextOpponent(): NextOpponent | undefined {
  const { collections, suggestion } = useBotCollections();
  let best: NextOpponent | undefined;
  for (const collection of collections) {
    if (collection.kind !== 'country' && collection.kind !== 'theme' && collection.id !== 'always') continue;
    for (const bot of collection.bots) {
      if (!bot.coach && (!best || Math.abs(bot.elo - suggestion.target) < Math.abs(best.bot.elo - suggestion.target))) best = { bot, collection };
    }
  }
  return best;
}

/** Their page in the lobby, with them picked. */
export const opponentPath = ({ bot, collection }: NextOpponent) => `/play/bots/${collection.id}?bot=${encodeURIComponent(bot.id)}`;
