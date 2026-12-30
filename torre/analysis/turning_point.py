"""The move that decided a finished game, read from its saved analysis.

A game is decided where the winner went ahead for good: from there on the winning chances never
fell back under AHEAD percent. The move named is the loser's biggest slip on the way there, so a
lost game points at a move of yours and a won one at a move of your opponent. A draw names the
biggest chance that got away, when somebody had one. A game without a saved analysis has none.
"""
import chess

from torre.analysis import phases
from torre.analysis import scoring
from torre.analysis.game_moves import parse_game

AHEAD = 70        # winning chances, in percent, the winner never fell under again
LET_GO = 60       # a chance counts as gone in a draw once the better side stands under this


def _chances(evals, color):
    """The winning chances of `color`, in percent, at the start and after every move."""
    white = [scoring.win_pct(*pair) for pair in evals]
    return white if color == chess.WHITE else [100 - chance for chance in white]


def _decided(chances, loser_moved):
    """The ply of the loser's slip that put the winner ahead for good, or None."""
    held = len(chances)
    while held and chances[held - 1] >= AHEAD:
        held -= 1
    if held == len(chances):
        return None  # given up, or lost on time, in a game that was still open
    level = max((ply for ply in range(held + 1) if chances[min(ply, len(chances) - 1)] <= 50), default=0)
    slips = [ply for ply in range(level + 1, held + 1) if loser_moved(ply)]
    return max(slips, key=lambda ply: chances[ply] - chances[ply - 1], default=None)


def _missed_in_a_draw(chances, moved):
    """The ply where the side with `chances` let its biggest win slip into a draw, or None."""
    slips = [ply for ply in range(1, len(chances)) if moved(ply) and chances[ply - 1] >= AHEAD and chances[ply] < LET_GO]
    return max(slips, key=lambda ply: chances[ply - 1] - chances[ply], default=None)


def _cost(board, played, best_reply, evaluation):
    """What the move gave away: 'mate', the piece the best answer wins ('p' to 'q'), or None."""
    after = board.copy(stack=False)
    after.push(played)
    mate = evaluation[1]
    if mate and (mate > 0) == (after.turn == chess.WHITE):
        return 'mate'
    reply = chess.Move.from_uci(best_reply) if best_reply else None
    return scoring.piece_won(after, reply) if reply in after.legal_moves else None


def find(record, analysis):
    """{ply, number, move, by, phase, before, after, cost}: the deciding move, who played it ('you' or
    'them'), the phase it was played in, your winning chances around it and what it gave away (_cost).
    None when there is none."""
    parsed = parse_game(record)
    evals = (analysis or {}).get('evals') or []
    color, score = record.get('user_color'), record.get('user_result')
    if parsed is None or not parsed['moves'] or len(evals) != len(parsed['moves']) + 1 or color not in ('white', 'black') or score not in (0, 0.5, 1):
        return None
    you = chess.WHITE if color == 'white' else chess.BLACK
    first = parsed['board'].turn
    mover = lambda ply: first if ply % 2 else not first
    yours = _chances(evals, you)
    theirs = [100 - chance for chance in yours]
    if score == 0.5:
        found = [ply for ply in (_missed_in_a_draw(yours, lambda ply: mover(ply) == you),
                                 _missed_in_a_draw(theirs, lambda ply: mover(ply) != you)) if ply]
        ply = max(found, key=lambda at: abs(yours[at] - yours[at - 1]), default=None)
    else:
        loser = you if score == 0 else not you
        ply = _decided(theirs if score == 0 else yours, lambda at: mover(at) == loser)
    if not ply:
        return None
    board, phase = parsed['board'].copy(), None
    for move in parsed['moves'][:ply - 1]:
        phase = phases.position_phase(board, phase)
        board.push(move)
    played, best = parsed['moves'][ply - 1], analysis.get('best_moves') or []
    return {'ply': ply, 'number': board.fullmove_number, 'move': board.san(played),
            'by': 'you' if board.turn == you else 'them', 'phase': phases.position_phase(board, phase),
            'before': round(yours[ply - 1]), 'after': round(yours[ply]),
            'cost': _cost(board, played, best[ply] if ply < len(best) else None, evals[ply])}


def ending(record):
    """How a game looks when it is over: {final, last, end, moves}. `end` is 'checkmate', 'stalemate',
    'resigned' or None, `last` the last move played."""
    parsed = parse_game(record)
    if parsed is None or not parsed['moves']:
        return None
    board = parsed['board'].copy()
    for move in parsed['moves']:
        board.push(move)
    end = 'checkmate' if board.is_checkmate() else 'stalemate' if board.is_stalemate() else 'resigned' if record.get('resigned') else None
    return {'final': board.fen(), 'last': parsed['moves'][-1].uci(), 'end': end, 'moves': (len(parsed['moves']) + 1) // 2}
