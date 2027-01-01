import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChessBoard } from '../components/ChessBoard';
import { Glyph } from '../components/Glyph';
import { NavIcon } from '../components/NavIcon';
import { ClockButton } from '../components/StartButton';
import { usePlanning } from '../hooks/usePlanning';
import { useSounds } from '../hooks/useSounds';
import { useShare } from '../hooks/useShare';
import { useToastMessage } from '../state/AppData';
import { api, ApiError } from '../lib/api';
import { pieceSrc, usePieceSet } from '../lib/pieces';
import type { BoardState, Castle, Color, EngineResult, Move } from '../types';
import '../styles/_chess960.scss';
import type { Language } from '../i18n';
import { sanText } from '../lib/notation';

interface Options { color: Color; level: number; local: boolean }
interface Saved extends Options { id: string; seed: number; moves: string[]; result: string; date: string }
interface Position extends BoardState {
  seed: number; moves: Move[]; castles: Castle[]; game?: Saved;
}
const service = 'api/chess960/';
const request = <T,>(route: string, body?: unknown, signal?: AbortSignal) => api<T>(service + route, body, signal);
const line = (state: Position) => ({ seed: state.seed, moves: state.moves.map(m => m.uci) });
async function analyze(board: Position, signal: AbortSignal) {
  const payload = line(board);
  try {
    return await request<EngineResult>('review', payload, signal);
  } catch (error) {
    // A replacement engine can be warming up. Retry only this read, at most once.
    if (!(error instanceof ApiError) || error.status !== 503 || signal.aborted) throw error;
    await new Promise(resolve => setTimeout(resolve, 350));
    return request<EngineResult>('review', payload, signal);
  }
}
const randomSeed = () => Math.floor(Math.random() * 960);
function initialSeed() {
  const n = new URLSearchParams(location.search).get('seed');
  return n && /^\d{1,3}$/.test(n) && +n < 960 ? +n : randomSeed();
}

function Sheet({ title, close, children }: {title: string; close: () => void; children: ReactNode}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} aria-labelledby="shuffle-heading" onCancel={close}>
    <header><h2 id="shuffle-heading">{title}</h2><button aria-label="×" onClick={close}><Glyph name="cross" size={22} /></button></header>
    {children}
  </dialog>;
}

