"""Chess960 play, review and a private game archive, separate from standard games."""
import contextlib
import json
import re
import threading
import time
import uuid
from datetime import datetime, timezone

import chess.engine

from torre import jsonio
from torre.analysis import board_view, engine_service, engines
from torre.games import chess960
from torre.server import appdata
from torre.server.routes import BadRequest, Conflict, NotFound, Routes, Unavailable, need

ROUTES = Routes()
ARCHIVE_LOCK = threading.Lock()
GAME_ID = re.compile(r'960-[a-f0-9]{32}')
MISSING = 'Chess960 game not found.'
STORAGE_ERROR = 'The Chess960 library is unavailable. Your saved games have not been changed.'


def _line(payload):
    return chess960.Line(need(payload, 'seed', int), board_view.moves_of(payload))


def _level(payload):
    level = payload.get('level', 4)
    if type(level) is not int or not 0 <= level <= 20:
        raise BadRequest('Choose a Stockfish level from 0 to 20.')
    return level


def _color(payload):
    color = payload.get('color', 'white')
    if color not in ('white', 'black'):
        raise BadRequest('Choose White or Black.')
    return color


def _local(payload):
    local = payload.get('local', False)
    if type(local) is not bool:
        raise BadRequest('Choose whether to play locally.')
    return local


def _state(line, local=False, result=None):
    state = board_view.state(line.board)
    state.update(variant='chess960', seed=line.seed, initialFen=line.initial_fen, fen=line.board.shredder_fen(),
                 moves=line.moves, castles=list(line.castles()), local=local)
    if line.moves:
        state.update(line.moves[-1])
    if result and result != '*' and result != state['result']:
        state.update(result=result, termination='recorded result')
    return state


def _active(payload):
    line = _line(payload)
    if line.board.is_game_over(claim_draw=True):
        raise BadRequest('This game has ended.')
    return line


@ROUTES.post('/api/chess960/position')
def position(req):
    """New game, replay or takeback. Only the seed and retained moves determine the board."""
    return _state(_line(req.payload), _local(req.payload))


@ROUTES.post('/api/chess960/move')
def move(req):
    line = _active(req.payload)
    line.push(need(req.payload, 'move'))
    return _state(line, _local(req.payload))


@contextlib.contextmanager
def _stockfish():
    try:
        yield
    except engines.EngineNotInstalled:
        raise Unavailable('Stockfish is not installed.') from None
    except (chess.engine.EngineError, OSError, TimeoutError):
        raise Unavailable('Stockfish could not complete this request.') from None


@ROUTES.post('/api/chess960/bot')
def bot(req):
    line = _active(req.payload)
    strength = {'Skill Level': _level(req.payload), 'UCI_LimitStrength': False}
    # python-chess negotiates UCI_Chess960 for each search from board.chess960.
    with _stockfish(), engine_service.player(strength=strength) as engine:
        best = engine_service.bot_move(engine, line.board)
    if not best or best not in line.board.legal_moves:
        raise Unavailable('Stockfish did not return a legal move.')
    line.push(best.uci())
    return _state(line)


@ROUTES.post('/api/chess960/review')
def review(req):
    line = _line(req.payload)
    if line.board.is_game_over(claim_draw=True):
        return {'lines': [], 'best': None}
    with _stockfish(), engine_service.analysis() as engine:
        return engine_service.engine_lines(engine, line.board, seconds=.55)


@ROUTES.post('/api/chess960/import')
def import_pgn(req):
    line, result = chess960.read_pgn(need(req.payload, 'pgn'))
    return _state(line, local=True, result=result)


@ROUTES.post('/api/chess960/export')
def export_pgn(req):
    data = req.payload
    return {'pgn': _line(data).pgn(_color(data), _level(data), data.get('result'), _local(data))}


def _id(data):
    game_id = need(data, 'id')
    if not GAME_ID.fullmatch(game_id):
        raise BadRequest('Invalid Chess960 game id.')
    return game_id


def _library():
    """Read complete rows only. A damaged file must never be replaced by a partial library."""
    rows = {}
    try:
        with (appdata.DATA_DIR / 'chess960.jsonl').open(encoding='utf-8') as handle:
            for raw in handle:
                if not raw.strip():
                    continue
                row = json.loads(raw)
                if (not isinstance(row, dict) or not GAME_ID.fullmatch(row['id']) or row['id'] in rows
                        or row['variant'] != 'chess960' or type(row['seed']) is not int or not 0 <= row['seed'] < 960
                        or row['result'] not in chess960.RESULTS or not isinstance(row['moves'], list)
                        or not all(isinstance(m, str) for m in row['moves'])
                        or type(row['updated']) is not int or not isinstance(row['date'], str)
                        or not isinstance(row['initialFen'], str)):
                    raise ValueError
                _color(row)
                _level(row)
                _local(row)
                rows[row['id']] = row
    except FileNotFoundError:
        return {}
    except (OSError, ValueError, KeyError, TypeError, RecursionError, BadRequest):
        raise Unavailable(STORAGE_ERROR) from None
    return rows


def _write(rows):
    try:
        jsonio.write_atomic(appdata.DATA_DIR / 'chess960.jsonl', ''.join(json.dumps(row) + '\n' for row in rows))
    except OSError:
        raise Unavailable(STORAGE_ERROR) from None


@ROUTES.get('/api/chess960/games')
def games(req):
    with ARCHIVE_LOCK:
        return {'games': list(_library().values())}


@ROUTES.post('/api/chess960/save')
def save(req):
    data = req.payload
    need(data, 'moves', list)
    line = _line(data)
    game_id = _id(data) if data.get('id') is not None else None
    result = line.result(data.get('result'))
    color, level, local = _color(data), _level(data), _local(data)
    with ARCHIVE_LOCK:
        rows = _library()
        now = int(time.time())
        if game_id is None:
            game_id = '960-' + uuid.uuid4().hex
            if game_id in rows:
                raise Conflict('Could not create a new Chess960 game. Try again.')
            date = datetime.fromtimestamp(now, timezone.utc).date().isoformat()
        else:
            previous = rows.pop(game_id, None)
            if previous is None:
                raise NotFound(MISSING)
            if previous['seed'] != line.seed:
                raise Conflict('Save this starting position as a new game.')
            date = previous['date']
        row = {'id': game_id, 'variant': 'chess960', 'seed': line.seed, 'initialFen': line.initial_fen,
               'moves': [m['uci'] for m in line.moves], 'color': color, 'level': level, 'local': local,
               'result': result, 'date': date, 'updated': now}
        # Most recent first, even for saves in the same second.
        _write([row, *rows.values()])
        return row


@ROUTES.post('/api/chess960/load')
def load(req):
    game_id = _id(req.payload)
    with ARCHIVE_LOCK:
        row = _library().get(game_id)
    if row is None:
        raise NotFound(MISSING)
    line = _line(row)
    state = _state(line, _local(row), line.result(row['result']))
    return {**state, 'game': row}


@ROUTES.post('/api/chess960/delete')
def delete(req):
    game_id = _id(req.payload)
    with ARCHIVE_LOCK:
        rows = _library()
        if rows.pop(game_id, None) is None:
            raise NotFound(MISSING)
        _write(rows.values())
        return {'ok': True}
