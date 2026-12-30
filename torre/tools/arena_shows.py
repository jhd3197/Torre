"""The Arena's recorded matches: play one, pack it for the page, or price one first.

    python -m torre.tools.arena_shows record --data recordings --white ollama/deepseek-r1:8b --black stockfish:1500 --minutes 90
    python -m torre.tools.arena_shows record --data recordings --continue 1a2b3c4d5e6f --minutes 60
    python -m torre.tools.arena_shows pack --data recordings --slug deepseek-stockfish 1a2b3c4d5e6f
    python -m torre.tools.arena_shows price --white openai/gpt-6-astra --black stockfish --moves 45 --input 1600 --output 1500

`record` plays one game with ArenaJob, the code the Arena itself runs, so the rules of a turn are the
ones a player gets (arena.AI_TRIES, arena.AI_FALLBACK). The game is kept in <data>/arena.jsonl with
what every model said, what it tried and how long it took. --minutes stops the clock: the game so far
is kept, and --continue plays on from it. A model on this computer (ollama/, lmstudio/) costs
nothing. Any other model costs money, and is refused without --cap, the most the game may cost.

`pack` writes one saved game (or the parts of a continued one) to web/src/data/arena/<slug>.json:
the players, the date, the rules, the moves, Stockfish's view of every position and the moments that
matter. Nothing in it is written by hand and no move is left out. It also refreshes index.json there,
the short list the page reads first, which keeps the order it has: move a line to move a match.

`price` works out what a match would cost from Prompture's price list.
"""
import argparse
import datetime as dt
import json
import os
import sys
import time
import urllib.request
from pathlib import Path

import chess
import chess.engine
import chess.pgn

from torre import jsonio
from torre.analysis import engines, opening_book, scoring
from torre.games import arena

SHOWS = Path(__file__).resolve().parents[2] / 'web' / 'src' / 'data' / 'arena'
LOCAL = ('ollama/', 'lmstudio/')
CONTEXT = 4096      # tokens a local model holds at once: a turn needs about 700, and the graphics card is shared
JUDGE = chess.engine.Limit(nodes=1_500_000)  # the page shows these numbers, so they get a proper search
SAID = 170          # characters of a model's reason the page keeps
MOMENTS = 9         # marks on the bar at most
APART = 2           # plies between two marks
SHOWN = ('brilliant', 'great', 'inaccuracy', 'miss', 'mistake', 'blunder', 'forced', 'book')
SWING = 18          # points of winning chances a move loses to be a moment


# ---- playing one -------------------------------------------------------------------

def player(text, *, name=None, level=0, answers='free', effort=None, tokens=None):
    """The request's spec for "ollama/deepseek-r1:8b", "stockfish" or "stockfish:1500"."""
    if '/' in text:
        spec = {'model': text, 'level': level, 'answers': answers, 'effort': effort}
        if name:
            spec['name'] = name
        if tokens:
            spec['maxTokens'] = tokens
        return {'ai': spec}
    engine, _, elo = text.partition(':')
    return {'engineId': engine, **({'elo': int(elo)} if elo else {})}


def paid(specs):
    """The models among the players that cost money to ask."""
    return [spec['ai']['model'] for spec in specs if 'ai' in spec and not spec['ai']['model'].startswith(LOCAL)]


def ollama(path, body=None, timeout=30):
    """One call to this computer's own Ollama."""
    base = os.environ.get('OLLAMA_ENDPOINT', 'http://127.0.0.1:11434/api/generate').split('/api/')[0]
    data = None if body is None else json.dumps(body).encode()
    with urllib.request.urlopen(f'{base}/api/{path}', data, timeout=timeout) as reply:  # noqa: S310 (this computer's own server)
        return json.load(reply)


