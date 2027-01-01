// A clay scene to stand in front of: the hall a legend played in, or a chess town for everybody else.
import { eraArt, legendVenue } from '../../data/legends';
import type { Bot } from '../../data/bots';
import type { BotCollection } from '../../data/collections';

const town = (name: string) => `art/video/venue-${name}.webp`;
const PLACES: Record<string, string> = {
  germany: town('berlin-1852'), usa: town('new-york-1956'), italy: town('zurich'), japan: town('bled'), panama: town('varna'), venezuela: town('varna'),
  engines: town('new-york-1997'), yours: town('leipzig'),
  winter: eraArt('cold-war'), party: town('moscow-match'), love: town('paris-opera-1858'), spooky: town('london-1851'), lucky: town('paris-opera-1858'), fiesta: town('varna'),
};
/** Out in the open, and at home in any trade. */
const TOWNS = [town('riga'), town('zurich'), town('varna'), town('bled'), eraArt('romantic'), town('wijk-aan-zee-1999')];

export function sceneOf(bot: Bot, collection?: BotCollection): string {
  const own = bot.masterId ? legendVenue(bot.masterId) : PLACES[collection?.theme ?? collection?.id ?? ''];
  if (own) return own;
  if (bot.masterId) return eraArt('golden');
  let sum = 0;
  for (const letter of bot.id) sum = (sum * 31 + letter.charCodeAt(0)) >>> 0;
  return TOWNS[sum % TOWNS.length];
}

export function Scenery({ bot, collection }: { bot: Bot; collection?: BotCollection }) {
  const scene = sceneOf(bot, collection);
  return <>
    <img className="scenery-cloud" src="art/home/cloud-long.webp" alt="" />
    <img className="scenery-cloud" src="art/home/cloud-puff.webp" alt="" />
    <img key={scene} className="scenery" src={scene} alt="" />
  </>;
}
