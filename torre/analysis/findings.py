"""What the saved games say, for the Insights page (GET /api/findings).

Imported games and games against bots count alike. Everything is read from the newest RECENT games, so it
describes how you play now and stays quick with a big archive:

    phases    your moves, big slips and lost winning chances in the opening, the middlegame and the endgame
    slips     every mistake and blunder: where in its phase it fell and what it cost
    accuracy  the newest analyzed games in order, each with its result and accuracy
    starts    results by colour and first move (yours with White, your opponent's with Black), and the
              openings inside them by their English name, the key the pages know them by
    kinds     the tactics behind the slips, as the skills the coach works on (coach_ledger.scan_games)

A share or a trend out of a few games means little: `enough` holds how many games each part needs.
"""
from collections import defaultdict
from pathlib import Path

import chess
import chess.pgn

from torre import jsonio
from torre.analysis import analyze, game_stats, insights, opening_book, scoring
from torre.analysis.game_moves import parse_game
from torre.analysis.phases import PHASES
from torre.coaching import coach_ledger, coach_lessons, skills

RECENT = 40
OPENINGS = 200  # results need more games than slips do, and cost less to read
BIG = (scoring.MISTAKE, scoring.BLUNDER)
ENOUGH = {'phases': 5, 'accuracy': 10, 'starts': 5, 'kinds': 5}


def _games(data_dir):
    """Every saved game, newest first."""
    found = [game_stats.normalize_game(game) for name in ('games.jsonl', 'played.jsonl')
             for game in jsonio.read_records(Path(data_dir) / name) if game.get('id')]
    found.reverse()  # games of one day: the one saved last is the newest
    return sorted(found, key=lambda game: str(game.get('date') or ''), reverse=True)


def _who(game):
    return {'game': game['id'], 'date': game.get('date'), 'opponent': game.get('opponent'), 'bot': game.get('bot_id'),
            'color': game.get('user_color'), 'result': game.get('user_result')}


def _slips(game, moves):
    """The mistakes and blunders of one game. `at` is how far into its phase each one fell, from 0 to 1."""
    places = defaultdict(list)
    for move in moves:
        places[move['phase']].append(move['ply'])
    return [{**_who(game), 'ply': move['ply'], 'number': move['move_number'], 'phase': move['phase'], 'class': move['class'],
             'lost': round(move['win_before'] - move['win_after']),
             'at': round((places[move['phase']].index(move['ply']) + .5) / len(places[move['phase']]), 3)}
            for move in moves if move['class'] in BIG]


def _opening(parsed):
    """(name, first move, the board after the opening's last known move) of a game from the usual start."""
    board = parsed['board'].copy()
    if board.fen() != chess.STARTING_FEN or not parsed['moves']:
        return None
    for move in parsed['moves'][:opening_book.MAX_PLIES]:
        board.push(move)
    found = opening_book.recognize(chess.pgn.Game.from_board(board))
    name = found['name'] if found else insights.eco_name(parsed['headers'].get('ECO') or 'A00')
    while len(board.move_stack) > (found['ply'] if found else 2):
        board.pop()
    return name.split(':', 1)[0].strip(), parsed['moves'][0], board.fen()


def _tally(results):
    return {'games': len(results), 'won': results.count(1), 'drawn': results.count(.5), 'lost': results.count(0)}


def _starts(games):
    groups = defaultdict(lambda: defaultdict(list))
    for game in games:
        parsed = parse_game(game)
        opening = parsed and game.get('user_color') in ('white', 'black') and _opening(parsed)
        if opening:
            groups[game['user_color'], opening[1].uci()][opening[0]].append((game, opening[2]))
    rows = []
    for (color, uci), openings in groups.items():
        board = chess.Board()
        san = board.san(chess.Move.from_uci(uci))
        board.push_uci(uci)
        played = [game for found in openings.values() for game, _ in found]
        rows.append({'color': color, 'move': san, 'uci': uci, 'fen': board.fen(), **_tally([g.get('user_result') for g in played]),
                     'openings': sorted(({'name': name, 'fen': found[0][1], **_tally([g.get('user_result') for g, _ in found]),
                                          'last': _who(found[0][0])} for name, found in openings.items()),
                                        key=lambda row: (-row['games'], row['name']))})
    return sorted(rows, key=lambda row: (row['color'] != 'white', -row['games'], row['move']))


def _kinds(data_dir, games, analyses, lang):
    """The skills behind the slips, the one that costs most games first."""
    lines, scan = coach_lessons.Lines(lang), coach_ledger.scan_games(data_dir)
    found = defaultdict(dict)
    for game in games:
        evals, white = analyses[game['id']].get('evals') or [], game.get('user_color') == 'white'
        for row in scan.get(game['id'], []):
            skill, ply = skills.skill_for_tag(row['tag']), row['ply']
            if skill and ply < len(evals):
                found[skill][game['id'], ply] = scoring.mover_win(evals[ply - 1], white) - scoring.mover_win(evals[ply], white)
    rows = [{'skill': skill, 'title': lines.skill(skill, 'title'), 'slips': len(slips), 'games': len({game for game, _ in slips}),
             'lost': round(sum(max(0, lost) for lost in slips.values()))} for skill, slips in found.items()]
    return sorted(rows, key=lambda row: (-row['games'], -row['lost'], row['skill']))


def build(data_dir, lang='en'):
    games = _games(data_dir)
    analyses = analyze.latest(Path(data_dir) / 'analysis.jsonl')
    analyzed = []
    for game in games:
        moves = game_stats.game_moves(game, analyses.get(game['id']))
        if moves:
            analyzed.append((game, moves))
        if len(analyzed) == RECENT:
            break
    slips = [slip for game, moves in analyzed for slip in _slips(game, moves)]
    total = sum(slip['lost'] for slip in slips)
    phases = {}
    for phase in PHASES:
        lost = sum(slip['lost'] for slip in slips if slip['phase'] == phase)
        phases[phase] = {'moves': sum(move['phase'] == phase for _, moves in analyzed for move in moves),
                         'slips': sum(slip['phase'] == phase for slip in slips), 'lost': lost,
                         'share': round(100 * lost / total) if total else 0}
    accuracy = [{**_who(game), 'accuracy': analyses[game['id']].get('accuracy')} for game, _ in reversed(analyzed)]
    return {'games': len(games), 'analyzed': len(analyzed), 'enough': ENOUGH, 'phases': phases, 'slips': slips,
            'accuracy': [row for row in accuracy if row['accuracy'] is not None],
            'starts': _starts(games[:OPENINGS]),
            'kinds': _kinds(data_dir, [game for game, _ in analyzed], analyses, lang)}