def unload(specs):
    """Take a match's local models off the graphics card."""
    for name in {spec['ai']['model'].split('/', 1)[1] for spec in specs if spec.get('ai', {}).get('model', '').startswith('ollama/')}:
        try:
            ollama('generate', {'model': name, 'keep_alive': 0})
        except OSError as error:
            print(f'{name} stays loaded: {error}', flush=True)


def hurried(model, thinking):
    """A driver for a reasoning model on this computer that may think for `thinking` tokens. When they are used
    up, its thinking is closed where it is and it answers from there: a small model can think forever."""
    from prompture.drivers.ollama_driver import OllamaDriver

    class Hurried(OllamaDriver):
        supports_streaming = False

        def generate_messages(self, messages, options):
            reply = super().generate_messages(messages, {**options, 'max_tokens': thinking})
            said = reply['meta']['raw_response'].get('message') or {}
            if said.get('content') or not said.get('thinking'):
                return reply
            answer = ollama('generate', {
                'model': self.model, 'raw': True, 'stream': False, 'format': options.get('json_schema') or 'json',
                'prompt': r1_prompt(messages) + said['thinking'].rstrip() + '\n</think>\n\n',
                'options': {'num_ctx': options.get('num_ctx', CONTEXT), 'num_predict': 300, 'temperature': 0.6},
            }, timeout=arena.AI_TIMEOUT_S)
            reply['text'] = answer['response']
            for key, more in (('completion_tokens', answer.get('eval_count', 0)), ('total_tokens', answer.get('eval_count', 0))):
                reply['meta'][key] += more
            return reply

    return Hurried(os.environ.get('OLLAMA_ENDPOINT'), model.split('/', 1)[1])


def r1_prompt(messages):
    """A chat as DeepSeek R1 reads it, up to the start of its thinking."""
    marks = {'system': '{}', 'user': '<｜User｜>{}', 'assistant': '<｜Assistant｜>{}<｜end▁of▁sentence｜>'}
    return ''.join(marks[m['role']].format(m['content']) for m in messages) + '<｜Assistant｜><think>\n'


def build(model):
    """What a model on this computer is exactly: "8.2B Q4_K_M 6995872bfe4c", or None."""
    if not model.startswith('ollama/'):
        return None
    served = ollama('tags')['models']
    name = model.split('/', 1)[1]
    found = next((m for m in served if m['name'] in (name, f'{name}:latest')), None)
    if found is None:
        raise SystemExit(f'{name} is not in Ollama on this computer.')
    details = found.get('details') or {}
    return ' '.join(filter(None, (details.get('parameter_size'), details.get('quantization_level'), found['digest'][:12])))


def saved(data, match_id):
    row = next((r for r in jsonio.read_jsonl(Path(data) / 'arena.jsonl') if r.get('id') == match_id), None)
    if row is None:
        raise SystemExit(f'No match {match_id} in {data}.')
    return row


def respec(described):
    """The request's spec for a player as a saved match describes it."""
    if described.get('ai'):
        kept = described['ai']
        return {'ai': {**{k: kept[k] for k in ('model', 'level', 'effort', 'answers') if k in kept}, 'name': described['name']}}
    return {k: described[k] for k in ('engineId', 'modelId', 'masterId', 'elo', 'nodes', 'depth') if described.get(k) is not None}


