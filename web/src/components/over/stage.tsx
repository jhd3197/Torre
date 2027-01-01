// Who stands on the game over page, and where. Torre has its own hill, your king and the opponent's picture.
// torre.sh has towns and whole people, and puts its own version of this file in this place (members/over/stage.tsx):
// both keep the same names and props.
import type { ReactNode } from 'react';
import type { Bot } from '../../data/bots';
import { figureSrc } from '../../lib/pieces';
import type { Outcome } from '../../lib/stars';
import type { PlaySave } from '../../lib/storage';

/** A picture of somebody from head to toe, and where in it they stand. */
export interface Figure {
  src: string; width: number; height: number;
  /** The share of the picture's height they fill. */
  fill: number;
  /** How far down the picture their feet are. */
  foot: number;
  /** How tall they stand beside the other one. */
  tall?: number;
}
export interface Said { name: string; text: ReactNode }

/** What the site has to add: nothing here, the trip on torre.sh. */
export type Trip = undefined;
export interface Told {
  /** What the opponent says, instead of their usual line. */
  says?: Said;
  /** Somebody helps after a loss. */
  tip?: Said & { picture: string };
  /** The one big thing to do next, before a rematch. */
  lead?: ReactNode;
  /** A smaller way on, in place of "Another opponent", or of the rematch beside a big step. */
  other?: ReactNode;
  /** Good news of its own. Each is one row. */
  news?: ReactNode[];
  /** Where the button in the corner leads, instead of the opponents. */
  back?: { label: string; run: () => void };
  /** More ways on, in the three-dots menu. */
  menu?: ReactNode;
}

/** Hooks of its own may run here: the page calls it once on every render. */
export function useTold(_: { game: PlaySave; bot?: Bot; outcome: Outcome; trip: Trip; fresh: boolean; phone: boolean }): Told {
  return {};
}

const KING = { win: 'winner', draw: 'king', loss: 'king' } as const;

/** You on the left and the opponent on the right. */
export function useCast({ game, bot, picture, outcome }: { game: PlaySave; bot?: Bot; picture: string; outcome: Outcome }): { you: Figure; them: Figure } {
  const fallen = outcome === 'loss' && !!game.resigned;
  return {
    you: fallen ? { src: figureSrc(game.playerColor, 'resigned'), width: 256, height: 256, fill: 1.1, foot: .75 }
      : { src: figureSrc(game.playerColor, KING[outcome]), width: 256, height: 256, fill: .93, foot: .95, tall: .9 },
    them: bot?.coach ? { src: 'art/mascot/' + { win: 'proud', draw: 'relieved', loss: 'hug' }[outcome] + '.webp', width: 384, height: 384, fill: .78, foot: .81 }
      : { src: picture, width: 360, height: 480, fill: .84, foot: .88 },
  };
}

/** The place behind them. An `o-town` in it is moved until its ground lies under their feet. */
export const Place = (_: { game: PlaySave; bot?: Bot }) => <Backdrop />;

/** The same place behind the board of the review. */
export function Backdrop(_: { bot?: Bot }) {
  return <div className="o-hills" aria-hidden="true">
    <img className="o-cloud" src="art/home/cloud-long.webp" alt="" width="320" height="320" />
    <img className="o-cloud two" src="art/home/cloud-puff.webp" alt="" width="320" height="320" />
    <i /><i />
  </div>;
}

/** What lies in front of their feet: the grass hides the stand under every opponent. */
export const Front = () => <i className="o-grass" aria-hidden="true" />;
