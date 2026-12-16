import { api, ApiError } from './api';
import i18n from '../i18n';
import type { PlaySave } from './storage';

export async function exportPlay(game: PlaySave, playerName: string, botName: string) {
  const { filename, report } = await api<{ filename: string; report: unknown }>('api/export', {
    initialFen: game.initialFen, moves: game.moves.map(move => move.uci),
    timings: game.timings ?? [], playerColor: game.playerColor,
    headers: {
      White: game.playerColor === 'white' ? playerName : botName,
      Black: game.playerColor === 'black' ? playerName : botName,
      Result: game.result ?? '*', TimeControl: '-',
      ...(game.resigned ? { Termination: 'resignation' } : {}),
    },
  });
  download(new Blob([JSON.stringify(report, null, 2) + '\n'], { type: 'application/json' }), filename);
}

/** Fetch first so a failed or empty export can show its message instead of saving JSON as a game. */
export async function exportLibrary(format: 'pgn' | 'jdm') {
  const response = await fetch(`api/library/export.${format}`, { headers: { 'X-Lang': i18n.language } });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(body?.error || '', response.status);
  }
  if (/text\/html|application\/json/i.test(response.headers.get('Content-Type') ?? '')) throw new Error();
  const file = await response.blob();
  if (!file.size) throw new Error();
  download(file, `games.${format}`);
  return { bytes: file.size, pgnBytes: Number(response.headers.get('X-Torre-Pgn-Bytes')) };
}

function download(file: Blob, filename: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  const revoke = URL.revokeObjectURL.bind(URL);
  setTimeout(() => revoke(url), 1000);
}