def record(args):
    start = []
    if args.go_on:
        before = saved(args.data, args.go_on)
        game = before['games'][-1]
        start = game['moves']
        order = [game['white'], 1 - game['white']]
        specs = [respec(before['players'][i]) for i in order]
        args.movetime = before['settings']['movetime']
    else:
        ask = {'level': args.level, 'answers': args.answers, 'effort': args.effort, 'tokens': args.tokens}
        specs = [player(args.white, name=args.white_name, **ask), player(args.black, name=args.black_name, **ask)]
    if args.tokens:
        for spec in specs:
            if 'ai' in spec:
                spec['ai']['maxTokens'] = args.tokens
    if paid(specs) and not args.cap:
        raise SystemExit(f'{" and ".join(paid(specs))} cost money. Say how much this game may cost with --cap <dollars>.')

    def tune(side):
        if not isinstance(side, arena.AiPlayer):
            return
        side.build = build(side.model)
        side.patient = side.model.startswith(LOCAL)
        if side.model.startswith('ollama/'):
            side.call_options['num_ctx'] = args.context
        if args.think is not None and side.model.startswith('ollama/'):
            side.call_options['think'] = {'on': True, 'off': False}.get(args.think, args.think)
        if args.thinking and 'deepseek-r1' in side.model:
            side.driver, side.thinking = hurried(side.model, args.thinking), args.thinking

    data = Path(args.data)
    data.mkdir(parents=True, exist_ok=True)
    job = arena.ArenaJob()
    state = job.start({'players': specs, 'games': 1, 'movetime': args.movetime, 'openings': 'start', 'pace': 'fast', 'seed': args.seed,
                       **({'startMoves': start} if start else {}), **({'costCap': args.cap} if args.cap else {})}, data, tune)
    match_id, shown, ends = state['match']['id'], len(start), time.monotonic() + args.minutes * 60
    names = [p['name'] for p in state['match']['players']]
    print(f'{match_id}: {names[0]} (White) against {names[1]}', flush=True)
    while True:
        state = job.status()
        current = state['match'].get('current')
        moves, notes = (current['moves'], current['notes']) if current else ([], [])
        for ply in range(shown, len(moves)):
            print(line(ply, moves[ply], notes[ply]), flush=True)
        shown = max(shown, len(moves))
        if not state['running']:
            break
        if time.monotonic() > ends and not job.stopping:
            print('Out of time: this move is finished, then the game is kept.', flush=True)
            job.stop()
        time.sleep(0.5)
    unload(specs)
    match = state['match']
    game = match['games'][-1] if match['games'] else None
    print(f"{match_id}: {game['result']} {game['termination']}, {game['plies']} plies" if game else f'{match_id}: nothing played', flush=True)
    print(f"impossible {match['impossible']}, random {match['rescued']}, cost {match['cost']}", match['error'] or '', flush=True)
    return 0 if game else 1


def line(ply, move, note):
    """One move for the terminal, with what the model tried first."""
    ai = note.get('ai') or {}
    number = f'{ply // 2 + 1}.' if ply % 2 == 0 else f'{ply // 2 + 1}...'
    tried = ', '.join(f"{t['move']} ({t['why']})" for t in ai.get('impossible') or [])
    return ' '.join(filter(None, (number, move['san'], 'at random' if ai.get('rescued') else '', f"{ai['seconds']} s" if ai else '',
                                  f'after {tried}' if tried else '', f"| {ai.get('reason', '')[:90]}" if ai else '')))


# ---- packing one -------------------------------------------------------------------

def score(verdict):
    """A judged position as one small value from White's side: centipawns, or "m3" and "m-2" for a mate."""
    if verdict is None:
        return None
    if verdict.get('mate') is not None:
        return f"m{verdict['mate']}"
    return max(-3000, min(3000, verdict['cp']))


def short(reason, limit=SAID):
    """A model's reason in its own words, cut at the end of a sentence or a word, with "…" where it was cut."""
    text = ' '.join(str(reason or '').split())
    if len(text) <= limit:
        return text
    head = text[:limit]
    stop = max(head.rfind(mark) for mark in ('. ', '; ', '! ', '? '))
    if stop >= limit // 2:
        return head[:stop].rstrip('.;') + '…'
    return head[:head.rfind(' ')].rstrip(',.;:') + '…'


def described(entry, settings):
    """A player for the page: who it is, and how it was asked or how long it could search."""
    ai = entry.get('ai')
    if ai:
        return {'name': entry['name'], 'model': ai['model'], 'help': ai.get('level') or 0, 'effort': ai.get('effort'),
                'answers': ai.get('answers', 'listed'), **({'build': entry['version']} if entry.get('version') else {}),
                **({'thinking': ai['thinking']} if ai.get('thinking') else {})}
    return {'name': entry['name'], 'engine': entry.get('engineId') or 'stockfish', 'version': entry.get('version') or entry['engine'],
            'elo': entry.get('elo'), 'movetime': settings['movetime']}


