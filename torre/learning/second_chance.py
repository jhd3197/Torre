"""One decision from a finished standard game, independent of engine evaluation."""
import chess


def _mates(board):
    for move in list(board.legal_moves):
        if not board.gives_check(move):
            continue
        board.push(move)
        mate = board.is_checkmate()
        board.pop()
        if mate:
            yield move


def _exercise(board, played, goal, answers, replies):
    return {'goal': goal, 'fen': board.fen(), 'played': played.uci(),
            'choices': {m.uci(): board.san(m) for m in board.legal_moves},
            'answers': answers, 'replies': replies}


def second_chance(final, color):
    """Prefer escaping the actual mate, then the most recent missed mate in one."""
    board = final.copy()
    if board.turn == color and board.is_checkmate() and len(board.move_stack) >= 2:
        mate = board.pop()
        played = board.pop()
        answers, replies = [], {}
        for move in list(board.legal_moves):
            board.push(move)
            reply = mate if move == played else next(_mates(board), None)
            if reply is None:
                answers.append(move.uci())
            else:
                replies[move.uci()] = {'san': board.san(reply), 'uci': reply.uci()}
            board.pop()
        if answers:
            return _exercise(board, played, 'defend', answers, replies)
    while board.move_stack:
        won = board.is_checkmate()
        played = board.pop()
        if board.turn != color or won:
            continue
        answers = [m.uci() for m in _mates(board)]
        if answers:
            return _exercise(board, played, 'finish', answers, {})
    return None
