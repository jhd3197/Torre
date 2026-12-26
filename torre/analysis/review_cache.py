"""Per-player engine evidence. A grading change need not invalidate a search."""
import hashlib
import json
import logging
from pathlib import Path

from torre import jsonio

# Change when the search or line format changes, independently of the grading version.
VERSION = 1

# What a complete game's lines may be stored as, best first: the archive's analysis, then a review
# read on the board. The last two are from before searches were limited by nodes.
ARCHIVE, REVIEW = 'nodes-pv2', 'review-nodes'
PROFILES = (ARCHIVE, REVIEW, 'depth-12-pv2', 'review-150ms')


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(',', ':')).encode()).hexdigest()


def game_key(board, moves):
    return digest([board.chess960, board.fen(en_passant='fen'), [m.uci() for m in moves]])


def source_key(rec):
    """Cheap enough for the archive queue. Clock edits affect Hasty, not the engine."""
    return digest({key: rec.get(key) for key in ('pgn', 'initialFen', 'moves', 'user_color',
                                                'time_control', 'move_timestamps', 'timings', 'type')})


def search_key(game, profile):
    return digest([VERSION, 'stockfish', profile, game])


def load(folder, game, profile, count):
    key = search_key(game, profile)
    path = Path(folder) / 'review-lines' / (key + '.json')
    try:
        data = json.loads(path.read_text(encoding='utf8'))
        lines = data['positions']
        if len(lines) == count and data['checksum'] == digest([key, lines]):
            return lines
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return None


def stored(folder, game, count):
    """(positions, profile) of the best stored review of a game, or (None, None)."""
    for profile in PROFILES:
        positions = load(folder, game, profile, count)
        if positions is not None:
            return positions, profile
    return None, None


def save(folder, game, profile, positions):
    key = search_key(game, profile)
    path = Path(folder) / 'review-lines' / (key + '.json')
    try:
        path.parent.mkdir(exist_ok=True, parents=True)
        jsonio.write_atomic(path, json.dumps({'positions': positions, 'checksum': digest([key, positions])},
                                             separators=(',', ':')))
    except OSError:
        logging.getLogger(__name__).warning('Could not cache engine lines', exc_info=True)
