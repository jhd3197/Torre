"""Standard chess scoresheets shared by the CLI and the studio's PGN and JDM downloads."""
import hashlib
import io
from pathlib import Path
import re

import chess
import chess.pgn

from torre import jsonio


def bot_key(game_id):
    """A stable PGN identifier without exporting a browser session's original id."""
    return hashlib.sha256(str(game_id).encode()).hexdigest()[:24]


def _bot_pgn(row):
    """Rebuild a saved bot game's scoresheet, including a nonstandard starting board."""
    board = chess.Board(row.get('initialFen') or chess.STARTING_FEN)
    moves = row.get('moves')
    result = row.get('result')
    color = row.get('user_color')
    if (not board.is_valid() or not row.get('id') or not isinstance(moves, list)
            or color not in ('white', 'black') or result not in ('1-0', '0-1', '1/2-1/2')):
        raise ValueError('Invalid bot game.')
    for uci in moves:
        if not isinstance(uci, str) or not board.push_uci(uci):
            raise ValueError('Invalid bot game move.')
    game = chess.pgn.Game.from_board(board)
    player, opponent = ('White', 'Black') if color == 'white' else ('Black', 'White')
    name = re.sub(r'["\\\x00-\x1f\x7f]', '', str(row.get('bot_id') or '')).strip()
    if not name or name.lower() == 'you':
        name = 'Torre bot'
    game.headers.update({'Event': 'Torre bot game', 'Site': 'Torre', 'Result': result,
                         player: 'You', opponent: name, 'TorrePlayer': player, 'TorreGame': bot_key(row['id'])})
    if re.fullmatch(r'\d{4}\.\d{2}\.\d{2}', str(row.get('date'))):
        game.headers['Date'] = row['date']
    if type(row.get('elo')) is int and row['elo'] > 0:
        game.headers[opponent + 'Elo'] = str(row['elo'])
    if row.get('resigned'):
        game.headers['Termination'] = 'Resignation'
    return str(game)


def library_pgn(data_dir):
    """Return the complete standard library as (UTF-8 PGN bytes, game count).

    Keep the imported scoresheets as stored. Loading engine reports is unnecessary for
    a library export. A broken row must fail the download instead of silently losing a game.
    """
    output = io.BytesIO()
    count = 0
    for name in ('games.jsonl', 'played.jsonl'):
        try:
            rows = jsonio.read_jsonl(Path(data_dir) / name, strict=True)
            for row in rows:
                if not isinstance(row, dict):
                    raise ValueError('Invalid game record.')
                text = row.get('pgn') if name == 'games.jsonl' else _bot_pgn(row)
                if not isinstance(text, str) or not text.strip():
                    raise ValueError('Missing scoresheet.')
                output.write(text.rstrip('\r\n').encode('utf-8'))
                output.write(b'\n\n')
                count += 1
        except (ValueError, TypeError, AttributeError) as exc:
            raise ValueError('A saved game could not be read. Check your game files before exporting.') from exc
    if not count:
        raise ValueError('No saved games to export.')
    return output.getvalue(), count
