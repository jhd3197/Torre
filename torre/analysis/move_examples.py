"""Browse a player's saved move grades without starting an engine."""
from collections import defaultdict
from datetime import date
from functools import lru_cache

import chess

from torre import jsonio
from torre.analysis import analyze, badges, game_stats, review_cache, scoring
from torre.analysis.game_moves import parse_game

PAGE_SIZE = 5


def _day(game):
    try:
        return date.fromisoformat(str(game.get('date')).replace('.', '-')).toordinal()
    except ValueError:
        return 0


@lru_cache(maxsize=2)
def _index(folder, days, contextual, *stamps):
    """Same exclusive grade and player moves as insights, with the newest games first. Games against bots count too."""
    games = [*jsonio.read_jsonl(folder / 'games.jsonl'),
             *map(game_stats.normalize_game, reversed(jsonio.read_records(folder / 'played.jsonl')))]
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


def _score(evals, index):
    pair = evals[index] if 0 <= index < len(evals) else None
    if not isinstance(pair, (tuple, list)) or len(pair) != 2:
        return {}
    cp, mate = pair
    if isinstance(mate, int) and mate:
        return {'mate': mate}
    if not isinstance(cp, int):
        return {}
    if abs(cp) >= analyze.MATED_CP:
        return {'result': '1-0' if cp > 0 else '0-1'}
    return {'cp': cp}


def _projection(board, move, score):
    """A PV head carries the root score, not an independent search of its child."""
    if not move:
        return None
    after = board.copy(stack=False)
    after.push(move)
    position = {'fen': after.board_fen(), 'san': board.san(move), 'uci': move.uci(), 'number': board.fullmove_number}
    outcome = after.outcome()
    if outcome:
        return {**position, 'result': outcome.result(), 'projected': True}
    if 'mate' in score:
        # Count moves left for the mating side after playing the PV head.
        mate = score['mate']
        if (mate > 0) == board.turn:
            mate += -1 if mate > 0 else 1
        score = {'mate': mate} if mate else {}
    return {**position, **score, 'projected': True}


def _timeline(board, moves, evals, record, contextual):
    """Replay saved positions once. Moving the cursor needs no engine or API calls."""
    cursor = board.copy(stack=False)
    grades = record.get('move_grades') or []
    # Older analyses may only have grades for the player's own moves.
    legacy = {m['ply']: m for m in analyze.review_moves(record)} if len(grades) != len(moves) else {}
    alternatives = record.get('alternatives') or []
    result = [{'fen': cursor.board_fen(), **_score(evals, 0)}]
    for ply, move in enumerate(moves, 1):
        number = cursor.fullmove_number
        best = _best(record, ply - 1, cursor)
        if best:
            result[-1]['best'] = {'uci': best.uci(), 'san': cursor.san(best)}
        san = cursor.san_and_push(move)
        position = {'fen': cursor.board_fen(), 'uci': move.uci(), 'san': san,
                    'number': number, **_score(evals, ply)}
        judged = grades[ply - 1] if len(grades) == len(moves) else legacy.get(ply)
        if judged and judged.get('san', san) == san:
            position['grade'] = scoring.grade(judged, badges=contextual)
            for key in ('class', 'trap', 'mobility', 'tactical_reply'):
                if judged.get(key):
                    position[key] = judged[key]
            if position['grade'] == 'brilliant':
                # The review checks whether a cheaper piece can take the sacrifice.
                position['control'] = {chess.square_name(move.to_square): {
                    chess.COLOR_NAMES[color]: [chess.square_name(s) for s in cursor.attackers(color, move.to_square)]
                    for color in chess.COLORS}}
            if position['grade'] == 'great' and len(alternatives) == len(moves):
                result[-1]['alternative'] = _score(alternatives, ply - 1)
        result.append(position)
    outcome = cursor.outcome()
    if outcome:
        result[-1]['result'] = outcome.result()
    return result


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


def _example(game, record, ply, san, grade, contextual=True):
    item = {'id': game['id'], 'date': game.get('date'), 'opponent': game.get('opponent'),
            'color': game.get('user_color'), 'ply': ply, 'san': san}
    parsed = parse_game(game)
    if not parsed or not 0 < ply <= len(parsed['moves']):
        return item
    board, moves = parsed['board'], parsed['moves']
    if record.get('game_sha256') and record['game_sha256'] != review_cache.game_key(board, moves):
        return item
    evals = record.get('evals') or []
    if len(evals) != len(moves) + 1:
        evals = []
    timeline = _timeline(board, moves, evals, record, contextual)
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
    return {**item, 'number': board.fullmove_number, 'before': timeline[ply - 1],
            'timeline': timeline,
            'piece': chess.piece_name(piece) if piece else None,
            'taken': bool(actual and actual.to_square == played.to_square and after.is_capture(actual)),
            'played': timeline[ply], 'actual': timeline[ply + 1] if actual else None,
            'best': _projection(board, best, _score(evals, ply - 1)) if best != played else None,
            'reply': (timeline[ply + 1] if actual and reply == actual else
                      _projection(after, reply, _score(evals, ply))),
            'reason': _reason(grade, board, played, after, reply)}


def page(folder, grade, days, contextual, offset):
    index = _index(folder, days, contextual,
                   *(jsonio.stamp(folder / name) for name in ('games.jsonl', 'played.jsonl', 'analysis.jsonl')))
    matches = index.get(grade, [])
    return {'counts': {key: len(rows) for key, rows in index.items()}, 'total': len(matches),
            'offset': offset, 'limit': PAGE_SIZE,
            'examples': [_example(*row, grade, contextual) for row in matches[offset:offset + PAGE_SIZE]]}
