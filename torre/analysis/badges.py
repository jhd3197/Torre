"""Contextual review badges. Keep engine judgments and accuracy independent.

All scores here are win percentages for the player who made the move.
Missing evidence (especially a second line) never implies a unique move.
"""
import chess

from torre.analysis import scoring


def _move(board, uci):
    if uci:
        move = chess.Move.from_uci(uci)
        if move in board.legal_moves:
            return move
    return None


def _forcing(board, move):
    return bool(move and (board.is_capture(move) or move.promotion or board.gives_check(move)))


def _pass(board):
    other = board.copy(stack=False)
    other.push(chess.Move.null())
    return other


def _danger(board, side):
    """Attacked squares around the king, including checks."""
    king = board.king(side)
    return sum(board.is_attacked_by(not side, s) for s in board.attacks(king)) + 2 * board.is_attacked_by(not side, king)


def _threats(board):
    """Targets the side to move can profitably take."""
    return {m.to_square for m in board.generate_legal_captures()
            if scoring.see(board, m.to_square) > 0}


def _targets(board, side):
    return {s for s in chess.SquareSet(board.occupied_co[not side] & ~board.pawns & ~board.kings)
            if board.is_attacked_by(side, s)}


def _closed(board):
    # Two or more white pawns locked against black pawns on the central files.
    center = chess.BB_FILES[2] | chess.BB_FILES[3] | chess.BB_FILES[4] | chess.BB_FILES[5]
    return chess.popcount((board.pieces_mask(chess.PAWN, True) << 8)
                          & board.pieces_mask(chess.PAWN, False) & center) >= 2


def _conversion(board, pv):
    """The principal line forces a follow-up without allowing a check or a free capture."""
    if len(pv) < 2:
        return False
    line = board.copy(stack=False)
    for i, uci in enumerate(pv[:4]):
        move = _move(line, uci)
        if not move:
            return False
        if i % 2 == 0:
            if any(line.gives_check(m) for m in line.legal_moves) or _threats(line):
                return False
        elif not _forcing(line, move):
            return False
        line.push(move)
    return True


def _concedes(board, after, side):
    """Losing control of a contested center square or abandoning an open rook file."""
    for square in chess.SquareSet(chess.BB_CENTER):
        if (board.is_attacked_by(side, square) and not after.is_attacked_by(side, square)
                and after.is_attacked_by(not side, square)):
            return True
    for file in chess.BB_FILES:
        if (not file & board.pawns and file & board.pieces_mask(chess.ROOK, side)
                and not file & after.pieces_mask(chess.ROOK, side)
                and file & after.pieces_mask(chess.ROOK, not side)):
            return True
    return False


def _error(board, move, after, before, reply, cls, prev, nxt):
    side = board.turn
    dest = move.to_square
    forcing = _forcing(after, reply)
    # A real offer on the destination square, with pressure on the exposed king.
    if (nxt < 47 and scoring.see(after, dest) >= 2 and scoring.material_offered(board, move) >= 2
            and _danger(after, not side) >= 4 and _danger(after, not side) > _danger(board, not side)):
        return 'speculative'
    if not cls:
        return None
    if board.is_capture(move) and not after.is_check() and not board.is_check():
        home = chess.BB_RANK_1 if side else chess.BB_RANK_8
        behind = chess.popcount(home & board.occupied_co[side] & (board.knights | board.bishops)) >= 2
        exposed = _danger(after, side) >= 3 or (reply and after.gives_check(reply))
        if (exposed or (behind and board.piece_type_at(move.from_square) == chess.QUEEN and forcing)
                or (board.piece_type_at(dest) == chess.PAWN and scoring.see(after, dest) >= 2)):
            return 'greedy'
    if (reply and abs(chess.square_file(dest) - chess.square_file(reply.to_square)) >= 4
            and (after.is_check() or _targets(after, side) - _targets(board, side))
            and reply in _pass(board).legal_moves and forcing
            and (after.gives_check(reply) or scoring.see(after, reply.to_square) >= 1)):
        return 'tunnel-visioned'
    if _forcing(board, move):
        return None
    best = _move(board, before.get('best'))
    retreat = (chess.square_rank(dest) - chess.square_rank(move.from_square)) * (1 if side else -1) < 0
    if prev >= 70 and _forcing(board, best) and retreat and not board.is_check():
        return 'timid'
    if (cls == 'inaccuracy' and prev - nxt < 8 and not _threats(after)
            and _concedes(board, after, side)):
        return 'slip'
    return None