def merged_notes(rows):
    """What the models said on each ply, over the parts of a game that was continued."""
    last = rows[-1]['games'][-1]
    notes = [None] * len(last['moves'])
    for row in rows:
        game = row['games'][-1]
        if last['moves'][:len(game['moves'])] != game['moves']:
            raise SystemExit(f"{row['id']} is not a part of {rows[-1]['id']}: the moves differ.")
        for ply, note in enumerate(game.get('ai') or []):
            notes[ply] = notes[ply] or note
    return notes


def judged(engine, moves):
    """(verdicts, flags): Stockfish on every position of the game, and each move's grade from it."""
    board, verdicts, flags = chess.Board(), [], []
    for ply in range(len(moves) + 1):
        verdicts.append(scoring.verdict(board, None) if board.is_game_over(claim_draw=False) else
                        scoring.engine_verdict(engine.analyse(board, JUDGE, multipv=2)))
        if ply < len(moves):
            board.push_uci(moves[ply])
    board = chess.Board()
    for ply, uci in enumerate(moves):
        move = chess.Move.from_uci(uci)
        flags.append(scoring.classify(board, move, verdicts[ply], verdicts[ply + 1], verdicts[ply - 1] if ply else None))
        board.push(move)
    return verdicts, flags


def moments(moves, verdicts, flags, notes, result):
    """The moments worth jumping to: [[ply, kind]], in game order and never two side by side. Kinds:
    random, promotion, impossible, blunder, brilliant, great, mate and draw. What only happens in a match
    like this comes first: a move by the dice, and a pawn that becomes anything but a queen."""
    found = []
    for ply in range(1, len(moves) + 1):
        note, flag = notes[ply - 1] or {}, flags[ply - 1] or {}
        white = ply % 2 == 1
        before, after = (scoring.win_pct(v['cp'], v.get('mate')) for v in (verdicts[ply - 1], verdicts[ply]))
        lost = (before - after) if white else (after - before)
        if note.get('rescued'):
            found.append((150 + lost / 10, ply, 'random'))
        if len(moves[ply - 1]) == 5:
            found.append((45 if moves[ply - 1].endswith('q') else 145, ply, 'promotion'))
        if note.get('impossible'):
            found.append((50 + 10 * len(note['impossible']), ply, 'impossible'))
        if lost >= SWING and not note.get('rescued'):
            found.append((40 + lost, ply, 'blunder'))
        if flag.get('brilliant'):
            found.append((85, ply, 'brilliant'))
        elif flag.get('great'):
            found.append((35, ply, 'great'))
    end = 'mate' if result != '1/2-1/2' else 'draw'
    picked = [(len(moves), end)]
    for _, ply, kind in sorted(found, key=lambda item: (-item[0], item[1])):
        if len(picked) >= MOMENTS:
            break
        if all(abs(ply - taken) >= APART for taken, _ in picked):
            picked.append((ply, kind))
    return [list(item) for item in sorted(picked)]


def opening(moves):
    """{'ply', 'name'}: the last named opening the game passed through, or None."""
    game = chess.pgn.Game()
    game.add_line([chess.Move.from_uci(uci) for uci in moves])
    found = opening_book.recognize(game)
    return {'ply': found['ply'], 'name': found['name']} if found else None


def by_side(show, count):
    """(White's, Black's): `count(ply)` added up over each side's moves."""
    return [sum(count(ply) for ply in range(side, len(show['seconds']) + 1, 2)) for side in (1, 2)]


