"""The eight positions of "Check my level", set up on the spot so that no two checks are alike.

One position per First Moves lesson, about the one thing that lesson teaches: take the piece nobody
guards (rook, bishop, queen, knight, king), take the piece worth more (pawn), give checkmate, and
give checkmate without a stalemate. A position is a handful of pieces put on the board at random,
kept only when its answer is clear: exactly the captures the task talks about, no better move of
another kind, and nothing Black can take back.

The words live in the web app (story.json, `check.tasks`); a step here says which task it is, the
squares it talks about, and the moves.
"""

import random

import chess

VALUE = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9}
# Kings behind their pawns, the way a game leaves them. Black's are the same, seen from the other side.
SHELLS = (('g1', 'f2 g2 h2'), ('g1', 'f2 g2 h3'), ('g1', 'f2 g3 h2'), ('h1', 'f2 g2 h2'), ('b1', 'a2 b2 c2'), ('b1', 'a3 b2 c2'), ('c1', 'a2 b2 c2'))
# A few pawns away from the kings, so the board looks played on.
EXTRA = ('', '', 'a2', 'b2', 'c3', 'd3', 'e3', 'a3 b2', 'c2 d3', 'd4', 'e4', 'g3', 'h2')
# For each piece: what may stand unguarded, and what may stand guarded. Taking the guarded one never pays.
PAIRS = {
    chess.ROOK: ((chess.KNIGHT, chess.BISHOP), (chess.KNIGHT, chess.BISHOP, chess.PAWN)),
    chess.BISHOP: ((chess.KNIGHT, chess.ROOK), (chess.KNIGHT, chess.PAWN)),
    chess.QUEEN: ((chess.KNIGHT, chess.BISHOP, chess.ROOK), (chess.KNIGHT, chess.BISHOP, chess.ROOK, chess.PAWN)),
    chess.KNIGHT: ((chess.BISHOP, chess.ROOK, chess.KNIGHT), (chess.BISHOP, chess.PAWN)),
}
# What a pawn may choose between: the first is worth more.
WORTH = ((chess.QUEEN, chess.ROOK), (chess.QUEEN, chess.KNIGHT), (chess.QUEEN, chess.BISHOP), (chess.ROOK, chess.KNIGHT),
         (chess.ROOK, chess.BISHOP), (chess.KNIGHT, chess.PAWN), (chess.BISHOP, chess.PAWN), (chess.ROOK, chess.PAWN))
TRIES = 20_000  # far more than any task needs (see tests/test_story_check.py)


def _place(board, color, king, pawns):
    turned = (lambda name: chess.square_mirror(chess.parse_square(name))) if color == chess.BLACK else chess.parse_square
    for name in pawns.split():
        board.set_piece_at(turned(name), chess.Piece(chess.PAWN, color))
    board.set_piece_at(turned(king), chess.Piece(chess.KING, color))


def _shells(rng):
    """Both kings at home behind their pawns, and a pawn or two elsewhere."""
    board = chess.Board(None)
    for color in chess.COLORS:
        king, pawns = rng.choice(SHELLS)
        _place(board, color, king, pawns)
        for name in rng.choice(EXTRA).split():
            square = chess.parse_square(name) if color == chess.WHITE else chess.square_mirror(chess.parse_square(name))
            if board.piece_at(square) is None:
                board.set_piece_at(square, chess.Piece(chess.PAWN, color))
    return board


def _legal(board):
    return board.is_valid() and not board.is_check()


def _mates(board):
    found = []
    for move in list(board.legal_moves):
        board.push(move)
        if board.is_checkmate():
            found.append(move)
        board.pop()
    return found


def _captures(board):
    return set(board.generate_legal_captures())


def _quiet_after(board, move):
    """Black cannot take anything back, or give checkmate, once White has played `move`."""
    board.push(move)
    quiet = not _captures(board) and not _mates(board) and not board.is_game_over()
    board.pop()
    return quiet


def _taken_back(board, move):
    board.push(move)
    lost = any(reply.to_square == move.to_square for reply in _captures(board))
    board.pop()
    return lost


def _empty(board, squares):
    return [square for square in squares if board.piece_at(square) is None]