export function Chess960Page() {
  const { i18n } = useTranslation();
  const tr = (en: string, es: string, pt: string, de: string) => ({ en, es, pt, de })[i18n.language as Language] ?? en;
  const [seed, setSeed] = useState(initialSeed);
  const [options, setOptions] = useState<Options>({color:'white', level:4, local:false});
  const [game, setGame] = useState<Position | null>(null);
  const [past, setPast] = useState<Position | null>(null);
  const [analysis, setAnalysis] = useState<EngineResult | null>(null);
  const [pending, setPending] = useState('');
  const [status, setStatus] = useState('position');
  const [error, setError] = useState('');
  const [flipped, setFlipped] = useState(false);
  const [sheet, setSheet] = useState<'setup' | 'library' | 'pgn' | null>(null);
  const [library, setLibrary] = useState<Saved[]>([]);
  const [text, setText] = useState('');
  const [saved, setSaved] = useState<Saved | null>(null);
  const [dirty, setDirty] = useState(false);
  const lock = useRef(false);
  const active = useRef<AbortController | null>(null);
  const currentMove = useRef<HTMLButtonElement>(null);
  const board = past ?? game;
  const planning = usePlanning(board);
  const sounds = useSounds();
  const toast = useToastMessage();
  const pieces = usePieceSet();
  const ply = board?.moves.length ?? 0;
  const busy = !!status;
  const botTurn = (state: Position, settings: Options) => !state.result && !settings.local && state.turn !== settings.color;
  const awaitingBot = game && botTurn(game, options);

  // All state changes, including takebacks, go through one exclusive turn. The server
  // validates each move. Only the complete live line can replace a saved record.
  async function run(action: string, work: (signal: AbortSignal) => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    const controller = active.current = new AbortController();
    setStatus(action);
    setError('');
    try {
      await work(controller.signal);
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : tr('Try again.', 'Inténtalo de nuevo.', 'Tente de novo.', 'Versuch es erneut.'));
    } finally {
      if (active.current === controller) {
        lock.current = false;
        setPending('');
        setStatus('');
      }
    }
  }

  const openPosition = useEffectEvent(() => {
    void run('position', async signal => {
      setGame(await request<Position>('position', { seed }, signal));
    });
  });
  useEffect(() => {
    openPosition();
    return () => {
      active.current?.abort();
      active.current = null;
      lock.current = false;
    };
  }, []); // The initial position only. Later starts use newGame.
  useEffect(() => {
    const button = currentMove.current;
    const list = button?.parentElement;
    if (button && list) list.scrollLeft = button.offsetLeft - list.clientWidth / 2 + button.clientWidth / 2;
  }, [ply, game]);

  function show(state: Position, record: Saved | null, settings: Options) {
    setGame(state);
    setSeed(state.seed);
    setOptions(settings);
    setFlipped(settings.color === 'black');
    setSaved(record);
    setPast(null);
    setAnalysis(null);
    setDirty(false);
    setSheet(null);
  }

  async function save(state: Position, record: Saved | null, settings: Options, signal: AbortSignal) {
    setDirty(true);
    setStatus('save');
    const row = await request<Saved>('save', { ...line(state), color:settings.color, level:settings.level,
      local:settings.local, result:state.result ?? '*', id:record?.id }, signal);
    setSaved(row);
    setDirty(false);
    return row;
  }

  async function reply(state: Position, record: Saved | null, settings: Options, signal: AbortSignal) {
    if (!botTurn(state, settings)) return;
    setStatus('bot');
    const next = await request<Position>('bot', { ...line(state), level:settings.level }, signal);
    if (signal.aborted) return;
    sounds.move(next.moves.at(-1)?.san);
    setGame(next);
    await save(next, record, settings, signal);
  }

  function newGame(number: number, settings: Options) {
    void run('position', async signal => {
      const next = await request<Position>('position', { seed:number, local:settings.local }, signal);
      show(next, null, settings);
      await reply(next, null, settings, signal);
    });
  }

  function play(uci: string) {
    if (!game || past || awaitingBot || busy || dirty || game.result) return;
    void run('move', async signal => {
      setPending(uci);
      if (game.castles.some(c => c.uci === uci)) sounds.move('O-O');
      else sounds.drop(game.pieces, uci);
      const next = await request<Position>('move', { ...line(game), move:uci, local:options.local }, signal);
      setPending('');
      setGame(next);
      setAnalysis(null);
      const record = await save(next, saved, options, signal);
      await reply(next, record, options, signal);
    });
  }

  function jump(index: number) {
    if (!game || busy) return;
    setAnalysis(null);
    if (index === game.moves.length) { setPast(null); return; }
    void run('review', async signal => {
      setPast(await request<Position>('position', { seed, moves:line(game).moves.slice(0, index) }, signal));
    });
  }

  const undoCount = options.local || game?.turn !== options.color ? 1 : 2;
  function undo() {
    if (!game || game.moves.length < undoCount) return;
    void run('undo', async signal => {
      const next = await request<Position>('position', { seed, moves:line(game).moves.slice(0, -undoCount) }, signal);
      setGame(next);
      setAnalysis(null);
      await save(next, saved, options, signal);
    });
  }

  function openLibrary() {
    void run('library', async signal => {
      const {games} = await request<{games:Saved[]}>('games', undefined, signal);
      setLibrary(games);
      setSheet('library');
    });
  }
  function load(id: string) {
    void run('load', async signal => {
      const next = await request<Position>('load', {id}, signal);
      show(next, next.game!, next.game!);
      await reply(next, next.game!, next.game!, signal);
    });
  }
  function remove(id: string) {
    if (!window.confirm(tr('Delete this saved game and disable its share links?', '¿Borrar esta partida y desactivar sus enlaces?', 'Apagar esta partida salva e desativar os links dela?', 'Diese gespeicherte Partie löschen und die Freigabelinks deaktivieren?'))) return;
    void run('delete', async signal => {
      await request('delete', {id}, signal);
      setLibrary(rows => rows.filter(row => row.id !== id));
      if (saved?.id === id) setSaved(null);
    });
  }

  async function exportPGN() {
    if (!game) return;
    await run('pgn', async signal => {
      const {pgn} = await request<{pgn:string}>('export', { ...line(game), color:options.color,
        level:options.level, local:options.local, result:game.result ?? '*' }, signal);
      setText(pgn);
      setSheet('pgn');
    });
  }
  const sharer = useShare(exportPGN);
  function importPGN() {
    void run('import', async signal => {
      const next = await request<Position>('import', {pgn:text}, signal);
      const settings = { ...options, color:'white' as const, local:true };
      show(next, null, settings);
      await save(next, null, settings, signal);
    });
  }

  const variant = tr('Chess960', 'Ajedrez960', 'Xadrez960', 'Schach960');
  const title = variant + ' · #' + seed;
  const color = (side: Color) => side === 'white' ? tr('White','Blancas', 'Brancas', 'Weiß') : tr('Black','Negras', 'Pretas', 'Schwarz');
  function player(side: Color) {
    const name = options.local ? color(side) : options.color === side ? tr('You', 'Tú', 'Você', 'Du') : 'Stockfish · ' + options.level;
    return <div className="shuffle-player">
      <img alt="" src={pieceSrc(side === 'white' ? 'N' : 'n', pieces)} width="32" height="32" />
      <strong>{name}</strong>
      {board?.turn === side && !board.result && <span>{past || options.local ? tr('To move','Al turno', 'Joga agora', 'Am Zug')
        : side === options.color ? tr('Your turn','Tu turno', 'Sua vez', 'Du bist am Zug') : tr('Thinking…','Pensando…', 'Pensando…', 'Denkt nach…')}</span>}
    </div>;
  }
  const first = analysis?.lines[0];
  const alert = error && <p role="alert">{error}</p>;
  const close = () => { setSheet(null); setError(''); };
  const statusText = !board ? tr('Setting the board…','Preparando el tablero…', 'Montando o tabuleiro…', 'Brett wird aufgebaut…')
    : past ? tr('Review','Repaso', 'Revisão', 'Rückblick') + ' · ' + ply + ' / ' + game!.moves.length
    : game?.result ? game.result + ' · ' + (game.termination === 'checkmate' ? tr('Checkmate','Jaque mate', 'Xeque-mate', 'Schachmatt') : tr('Game over','Fin de partida', 'Fim de partida', 'Partie beendet'))
    : status === 'bot' || awaitingBot ? tr('Stockfish to move', 'Turno de Stockfish', 'Vez do Stockfish', 'Stockfish ist am Zug')
    : board.check ? tr('Check', 'Jaque', 'Xeque', 'Schach') : options.local ? color(board.turn) : tr('Your move','Tu turno', 'Sua vez', 'Du bist am Zug');

  return <div className="shuffle">
    <header className="shuffle-top">
      <Link to="/play/bots">Bots</Link>
      <h1>{variant} <span>#{seed}</span></h1>
      <button type="button" onClick={openLibrary} disabled={busy || dirty}>{tr('Saved','Guardadas', 'Salvas', 'Gespeicherte Partien')}</button>
    </header>
    <div className="shuffle-grid">
      <section className="shuffle-table" aria-label={title}>
        {player(flipped ? 'white':'black')}
        <ChessBoard board={board} flipped={flipped} planning={planning} placing={pending}
          movable={past || dirty || awaitingBot ? false : options.local ? 'turn' : options.color}
          onMove={play} lastMove={board?.moves.at(-1)?.uci} busy={busy}
          bestMove={analysis?.best} />
        {player(flipped ? 'black':'white')}
      </section>
      <section className="shuffle-panel">
        <div className="shuffle-status">
          <strong aria-live="polite">{statusText}</strong>
          <small>{dirty ? tr('Saving…','Guardando…', 'Salvando…', 'Wird gespeichert…') : saved ? tr('Saved','Guardada', 'Salva', 'Gespeichert') : tr('Unrated','Sin puntos', 'Não vale rating', 'Ungewertet')}</small>
        </div>
        <div className="shuffle-history">
          <button disabled={busy || !ply} aria-label={tr('Previous move','Jugada anterior', 'Lance anterior', 'Voriger Zug')} onClick={() => jump(ply-1)}><NavIcon to="previous" size={21} /></button>
          <div>
            {!game?.moves.length ? <span>{tr('Tap or drag a piece to start','Toca o arrastra una pieza', 'Toque ou arraste uma peça para começar', 'Tippe eine Figur an oder zieh sie, um zu beginnen.')}</span>
              : <button disabled={busy} aria-current={ply===0} onClick={() => jump(0)}>{tr('Start','Inicio', 'Início', 'Anfang')}</button>}
            {game?.moves.map((move,i) => <button key={i} ref={ply === i+1 ? currentMove : null}
              disabled={busy} aria-current={ply === i+1} onClick={() => jump(i+1)}>
              {i%2 === 0 ? (1+i/2)+'. ' : ''}{sanText(move.san)}
            </button>)}
          </div>
          <button disabled={busy || !past} aria-label={tr('Next move','Siguiente jugada', 'Próximo lance', 'Nächster Zug')} onClick={() => jump(ply+1)}><NavIcon to="next" size={21} /></button>
        </div>
        {!sheet && alert}
        {error && !sheet && (dirty || awaitingBot || !game) && <button onClick={() => {
          if (!game) return newGame(seed, options);
          void run('retry', async signal => {
            const record = dirty ? await save(game, saved, options, signal) : saved;
            await reply(game, record, options, signal);
          });
        }}>{tr('Retry','Reintentar', 'Tentar de novo', 'Erneut versuchen')}</button>}
        {board && !past && !board.result && !awaitingBot && board.castles.length > 0 && <div className="shuffle-castle">
          {tr('Move the king onto its rook to castle.', 'Enroca moviendo el rey sobre su torre.', 'Para rocar, leve o rei até a torre.', 'Zieh den König zur Rochade auf seinen Turm.')}
          {board.castles.map(c => <button key={c.uci} disabled={busy || dirty} onClick={() => play(c.uci)}>
            {c.kingTo[0] === 'g' ? 'O-O' : 'O-O-O'} · {tr('King','Rey', 'Rei', 'König')} {c.kingTo} · {tr('Rook','Torre', 'Torre', 'Turm')} {c.rookTo}
          </button>)}
        </div>}
        <div className="shuffle-actions">
          <button className="primary" disabled={busy || dirty} onClick={() => past ? jump(game!.moves.length) : setSheet('setup')}>
            {past ? tr('Back to game','Volver', 'Voltar à partida', 'Zurück zur Partie') : tr('New game','Nueva partida', 'Nova partida', 'Neue Partie')}
          </button>
          {past ? <button disabled={busy} onClick={() => jump(0)}>{tr('Start','Inicio', 'Início', 'Anfang')}</button> :
            <button disabled={busy || dirty || !game || ply < undoCount} onClick={undo}>{tr('Undo','Deshacer', 'Desfazer', 'Zurücknehmen')}</button>}
          <button disabled={busy || !board || !!board.result} onClick={() => board && run('analysis', async signal => {
            setAnalysis(await analyze(board, signal));
          })}>{status === 'analysis' ? '…' : tr('Analyze','Analizar', 'Analisar', 'Analysieren')}</button>
          <button onClick={() => setFlipped(!flipped)}>{tr('Flip','Girar', 'Girar', 'Brett drehen')}</button>
        </div>
        {first && <div className="shuffle-line"><strong>Stockfish · {first.mate != null ? '#' + first.mate : (first.cp/100).toFixed(2)}</strong>
          <p>{first.moves.slice(0,8).join('  ')}</p></div>}
        <div className="shuffle-actions secondary">
          <button disabled={busy || dirty} onClick={() => newGame(seed, {...options, color:options.color==='white'?'black':'white'})}>{tr('Swap & rematch','Cambiar color', 'Trocar de cor', 'Farbe wechseln und erneut spielen')}</button>
          <button disabled={busy || dirty} onClick={exportPGN}>PGN</button>
          {sharer.hosted && saved && <button disabled={busy || dirty || sharer.busy} onClick={() => {
            if (confirm(tr('Anyone with the link can see your first name and this game, including later moves. Share?', 'Quien tenga el enlace verá tu nombre y la partida, incluidas las jugadas futuras. ¿Compartir?', 'Quem tiver o link verá seu primeiro nome e esta partida, incluindo os próximos lances. Compartilhar?', 'Alle mit dem Link sehen deinen Vornamen und diese Partie, auch spätere Züge. Teilen?')))
              void sharer.share({game:saved.id, ply, title, text:title});
          }}>{tr('Share','Compartir', 'Compartilhar', 'Teilen')}</button>}
        </div>
        {toast && <p role="status">{toast}</p>}
      </section>
    </div>

    {sheet === 'setup' && <Sheet title={tr('New game','Nueva partida', 'Nova partida', 'Neue Partie')} close={close}>
      <form onSubmit={e => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        newGame(Number(form.get('seed')), { color:form.get('color') as Color, level:Number(form.get('level')), local:form.get('mode') === 'local' });
      }}>
        <label>{tr('Starting position','Posición inicial', 'Posição inicial', 'Startstellung')}
          <input name="seed" type="number" inputMode="numeric" required min="0" max="959" defaultValue={seed}/>
        </label>
        <div className="shuffle-actions">
          {([3, 518, null] as const).map(start => (
            <button key={start ?? 'random'} type="button" onClick={e => {
              const field = e.currentTarget.form!.elements.namedItem('seed') as HTMLInputElement;
              field.value = String(start ?? randomSeed());
              field.focus();
            }}>{start === 3 ? tr('Castle · #3','Enroque · #3', 'Roque · nº 3', 'Rochade · Nr. 3') : start === 518 ? tr('Classic · #518','Clásica · #518', 'Clássica · nº 518', 'Klassisch · Nr. 518') : tr('Shuffle','Mezclar', 'Embaralhar', 'Zufällig')}</button>
          ))}
        </div>
        <label>{tr('Opponent','Rival', 'Adversário', 'Gegner')}<select name="mode" defaultValue={options.local ? 'local':'bot'}>
          <option value="bot">Stockfish</option><option value="local">{tr('Two players','Dos jugadores', 'Dois jogadores', 'Zwei Spieler')}</option></select></label>
        <label>{tr('Your color','Tu color', 'Sua cor', 'Deine Farbe')}<select name="color" defaultValue={options.color}>
          <option value="white">{color('white')}</option><option value="black">{color('black')}</option></select></label>
        <label>{tr('Stockfish level','Nivel de Stockfish', 'Nível do Stockfish', 'Stockfish-Spielstärke')}<select name="level" defaultValue={options.level}>
          {Array.from({length:21}, (_,i) => <option key={i} value={i}>{i}</option>)}</select></label>
        <p>{tr('Each number from 0 to 959 fixes the starting layout. In #3, move the king from f1 onto the rook on g1 to castle immediately.',
               'Cada número del 0 al 959 fija la posición inicial. En la 3, mueve el rey de f1 sobre la torre de g1 para enrocar de inmediato.', 'Cada número de 0 a 959 define uma posição inicial. Na nº 3, leve o rei de f1 até a torre em g1 para rocar logo no primeiro lance.', 'Jede Zahl von 0 bis 959 steht für eine Startstellung. Bei Nr. 3 kannst du sofort rochieren. Zieh dazu den König von f1 auf den Turm auf g1.')}</p>
        {alert}
        <ClockButton type="submit" disabled={busy}>{tr('Play','Jugar', 'Jogar', 'Spielen')}</ClockButton>
      </form>
    </Sheet>}
    {sheet === 'library' && <Sheet title={tr('Saved games','Partidas guardadas', 'Partidas salvas', 'Gespeicherte Partien')} close={close}>
      {!library.length && <p>{tr('Make a move to save your first game.', 'Haz una jugada para guardar tu primera partida.', 'Faça um lance para salvar sua primeira partida.', 'Mach einen Zug, um deine erste Partie zu speichern.')}</p>}
      {alert}
      {library.map(row => <div className="shuffle-row" key={row.id}>
        <button disabled={busy} onClick={() => load(row.id)}>#{row.seed} · {row.local ? color(row.color) : 'Stockfish '+row.level}
          <small>{row.date} · {row.moves.length} {tr('plies','medias jugadas', 'meios-lances', 'Halbzüge')} · {row.result === '*' ? tr('Resume','Continuar', 'Continuar', 'Fortsetzen') : row.result}</small>
        </button>
        <button disabled={busy} onClick={() => remove(row.id)}>{tr('Delete','Borrar', 'Apagar', 'Löschen')}</button>
      </div>)}
    </Sheet>}
    {sheet === 'pgn' && <Sheet title={'PGN · ' + variant} close={close}>
      <label>{tr('Export this game or paste a Chess960 PGN to open a copy.', 'Exporta la partida o pega un PGN de Ajedrez960 para abrir una copia.', 'Exporte esta partida ou cole um PGN de Xadrez960 para abrir uma cópia.', 'Exportiere diese Partie oder füge eine Schach960-PGN ein, um eine Kopie zu öffnen.')}
        <textarea rows={9} value={text} onChange={e => setText(e.target.value)} onFocus={e => e.target.select()} />
      </label>
      {alert}
      <div className="shuffle-actions">
        <button onClick={() => {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([text], {type:'application/x-chess-pgn'}));
          a.download = 'chess960-'+seed+'.pgn';
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        }}>{tr('Download','Descargar', 'Baixar', 'Herunterladen')}</button>
        <button className="primary" disabled={busy || !text.trim()} onClick={importPGN}>{tr('Import','Importar', 'Importar', 'Importieren')}</button>
      </div>
    </Sheet>}
  </div>;
}
