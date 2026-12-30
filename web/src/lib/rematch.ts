// Where a bot from a saved game is played again: its collection, with the bot picked and ready to start.
import { botCollections, collectionOf, lockOf } from '../data/collections';

/** Null for a bot that cannot be played now, such as one from an event that is over. */
export function rematchPath(id: string | null | undefined): string | null {
  if (!id) return null;
  const collection = collectionOf(botCollections(), id), bot = collection?.bots.find(one => one.id === id);
  return collection && bot && !bot.coach && !lockOf(collection, bot) ? `/play/bots/${collection.id}?bot=${encodeURIComponent(id)}` : null;
}