def _off_the_ends(square):
    return 0 < chess.square_rank(square) < 7


def _put(board, square, piece, color=chess.BLACK):
    """Whether `piece` could stand there; a pawn cannot stand on the first or last rank."""
    if piece == chess.PAWN and not _off_the_ends(square):
        return False
    board.set_piece_at(square, chess.Piece(piece, color))
    return True


def _safe_capture(piece, rng):
    """A piece that attacks two others, one of them guarded."""
    board = _shells(rng)
    square = rng.choice(_empty(board, [s for s in chess.SQUARES if _off_the_ends(s)]))
    board.set_piece_at(square, chess.Piece(piece, chess.WHITE))
    reach = [s for s in _empty(board, board.attacks(square)) if chess.square_rank(s) > 1]  # not deep in White's camp
    guarded = [s for s in reach if board.is_attacked_by(chess.BLACK, s)]
    free = [s for s in reach if s not in guarded]
    if not guarded or not free:
        return None
    prize, bait = rng.choice(free), rng.choice(guarded)
    loose, held = PAIRS[piece]
    if not _put(board, prize, rng.choice(loose)) or not _put(board, bait, rng.choice(held)) or not _legal(board):
        return None
    good, bad = chess.Move(square, prize), chess.Move(square, bait)
    if _captures(board) != {good, bad} or _mates(board) or not _quiet_after(board, good) or not _taken_back(board, bad):
        return None
    return board, [good], prize, bait


def _king(rng):
    """A king next to two pieces, one of them guarded, so that only the other can be taken."""
    board = chess.Board(None)
    king = rng.choice([s for s in chess.SQUARES if 0 < chess.square_file(s) < 7 and 1 <= chess.square_rank(s) <= 5])
    board.set_piece_at(king, chess.Piece(chess.KING, chess.WHITE))
    prize, bait = rng.sample(list(board.attacks(king)), 2)
    if not all(_put(board, square, rng.choice((chess.PAWN, chess.KNIGHT, chess.BISHOP))) for square in (prize, bait)):
        return None
    home = [s for s in _empty(board, chess.SQUARES) if chess.square_distance(s, king) > 1]
    board.set_piece_at(rng.choice(home), chess.Piece(chess.KING, chess.BLACK))
    for color, count in ((chess.WHITE, rng.randint(1, 2)), (chess.BLACK, rng.randint(1, 2))):
        for square in rng.sample(_empty(board, [s for s in chess.SQUARES if _off_the_ends(s)]), count):
            board.set_piece_at(square, chess.Piece(chess.PAWN, color))
    good = chess.Move(king, prize)
    if not _legal(board) or _captures(board) != {good} or not board.is_attacked_by(chess.BLACK, bait) or not _quiet_after(board, good):
        return None
    # A pawn about to become a queen would be the real story of the position.
    if any(chess.square_rank(s) >= 5 for s in board.pieces(chess.PAWN, chess.WHITE)) or any(chess.square_rank(s) <= 2 for s in board.pieces(chess.PAWN, chess.BLACK)):
        return None
    return board, [good], prize, bait


def _pawn(rng):
    """A pawn that can take either of two pieces, one worth more than the other."""
    board = _shells(rng)
    square = rng.choice(_empty(board, [s for s in chess.SQUARES if 0 < chess.square_file(s) < 7 and 2 <= chess.square_rank(s) <= 4]))
    board.set_piece_at(square, chess.Piece(chess.PAWN, chess.WHITE))
    sides = _empty(board, board.attacks(square))
    if len(sides) < 2:
        return None
    rng.shuffle(sides)
    prize, bait = sides
    worth, less = rng.choice(WORTH)
    board.set_piece_at(prize, chess.Piece(worth, chess.BLACK))
    board.set_piece_at(bait, chess.Piece(less, chess.BLACK))
    if not _legal(board):
        return None
    good, bad = chess.Move(square, prize), chess.Move(square, bait)
    if _captures(board) != {good, bad} or _mates(board):
        return None
    board.push(good)
    fine = not _mates(board) and all(reply.to_square == prize for reply in _captures(board))
    board.pop()
    return (board, [good], prize, bait) if fine else None


