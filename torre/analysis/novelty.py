"""The first departure from the exact move orders in installed master PGNs."""
from bisect import bisect_left
from functools import lru_cache

import chess

from torre.games import masters


_MARKS = str.maketrans('0', 'O', '+#!?')


def _plain(san):
    return san.translate(_MARKS)


@lru_cache(maxsize=64)
def _lines(path, mtime):
    # Sorted SAN strings keep one entry per game, not millions of prefix nodes.
    lines = set()
    text = path.read_text(encoding='utf-8', errors='replace')
    for headers, moves in masters._games(text):
        if headers.get('FEN') or headers.get('SetUp') == '1':
            continue
        moves = masters._COMMENT.sub(' ', moves)
        while '(' in moves:
            shorter = masters._VARIATION.sub(' ', moves)
            if shorter == moves:
                break
            moves = shorter
        line = ' '.join(_plain(masters._NOISE.sub(' ', moves)).split())
        if line:
            lines.add(line + ' ')
    return sorted(lines)


def novel_ply(board, moves):
    """One-based, or None without a usable archive or a standard start."""
    if not moves or board.fen() != chess.STARTING_FEN:
        return None
    position = board.copy(stack=False)
    sans = [position.san_and_push(move) for move in moves]
    return first_departure(sans)


def first_departure(sans):
    # A sorted set's longest prefix match is one of the two insertion neighbors.
    line = _plain(' '.join(sans)) + ' '
    known, available = 0, False
    try:
        for folder in masters._folders():
            for path in folder.glob('*.pgn'):
                lines = _lines(path, path.stat().st_mtime_ns)
                if not lines:
                    continue
                available = True
                index = bisect_left(lines, line)
                for candidate in lines[max(0, index - 1):index + 1]:
                    length = 0
                    for a, b in zip(line, candidate):
                        if a != b:
                            break
                        length += a == ' '
                    known = max(known, length)
                    if known == len(sans):
                        return None
    except OSError:
        return None
    return known + 1 if available else None
