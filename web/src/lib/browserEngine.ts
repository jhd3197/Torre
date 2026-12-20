import { Chess } from 'chess.js';
import type { EngineLine, EngineResult } from '../types';
import type { AnalysisDepth } from './settings';

const time = { quick: 250, normal: 550, deep: 1500 };

function play(board: Chess, uci: string) {
  if (!/^[a-h][1-8][a-h][1-8][nbrq]?$/.test(uci)) throw Error('Invalid move');
  return board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
}

/** Stockfish reports scores for the player on move. Torre stores White's perspective. */
export function parseLine(fen: string, message: string): EngineLine | undefined {
  const info = message.match(/^info depth (\d+) .*?multipv \d+ score (cp|mate) (-?\d+) .*?\bpv (.+)$/);
  if (!info || /upperbound|lowerbound/.test(message)) return;
  const board = new Chess(fen);
  const score = Number(info[3]) * (board.turn() === 'w' ? 1 : -1);
  const mate = info[2] === 'mate' ? score : null;
  const uci = info[4].trim().split(/\s+/).slice(0, 7);
  return { depth: Number(info[1]), cp: mate == null ? score : Math.sign(mate) * 10000,
    mate, uci, moves: uci.map(move => play(board, move)) };
}

// One single-threaded search, never used to publish a grade or a puzzle.
export async function browserLines(initialFen: string, moves: string[], depth: AnalysisDepth, signal: AbortSignal): Promise<EngineResult> {
  signal.throwIfAborted();
  const board = new Chess(initialFen || undefined);
  const start = board.fen();
  for (const move of moves) play(board, move);
  if (board.isGameOver()) return { lines: [], best: null };
  const src = import.meta.env.DEV ? 'node_modules/stockfish/bin/stockfish-19-lite-single.js' : 'assets/stockfish-lite-v1900200.js';
  const worker = new Worker(new URL(src, document.baseURI));
  return new Promise<EngineResult>((resolve, reject) => {
    const info = new Map<number, string>();
    const timer = setTimeout(() => stop(Error('Engine timed out')), 10000);
    function cancel() { stop(signal.reason); }
    function stop(error?: unknown) {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      worker.terminate();
      if (error) reject(error);
    }
    signal.addEventListener('abort', cancel);
    worker.onerror = () => stop(Error('Engine unavailable'));
    worker.onmessage = ({ data }: MessageEvent<string>) => {
      if (data === 'uciok') {
        worker.postMessage('setoption name MultiPV value 3');
        worker.postMessage('isready');
      } else if (data === 'readyok') {
        worker.postMessage('position fen ' + start + (moves.length ? ' moves ' + moves.join(' ') : ''));
        worker.postMessage('go movetime ' + time[depth]);
      } else if (data.startsWith('info depth')) {
        const rank = data.match(/ multipv (\d+) score /);
        if (rank && !/upperbound|lowerbound/.test(data) && data.includes(' pv ')) info.set(+rank[1], data);
      } else if (data.startsWith('bestmove ')) {
        try {
          const lines = [1, 2, 3].map(rank => parseLine(board.fen(), info.get(rank) || ''))
            .filter((line): line is EngineLine => !!line);
          const best = data.split(' ')[1];
          if (!best || lines[0]?.uci[0] !== best) throw Error('Incomplete engine lines');
          stop();
          resolve({ lines, best });
        } catch (error) { stop(error); }
      }
    };
    worker.postMessage('uci');
  });
}
