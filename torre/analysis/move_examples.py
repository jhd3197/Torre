"""Browse a player's saved move grades without starting an engine."""
from collections import defaultdict
from datetime import date
from functools import lru_cache

import chess

from torre import jsonio
from torre.analysis import analyze, badges, scoring
from torre.analysis.game_moves import parse_game

PAGE_SIZE = 5


def _day(game):
    try:
        return date.fromisoformat(str(game.get('date')).replace('.', '-')).toordinal()
    except ValueError:
        return 0


@lru_cache(maxsize=2)
def _index(folder, days, contextual, games_stamp, analysis_stamp):
    """Same exclusive grade and player moves as insights, with the newest games first."""
    games = jsonio.read_jsonl(folder / 'games.jsonl')
    rows = analyze.latest(folder / 'analysis.jsonl')
    ordered = sorted((g for g in games if isinstance(g, dict) and g.get('id') in rows),
                     key=_day, reverse=True)
    newest = _day(ordered[0]) if ordered else 0
    matches = defaultdict(list)
    for game in ordered:
        if days and (not _day(game) or newest - _day(game) > days):
            continue
        record = rows[game['id']]
        for move in analyze.review_moves(record):
            grade = scoring.grade(move, badges=contextual)
            matches[grade].append((game, record, move['ply'], move.get('san')))
    return dict(matches)


def _position(board, move):
    if not move:
        return None
    after = board.copy(stack=False)
    after.push(move)
    return {'fen': after.board_fen(), 'san': board.san(move), 'uci': move.uci()}


def _best(record, index, board):
    moves = record.get('best_moves') or []
    if index < len(moves) and moves[index]:
        try:
            return board.parse_uci(moves[index])
        except ValueError:
            pass
    return None


def _reason(grade, board, played, after, reply):
    if grade == 'speculative':
        return 'offer'
    if grade == 'greedy':
        if reply and after.gives_check(reply):
            return 'check'
        if badges._danger(after, board.turn) >= 3:
            return 'exposed'
        if board.piece_type_at(played.to_square) == chess.PAWN and scoring.see(after, played.to_square) >= 2:
            return 'recapture'
        return 'development'
    return None


def _example(game, record, ply, san, grade):
    item = {'id': game['id'], 'date': game.get('date'), 'opponent': game.get('opponent'),
            'color': game.get('user_color'), 'ply': ply, 'san': san}
    parsed = parse_game(game)
    if not parsed or not 0 < ply <= len(parsed['moves']):
        return item
    board, moves = parsed['board'], parsed['moves']
    for move in moves[:ply - 1]:
        board.push(move)
    played = moves[ply - 1]
    if san and board.san(played) != san:
        return item  # An edited game must never illustrate an old grade with a different move.
    after = board.copy(stack=False)
    after.push(played)
    actual = moves[ply] if ply < len(moves) else None
    best = _best(record, ply - 1, board)
    reply = _best(record, ply, after)
    piece = (after.piece_type_at(played.to_square) if grade == 'speculative' else
             chess.PAWN if board.is_en_passant(played) else board.piece_type_at(played.to_square))
    return {**item, 'number': board.fullmove_number, 'before': {'fen': board.board_fen()},
            'piece': chess.piece_name(piece) if piece else None,
            'taken': bool(actual and actual.to_square == played.to_square and after.is_capture(actual)),
            'played': _position(board, played), 'actual': _position(after, actual),
            'best': _position(board, best) if best != played else None, 'reply': _position(after, reply),
            'reason': _reason(grade, board, played, after, reply)}


def page(folder, grade, days, contextual, offset):
    index = _index(folder, days, contextual, jsonio.stamp(folder / 'games.jsonl'),
                   jsonio.stamp(folder / 'analysis.jsonl'))
    matches = index.get(grade, [])
    return {'counts': {key: len(rows) for key, rows in index.items()}, 'total': len(matches),
            'offset': offset, 'limit': PAGE_SIZE,
            'examples': [_example(*row, grade) for row in matches[offset:offset + PAGE_SIZE]]}