def card(show):
    """What the page needs of a match before it is opened."""
    return {
        **{key: show[key] for key in ('slug', 'date', 'players', 'result', 'end')}, 'plies': len(show['seconds']),
        'impossible': by_side(show, lambda ply: len(show['impossible'].get(str(ply), []))),
        'random': by_side(show, lambda ply: ply in show['random']),
    }


def write_index(folder):
    """index.json from the matches in the folder, in the order it had; a new match goes last."""
    path = Path(folder) / 'index.json'
    known = [entry['slug'] for entry in json.loads(path.read_text(encoding='utf-8'))] if path.exists() else []
    found = {file.stem: card(json.loads(file.read_text(encoding='utf-8'))) for file in sorted(Path(folder).glob('*.json')) if file != path}
    order = [slug for slug in known if slug in found] + [slug for slug in found if slug not in known]
    lines = ',\n'.join(json.dumps(found[slug], ensure_ascii=False, separators=(',', ':')) for slug in order)
    path.write_text(f'[\n{lines}\n]\n', encoding='utf-8', newline='\n')


def day(stamp):
    """The date a match was played where this computer is; the Arena writes its times in UTC."""
    played = dt.datetime.strptime(stamp, '%Y-%m-%d %H:%M').replace(tzinfo=dt.timezone.utc)
    return played.astimezone().strftime('%Y-%m-%d')


def packed(rows, slug, engine):
    """The show for the page (see web/src/lib/arenaShows.ts for what each field is)."""
    row, game = rows[-1], rows[-1]['games'][-1]
    if game['result'] == '*':
        raise SystemExit(f"{row['id']} was never finished ({game['termination']}): continue it first.")
    moves, notes = game['moves'], merged_notes(rows)
    order = [game['white'], 1 - game['white']]
    verdicts, flags = judged(engine, moves)
    board, sans, best = chess.Board(), [], {}
    for ply, uci in enumerate(moves, 1):
        move, flag = chess.Move.from_uci(uci), flags[ply - 1]
        top = verdicts[ply - 1].get('best')
        if flag and flag.get('class') and top and top != uci:
            best[str(ply)] = board.san(chess.Move.from_uci(top))
        sans.append(board.san(move))
        board.push(move)
    named = {str(ply): scoring.grade(flag) for ply, flag in enumerate(flags, 1) if flag and scoring.grade(flag) in SHOWN}
    asked = [note or {} for note in notes]
    return {
        'slug': slug, 'date': day(rows[0]['date']), 'ids': [r['id'] for r in rows],
        'players': [described({**row['players'][i], 'version': row['players'][i].get('version') or rows[0]['players'][i].get('version')}, row['settings']) for i in order],
        'result': game['result'], 'end': game['termination'], 'tries': arena.AI_TRIES, 'fallback': arena.AI_FALLBACK,
        'judge': (engine.id or {}).get('name') or 'Stockfish', 'opening': opening(moves),
        'uci': ' '.join(moves), 'san': ' '.join(sans),
        'evals': [score(v) for v in verdicts],
        'seconds': [round(note['seconds'], 1) if note.get('seconds') is not None else None for note in asked],
        'grades': named, 'best': best,
        'says': {str(ply): short(note['reason']) for ply, note in enumerate(asked, 1) if note.get('reason')},
        'impossible': {str(ply): note['impossible'] for ply, note in enumerate(asked, 1) if note.get('impossible')},
        'random': [ply for ply, note in enumerate(asked, 1) if note.get('rescued')],
        'moments': moments(moves, verdicts, flags, notes, game['result']),
    }


