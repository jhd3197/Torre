import { createElement } from 'react';
import { isHosted } from '../lib/studio';

type Slot = 'home-actions' | 'today' | 'news' | 'inbox' | 'play-actions' | 'progress' | 'ai';

/** React decides where extensions belong. The host owns only their contents. */
export function StudioSlot({ name }: { name: Slot }) {
  return isHosted() ? createElement('torre-' + name) : null;
}
