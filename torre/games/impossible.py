"""Why a move that a language model named cannot be played.

An Arena match only ever plays legal moves. When a model names one that is not legal, the match
keeps what it tried and why it failed, so a viewer can see it: a rook that was taken long ago, a
piece in the way, a king left in check. The rule itself comes from board_view.illegal_reason, the
same one the board explains to a player.
"""
import re

import chess

from torre.analysis import board_view

SAN = re.compile(r'^([KQRBN])?([a-h])?([1-8])?[x-]?([a-h][1-8])(?:=?[QRBNqrbn])?[+#]*$')
UCI = re.compile(r'^([a-h][1-8])[x-]?([a-h][1-8])[qrbn]?$')
NUMBER = re.compile(r'^\d+\s*\.+\s*')
LONGEST = 24  # an answer longer than this is a sentence, not a move

# What the board calls the rule, in the few groups a viewer needs.
GROUPS = {
    'pathBlocked': 'blocked', 'castleBlocked': 'castle', 'castleRights': 'castle', 'castleInCheck': 'castle',
    'castleThroughCheck': 'castle', 'pinned': 'king', 'inCheck': 'king', 'kingAttacked': 'king', 'exposesKing': 'king',
    'pawnForward': 'pawn', 'pawnDiagonal': 'pawn', 'pawnDouble': 'pawn', 'movement': 'reach',
}
TELLING = ('king', 'own', 'blocked', 'castle', 'pawn', 'reach')  # which piece it must have meant: the nearest miss first


def _legal(board, text):
    for read in (board.parse_san, board.parse_uci):
        try:
            read(text)
            return True
        except chess.AmbiguousMoveError:
            return None
        except ValueError:
            continue
    return False


def _why(board, start, end):
    """The group of the rule that stops the piece on `start` from going to `end`."""
    target = board.piece_at(end)
    if target is not None and target.color == board.turn:
        return 'own' if end in board.attacks(start) else 'reach'
    found = board_view.illegal_reason(board, start, end)
    group = GROUPS.get(found[0], 'reach') if found else 'reach'
    # Two squares sideways is castling only from the king's own square; anywhere else it is just too far.
    return 'reach' if group == 'castle' and start not in (chess.E1, chess.E8) else group


def explain(board, text):
    """{'move', 'why', 'piece', 'from', 'to'} for a move that cannot be played, or None for one that can.

    `why`: gone (it has no such piece any more), theirs (a piece of the other side), own (its own
    piece stands there), there (that very piece stands there already), blocked (something is in the
    way), king (the king would be in check), castle, pawn, reach (that piece never gets there),
    unclear (two pieces could go there) or words (not a move at all). `piece`, `from` and `to` are there when the answer says them."""
    said = str(text or '').strip()
    clean = NUMBER.sub('', said).rstrip('!?').strip()
    legal = _legal(board, clean) if clean else False
    if legal:
        return None if clean == said.rstrip('!?').strip() else {'move': said[:LONGEST], 'why': 'words'}
    shown = {'move': (clean if len(clean) <= LONGEST else clean[:LONGEST - 1] + '…') or '–'}
    if legal is None:
        return {**shown, 'why': 'unclear'}
    if re.fullmatch(r'[O0]-[O0](-[O0])?[+#]*', clean):
        return {**shown, 'why': 'castle', 'piece': 'king'}
    squares = UCI.match(clean.lower())
    if squares:
        start, end = (chess.parse_square(name) for name in squares.groups())
        piece = board.piece_at(start)
        where = {'from': squares[1], 'to': squares[2]}
        if piece is None:
            return {**shown, 'why': 'gone', **where}
        kind = {'piece': chess.piece_name(piece.piece_type)}
        if piece.color != board.turn:
            return {**shown, 'why': 'theirs', **kind, **where}
        return {**shown, 'why': _why(board, start, end), **kind, **where}
    move = SAN.match(clean)
    if not move:
        return {**shown, 'why': 'words'}
    letter, file, rank, to = move.groups()
    kind = chess.Piece.from_symbol(letter or 'P').piece_type
    end = chess.parse_square(to)
    named = {'piece': chess.piece_name(kind), 'to': to}
    own = [s for s in board.pieces(kind, board.turn)
           if (not file or chess.square_name(s)[0] == file) and (not rank or chess.square_name(s)[1] == rank)]
    if kind == chess.PAWN and not file:
        own = [s for s in own if chess.square_file(s) == chess.square_file(end)]
    if end in own:
        return {**shown, 'why': 'there', **named, 'from': to}
    if not own:
        return {**shown, 'why': 'gone' if not board.pieces(kind, board.turn) else 'reach', **named}
    start = min(own, key=lambda s: (TELLING.index(_why(board, s, end)), chess.square_distance(s, end)))
    return {**shown, 'why': _why(board, start, end), **named, 'from': chess.square_name(start)}
