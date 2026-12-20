"""A Chess960 game starts at a Scharnagl number and stores UCI moves to the castling rook.

Always use a Chess960 board, including number 518. The front end, engine, archive and PGN
reader all go through this same representation. SAN and castling destinations are derived.
"""
import re

import chess
import chess.pgn

MAX_PLIES = 2048
RESULTS = ('*', '1-0', '0-1', '1/2-1/2')
INVALID_PGN = 'Could not read this Chess960 PGN. Check the starting position and move notation.'


class Line:
    def __init__(self, seed, moves=()):
        if type(seed) is not int or not 0 <= seed < 960:
            raise ValueError('Choose a Chess960 position from 0 to 959.')
        self.seed = seed
        self.board = chess.Board.from_chess960_pos(seed)
        self.initial_fen = self.board.shredder_fen()
        self.moves = []
        for uci in moves:
            self.push(uci)

    def push(self, uci):
        if len(self.moves) >= MAX_PLIES:
            raise ValueError('This Chess960 game is too long.')
        if not isinstance(uci, str) or not re.fullmatch('[a-h][1-8][a-h][1-8][qrbn]?', uci):
            raise ValueError('That move is not legal in this position.')
        move = chess.Move.from_uci(uci)
        # parse_uci() accepts alternate castling spellings. The wire format has only one.
        if move not in self.board.legal_moves:
            raise ValueError('That move is not legal in this position.')
        if self.board.is_insufficient_material() or self.board.is_seventyfive_moves() or (
                self.board.halfmove_clock >= 16 and self.board.is_fivefold_repetition()):
            raise ValueError('This game has ended.')
        self.moves.append({'uci': uci, 'san': self.board.san(move)})
        self.board.push(move)

    def castles(self):
        rank = '1' if self.board.turn else '8'
        for move in self.board.generate_castling_moves():
            short = self.board.is_kingside_castling(move)
            yield {'uci': move.uci(), 'kingTo': ('g' if short else 'c') + rank, 'rookTo': ('f' if short else 'd') + rank}

    def result(self, declared=None):
        if declared is not None and declared not in RESULTS:
            raise ValueError('Invalid game result.')
        outcome = self.board.outcome()
        if declared and declared != '*':
            if outcome and outcome.result() != declared:
                raise ValueError('The result does not match the final position.')
            return declared  # A player can resign or agree to a draw.
        return self.board.result(claim_draw=True)

    def pgn(self, color, level, result=None, local=False):
        game = chess.pgn.Game()
        # Game.setup() would drop the setup for seed 518 and emit X-FEN elsewhere.
        game.headers.update({'Variant': 'Chess960', 'SetUp': '1', 'FEN': self.initial_fen,
                             'Event': f'Chess960 #{self.seed}', 'Result': self.result(result)})
        if local:
            game.headers.update({'White': 'White', 'Black': 'Black'})
        else:
            game.headers['White' if color == 'white' else 'Black'] = 'Player'
            game.headers['Black' if color == 'white' else 'White'] = f'Stockfish (level {level})'
        game.add_line(self.board.move_stack)
        return game.accept(chess.pgn.StringExporter(variations=False, comments=False))


# python-chess's general PGN reader silently skips unknown tokens. An import here becomes
# a resumable game, so consume the entire input, validating SAN with the Chess960 board.
_TOKEN = re.compile(r'\s+|;[^\n]*|^%[^\n]*|\{[^}]*\}|\d+\.(?:\.\.)?|\.\.\.|\$\d+|[!?]+|[()]|[^\s;{}()!?$]+', re.M)


def _read_pgn(text):
    headers = chess.pgn.Headers({})
    lines = iter(text.lstrip('\ufeff').splitlines(keepends=True))
    body = ''
    for raw in lines:
        line = raw.strip()
        if not line or line.startswith((';', '%')):
            continue
        if not line.startswith('['):
            body = raw + ''.join(lines)
            break
        tag = chess.pgn.TAG_REGEX.fullmatch(line)
        if not tag or tag[1] in headers:
            raise ValueError(INVALID_PGN)
        headers[tag[1]] = tag[2]

    if not headers.is_chess960() and ('Variant' in headers or 'FEN' not in headers):
        raise ValueError(INVALID_PGN)
    setup = '1' if 'FEN' in headers else '0'
    if headers.get('SetUp', setup) != setup or headers.get('Result', '*') not in RESULTS:
        raise ValueError(INVALID_PGN)
    # Some writers omit the setup for the orthodox layout, even with Variant set.
    start = chess.Board(headers.get('FEN', chess.STARTING_FEN), chess960=True)
    seed = start.chess960_pos(ignore_counters=False)
    if seed is None or not start.is_valid():
        raise ValueError(INVALID_PGN)
    line = Line(seed)
    board = line.board
    variations = []
    plies = 0
    marker = None
    offset = 0
    while offset < len(body):
        match = _TOKEN.match(body, offset)
        if not match:
            raise ValueError(INVALID_PGN)
        token = match[0]
        offset = match.end()
        if token.isspace() or token.startswith(('{', ';', '%')):
            continue
        if marker:
            raise ValueError(INVALID_PGN)
        if token in RESULTS:
            if variations or headers.get('Result', token) != token:
                raise ValueError(INVALID_PGN)
            marker = token
        elif token == '(':
            if not board.move_stack or len(variations) >= 32:
                raise ValueError(INVALID_PGN)
            variations.append(board)
            board = board.copy(stack=1)
            board.pop()
        elif token == ')':
            if not variations or not board.move_stack:
                raise ValueError(INVALID_PGN)
            board = variations.pop()
        elif token.startswith(('$', '!', '?')) or re.fullmatch(r'\d+\.(?:\.\.)?|\.\.\.', token):
            continue
        else:
            plies += 1
            if plies > 2 * MAX_PLIES:
                raise ValueError(INVALID_PGN)
            move = board.parse_san(token)
            if not move:  # No null moves in a game.
                raise ValueError(INVALID_PGN)
            if variations:
                board.push(move)
            else:
                line.push(move.uci())
    if variations or (not line.moves and not marker):
        raise ValueError(INVALID_PGN)
    return line, line.result(marker or headers.get('Result'))


def read_pgn(text):
    if not isinstance(text, str) or not text.strip() or len(text) > 250_000:
        raise ValueError(INVALID_PGN)
    try:
        return _read_pgn(text)
    except (ValueError, IndexError, OverflowError):
        raise ValueError(INVALID_PGN) from None