def _mate(rng):
    """Checkmate in one move, and only one move gives it."""
    kind = rng.choice(('rank', 'rank', 'ladder', 'queen'))
    if kind == 'rank':
        board = _shells(rng)
        attackers = [rng.choice((chess.ROOK, chess.QUEEN))]
        for square in rng.sample(_empty(board, [s for s in chess.SQUARES if _off_the_ends(s)]), rng.randint(1, 2)):
            board.set_piece_at(square, chess.Piece(rng.choice((chess.KNIGHT, chess.BISHOP)), chess.BLACK))
    else:
        board = chess.Board(None)
        king = rng.choice([s for s in chess.SQUARES if chess.square_rank(s) == 7 or chess.square_file(s) in (0, 7) and chess.square_rank(s) > 3])
        board.set_piece_at(king, chess.Piece(chess.KING, chess.BLACK))
        near = [s for s in chess.SQUARES if (chess.square_distance(s, king) == 2 if kind == 'queen' else chess.square_distance(s, king) > 3)]
        board.set_piece_at(rng.choice(near), chess.Piece(chess.KING, chess.WHITE))
        attackers = [chess.QUEEN] if kind == 'queen' else [chess.ROOK, chess.ROOK]
    for piece in attackers:
        board.set_piece_at(rng.choice(_empty(board, chess.SQUARES)), chess.Piece(piece, chess.WHITE))
    if not _legal(board):
        return None
    mates = _mates(board)
    return (board, mates, None, None) if len(mates) == 1 else None


def _stalemate(rng):
    """King and queen against a king: a queen move gives checkmate, and another leaves Black without a move."""
    board = chess.Board(None)
    king = rng.choice([s for s in chess.SQUARES if chess.square_file(s) in (0, 7) or chess.square_rank(s) in (0, 7)])
    board.set_piece_at(king, chess.Piece(chess.KING, chess.BLACK))
    board.set_piece_at(rng.choice([s for s in chess.SQUARES if chess.square_distance(s, king) == 2]), chess.Piece(chess.KING, chess.WHITE))
    board.set_piece_at(rng.choice(_empty(board, chess.SQUARES)), chess.Piece(chess.QUEEN, chess.WHITE))
    if not _legal(board):
        return None
    mates = _mates(board)
    if not 1 <= len(mates) <= 2:
        return None
    for move in board.legal_moves:
        board.push(move)
        draw = board.is_stalemate()
        board.pop()
        if draw:
            return board, mates, None, None
    return None


# Lesson slug: its task, in the order the check asks them.
TASKS = {
    'the-rook': ('rook', lambda rng: _safe_capture(chess.ROOK, rng)),
    'the-bishop': ('bishop', lambda rng: _safe_capture(chess.BISHOP, rng)),
    'the-queen': ('queen', lambda rng: _safe_capture(chess.QUEEN, rng)),
    'the-knight': ('knight', lambda rng: _safe_capture(chess.KNIGHT, rng)),
    'the-king': ('king', _king),
    'the-pawn': ('pawn', _pawn),
    'check-and-checkmate': ('mate', _mate),
    'stalemate': ('stalemate', _stalemate),
}


def exercise(slug, rng=random):
    """A fresh position for the lesson `slug`: the task's name, the squares it names, and a `play` step without its words."""
    task, make = TASKS[slug]
    for _ in range(TRIES):
        found = make(rng)
        if found:
            break
    else:
        raise RuntimeError(f'No position found for {slug}.')
    board, moves, prize, bait = found
    moves = [{'uci': move.uci(), 'san': board.san(move)} for move in moves]
    return {
        'task': task,
        'squares': {'take': chess.square_name(prize), 'leave': chess.square_name(bait)} if prize is not None else {},
        'step': {
            'id': slug, 'kind': 'play', 'title': None, 'orientation': 'white', 'fen': board.fen(), 'prompt': '',
            'nudge': None, 'hint': None, 'success': None, 'afterReply': None, 'marks': [], 'moves': moves[:1],
            'alternatives': moves[1:], 'mate': task in ('mate', 'stalemate'), 'branches': [], 'scored': True,
        },
    }