def identify(board, move, after, before, following, flags, prev, nxt, elapsed=None, novel=False):
    side = board.turn
    reply = _move(after, following.get('best'))
    if flags['class'] and flags['best']:
        return None  # A search-depth swing cannot establish a bad decision.
    if flags['class'] or (nxt < 47 and not flags['best'] and prev - nxt >= 2):
        label = _error(board, move, after, before, reply, flags['class'], prev, nxt)
        if label:
            return label
        if flags['class']:
            # The same position may occur in games with different timestamps.
            if _forcing(after, reply):
                flags['tactical_reply'] = after.san(reply)
                if elapsed is not None and 0 <= elapsed <= scoring.GRADING['clock']['hastySeconds']:
                    return 'hasty'
            return None
    if novel:
        return 'novel'
    if flags['book'] or prev - nxt > 2:
        return None

    runner = before.get('alternative')
    second = scoring.mover_win(runner, side) if runner else None
    best = flags['best']
    forcing = _forcing(board, move)
    if best and second is not None and not following.get('mate'):
        if 40 <= min(prev, nxt) <= 53 and prev <= 55 and second <= 25:
            return 'clutch'
        if 20 <= prev <= 46 and second <= prev - 10 and after.is_check():
            return 'resourceful'
    if flags['great']:
        return None
    if (best and 15 <= prev < 42 and nxt >= 15 and second is not None and prev - second >= 5
            and not following.get('mate')
            and (board.is_check() or _danger(board, side) >= 4 or _threats(_pass(board)))):
        return 'resilient'
    if (best and 72 <= min(prev, nxt) and forcing and _conversion(after, following.get('pv', []))):
        return 'clinical'

    other = following.get('alternative')
    if other and reply and 35 <= nxt <= 65 and after.legal_moves.count() > 1:
        gap = scoring.mover_win(other, side) - nxt
        bait = _move(after, following.get('second'))
        if (gap >= 22 and bait and after.is_capture(bait) and not _forcing(after, reply)
                and not after.is_check()):
            flags['trap'] = {'bait': after.san(bait), 'defense': after.san(reply)}
            return 'devious'
        if (best and second is not None and gap >= 12 and prev - second >= 12
                and abs(gap - (prev - second)) <= 10 and forcing and _forcing(after, reply)):
            return 'double-edged'
        if (gap >= 14 and not after.is_check()
                and (_forcing(after, bait) or _targets(after, side) - _targets(board, side))):
            if bait:
                flags['trap'] = {'bait': after.san(bait), 'defense': after.san(reply)}
            return 'tricky'

    if not best or forcing or board.is_check() or board.occupied.bit_count() < 10:
        return None
    opponent = _pass(board)
    mobility = after.legal_moves.count()
    if mobility <= 12 and mobility <= opponent.legal_moves.count() * 0.6 and nxt >= 55:
        flags['mobility'] = {'before': opponent.legal_moves.count(), 'after': mobility}
        return 'suffocating'
    if _targets(after, side) - _targets(board, side):
        return None
    # Quietly protect another piece. Merely moving the attacked piece away is a retreat.
    if (_threats(opponent) - {move.from_square} and not _threats(after)
            and not _targets(after, side) and not after.attacks(move.to_square) & after.occupied_co[not side]):
        return 'prophylactic'
    if (_closed(board) and _closed(after) and not _threats(after) and prev >= 58 and second is not None and prev - second >= 4
            and board.piece_type_at(move.from_square) != chess.PAWN and not board.is_castling(move)):
        return 'patient'
    return None
