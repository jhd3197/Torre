"""The review of a game against a bot, worked out while it is played.

After a bot's move the player thinks and the engine has nothing to do. This searches the game's
new positions in that time, on a background engine that gives way to the bot's own (engines.start),
so when the game ends there are only a position or two left. Then the finished review is saved, and
the after-game report and the review open without a wait.

Results are kept with the other review results (engine_service.saved_evals), in memory only: a game
that is never finished leaves nothing on disk. Off when the player turned automatic analysis off;
the report and the review then search what they need when they are opened.
"""
import logging
import queue
import threading

from torre.analysis import engine_service, opening_book
from torre.server import appdata

_jobs = queue.SimpleQueue()
_starting = threading.Lock()
_thread = None
_stopping = threading.Event()
_searching = threading.Lock()  # one position at a time, so a report never repeats the worker's search


def enabled():
    return (not _stopping.is_set() and engine_service.ENGINE_PATH.exists()
            and appdata.read_settings().get('auto_analyze') is not False)


def complete(board):
    """Search every position of `board`'s game, from its start, that has no review result yet."""
    line = board.root()
    for move in [None, *board.move_stack]:
        if _stopping.is_set():
            return
        if move:
            line.push(move)
        with _searching:
            with engine_service.EVALS_LOCK:
                if engine_service.saved_eval(line):
                    continue
            if line.outcome(claim_draw=True):
                continue
            result = engine_service.review_lines(line)
            with engine_service.EVALS_LOCK:
                engine_service.saved_evals()['stockfish:' + engine_service.eval_key(line)] = result


def follow(board, then=None):
    """Bring the review of the game on `board` up to date in the background, then call `then`."""
    if enabled():
        _put(board.copy(), then)


def _put(board, then):
    global _thread
    _jobs.put((board, then))
    with _starting:
        if _thread is None:
            _thread = threading.Thread(target=_work, name='live-review', daemon=True)
            _thread.start()


def _work():
    while True:
        board, then = _jobs.get()
        if _stopping.is_set():
            return
        try:
            if board:
                complete(board)
                opening_book.move_index()  # built once; grading the finished game needs it
            if then and not _stopping.is_set():
                then()
        except Exception:  # the review can still be asked for; the game goes on
            if not _stopping.is_set():
                logging.getLogger(__name__).warning('Could not review the game while it is played', exc_info=True)


def wait(timeout=60):
    """Return once everything asked for so far is done."""
    done = threading.Event()
    _put(None, done.set)
    if not done.wait(timeout):
        raise TimeoutError('The review is still running.')


def shutdown():
    """The server is closing: drop what is waiting and stop after the position being searched."""
    _stopping.set()
