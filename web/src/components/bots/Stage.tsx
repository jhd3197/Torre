// Where the chosen bot stands. On a wide screen it fills the left half behind the panel, on a phone it is the top of the sheet.
import { useRef, type CSSProperties } from 'react';
import { botPicture, type Bot } from '../../data/bots';
import type { BotCollection } from '../../data/collections';
import { useFloor } from '../../hooks/useFloor';
import { Scenery } from './Scenery';

export interface StageProps {
  bot: Bot;
  collection?: BotCollection;
  /** It can't be played now: it stands in the shade. */
  locked?: boolean;
  /** At the top of a phone's sheet. */
  small?: boolean;
}

export function Stage({ bot, collection, locked, small }: StageProps) {
  const ground = useRef<HTMLDivElement>(null);
  const floor = useFloor(ground, '.bot-match', bot.id);
  return (
    <div className="bot-stage" ref={ground} data-theme={collection?.theme} data-locked={locked || undefined} data-small={small || undefined} style={{ '--floor': `${floor}px` } as CSSProperties}>
      <Scenery bot={bot} collection={collection} />
      <img key={bot.id} className="bot-figure" src={botPicture(bot)} alt={bot.name} width="360" height="480" />
    </div>
  );
}
