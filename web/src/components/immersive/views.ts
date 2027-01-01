import { createSetting } from '../../lib/settings';

/** Set by vite.config.ts: whether this build has the pictures of the rooms and the companions. */
declare const TABLE_ART: boolean;

export type PlayView = 'classic' | 'journey' | 'immersive';
export const playViews: readonly PlayView[] = TABLE_ART ? ['classic', 'journey', 'immersive'] : ['classic'];
export const playView = createSetting<PlayView>('chess-jd-play-view', 'classic', playViews);
export type Room = 'sea' | 'air' | 'train';
export const cabin = createSetting<Room>('chess-jd-play-cabin', 'sea', ['sea', 'air', 'train']);
/** Where the opponent lives, for a build that has pictures of it: one for a narrow view and one for a wide table. */
export interface Place { name: string; picture: string; wide: string }
/** Play there, or in one of the rooms above. */
export const outside = createSetting<'on' | 'off'>('chess-jd-play-outside', 'on', ['on', 'off']);
/** A scripted journey takes precedence for this match, without overwriting the player's preferred room. */
export function useRoom(fixed?: Room, trainAvailable = false) {
  const saved = cabin.use();
  return fixed ?? (saved === 'train' && !trainAvailable ? 'sea' : saved);
}
export const shades = createSetting<'up' | 'down'>('chess-jd-play-shade', 'up', ['up', 'down']);
export const scenery = createSetting<'play' | 'pause'>('chess-jd-play-scenery', 'play', ['play', 'pause']);
export const layer = (file: string) => 'art/story/ride-south/' + file + '.webp';

export interface Traveller {
  id: string;
  name: string;
  home: string;
  /** How the names of their pictures at the table begin. */
  prefix: string;
  /** One picture of the whole person, in place of those. */
  figure?: string;
}
// Optional names for level-based Stockfish games. Never give a named bot another bot's face.
const cast: readonly Traveller[] = [
  { id: 'lucia', name: 'Lucía', home: 'Caracas', prefix: 'lucia-' },
  { id: 'luisito', name: 'Luisito', home: 'Guanare', prefix: '' },
];
export const people: readonly Traveller[] = TABLE_ART ? cast : [];
