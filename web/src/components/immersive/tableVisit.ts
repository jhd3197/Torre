import { createContext } from 'react';
import type { PlaySave } from '../../lib/storage';
import type { Place, PlayView, Room, Traveller } from './views';

export interface TableVisit {
  traveller?: Traveller;
  room?: Room;
  place?: Place;
  trainAvailable?: boolean;
  returnTo?: string;
}

// A story can seat a specific rival and suggest a camera for one match.
// Neither the regular Play settings nor the position change on arrival.
export const TableContext = createContext<TableVisit & {
  camera?: { view: PlayView; set: (next: PlayView) => void };
}>({});

export function useTableVisit(_game: PlaySave | null): TableVisit {
  return {};
}