def pack(args):
    rows = [saved(args.data, match_id) for match_id in args.ids]
    with engines.POOL.session('stockfish', options={'Threads': args.threads, 'Hash': 256}, profile=False) as engine:
        show = packed(rows, args.slug, engine)
    out = Path(args.out or SHOWS)
    out.mkdir(parents=True, exist_ok=True)
    path = out / f'{args.slug}.json'
    path.write_text(json.dumps(show, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')
    write_index(out)
    short_view = card(show)
    print(f"{path.name}: {path.stat().st_size / 1024:.1f} KB, {show['players'][0]['name']} against {show['players'][1]['name']}, "
          f"{show['result']} {show['end']}, impossible {short_view['impossible']}, random {short_view['random']}, moments {show['moments']}")
    return 0


# ---- the price of one ----------------------------------------------------------------

def rate(model):
    """(dollars per million tokens in, out) from Prompture's price list, or None when it has none."""
    from prompture.infra.model_rates import get_model_rates
    provider, _, name = model.partition('/')
    found = get_model_rates(provider, name)
    return (found['input'], found['output']) if found else None


def estimate(model, moves, tokens_in, tokens_out):
    """What `model` costs for its side of a game of `moves` moves, or None without a price."""
    prices = rate(model)
    return None if prices is None else moves * (tokens_in * prices[0] + tokens_out * prices[1]) / 1_000_000


def price(args):
    total = 0.0
    for side, text in (('White', args.white), ('Black', args.black)):
        if '/' not in text or text.startswith(LOCAL):
            print(f'{side}: {text} costs nothing')
            continue
        cost = estimate(text, args.moves, args.input, args.output)
        if cost is None:
            print(f'{side}: {text} has no price in the list')
            return 1
        total += cost
        dollars = rate(text)
        print(f'{side}: {text}, ${dollars[0]} in and ${dollars[1]} out per million tokens: ${cost:.2f} for {args.moves} moves')
    print(f'One match: about ${total:.2f}')
    return 0


def parser():
    out = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = out.add_subparsers(dest='command', required=True)
    play = commands.add_parser('record', help='play one game and keep it')
    play.add_argument('--data', required=True)
    play.add_argument('--white')
    play.add_argument('--black')
    play.add_argument('--white-name')
    play.add_argument('--black-name')
    play.add_argument('--continue', dest='go_on', metavar='ID')
    play.add_argument('--minutes', type=float, default=60)
    play.add_argument('--movetime', type=float, default=0.1, choices=arena.MOVETIMES)
    play.add_argument('--level', type=int, default=0, choices=list(arena.AI_LEVELS))
    play.add_argument('--answers', default='free', choices=arena.AI_ANSWERS)
    play.add_argument('--effort', choices=arena.AI_EFFORTS)
    play.add_argument('--think', help='for Ollama: on, off or a level the model knows')
    play.add_argument('--tokens', type=int, help="the most tokens one answer may take, the model's thinking included")
    play.add_argument('--thinking', type=int, help='for DeepSeek R1 in Ollama: tokens it may think before it has to answer')
    play.add_argument('--context', type=int, default=CONTEXT, help='for Ollama: the tokens it holds at once, the answer included')
    play.add_argument('--cap', type=float, help='dollars: the most this game may cost')
    play.add_argument('--seed', type=int)
    show = commands.add_parser('pack', help='write a saved game for the page')
    show.add_argument('ids', nargs='+')
    show.add_argument('--data', required=True)
    show.add_argument('--slug', required=True)
    show.add_argument('--out')
    show.add_argument('--threads', type=int, default=4)
    cost = commands.add_parser('price', help='what a match would cost')
    cost.add_argument('--white', required=True)
    cost.add_argument('--black', required=True)
    cost.add_argument('--moves', type=int, default=45)
    cost.add_argument('--input', type=int, required=True, help='tokens in, per move')
    cost.add_argument('--output', type=int, required=True, help='tokens out, per move, thinking included')
    return out


def main(argv=None):
    args = parser().parse_args(argv)
    if args.command == 'record' and not args.go_on and not (args.white and args.black):
        raise SystemExit('Say who plays with --white and --black, or --continue a saved game.')
    return {'record': record, 'pack': pack, 'price': price}[args.command](args)


if __name__ == '__main__':
    sys.exit(main())
