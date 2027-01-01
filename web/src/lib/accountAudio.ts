import { bindSettings } from './settings';
import { studioHost } from './studio';

type SavedAudio = { profile: string; choices: Record<string, [number, string]> };
type Account = {
  accountAudio?: () => SavedAudio | undefined;
  saveAudio: (id: string, value: string) => void;
};

/** The app can get a gesture before the signed-in player's choices arrive.
 * Stay quiet in that gap and never take a shared browser's guest settings
 * as the account's own. Only a deliberate edit goes back to the server. */
export function syncAccountAudio(settings: readonly { key: string }[]) {
  if (!document.querySelector('meta[name="account-progress"]')) return () => {};
  const api = () => (window as unknown as { torreProgress?: Account }).torreProgress;
  const expected = studioHost()?.dataset.player;
  const id = (key: string) => key.replace(/^chess-jd-/, '');
  const pending = new Map<string, string>();
  let saved: SavedAudio | undefined;
  const source = bindSettings(settings, {
    read(key) {
      const name = id(key);
      return pending.get(name) ?? saved?.choices[name]?.[1] ?? (!saved && name === 'mute' ? '1' : null);
    },
    write(key, value) {
      if (!saved) pending.set(id(key), value);
      else api()?.saveAudio(id(key), value);
    },
  });
  function update() {
    const next = api()?.accountAudio?.();
    if (!next || (expected && expected !== next.profile)) return;
    saved = next;
    // The bridge can emit synchronously during a save.
    for (const [name, value] of pending) {
      pending.delete(name);
      api()?.saveAudio(name, value);
    }
    source.refresh();
  }
  window.addEventListener('torre-progress', update);
  update();
  return () => {
    window.removeEventListener('torre-progress', update);
    source.release();
  };
}
