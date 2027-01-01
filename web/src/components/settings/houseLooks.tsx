// The three piece sets and five boards that every Torre comes with.
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PIECE_SETS, pieceSet, pieceSrc } from '../../lib/pieces';
import { BOARD_THEMES, boardTheme } from '../../lib/settings';

export type LookKind = 'pieces' | 'board';
export interface Look {
  id: string;
  name: string;
  picture: ReactNode;
  /** More words that find it, such as the country it comes from. */
  words?: string;
}
export interface Looks {
  /** Everything there is to choose from, in the order it is shown. */
  all: Look[];
  chosen: string;
  /** Says whether it worked. */
  choose: (id: string) => boolean | Promise<boolean>;
  /** Where there are others. */
  more?: { to: string; name: string; pictures: ReactNode[] };
}

/** The knight of a set. It tells two sets apart better than any other piece. */
export const Knight = ({ set }: { set: Parameters<typeof pieceSrc>[1] }) => (
  <img className={`pieces-${set}`} src={pieceSrc('N', set)} width="220" height="220" alt="" loading="lazy" />
);

export function useHouseLooks(kind: LookKind): Looks {
  const { t } = useTranslation('settings');
  const set = pieceSet.use(), theme = boardTheme.use();
  if (kind === 'pieces') return {
    all: PIECE_SETS.map(id => ({ id, name: t(`pieces.sets.${id}`), picture: <Knight set={id} /> })),
    chosen: set,
    choose: id => { pieceSet.set(PIECE_SETS.find(known => known === id) ?? pieceSet.fallback); return true; },
  };
  return {
    all: BOARD_THEMES.map(id => ({ id, name: t(`board.themes.${id}`), picture: <span className={`look-board board-${id}`} /> })),
    chosen: theme,
    choose: id => { boardTheme.set(BOARD_THEMES.find(known => known === id) ?? boardTheme.fallback); return true; },
  };
}
