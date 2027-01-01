"""The mini-games' record: bests, stars by level, and the few rounds a day that pay XP.

Boards are made and judged in the browser, so a result is a claim. It can only ever be worth little: a round
is started here first, has to last as long as its boards take, counts once, and ROUNDS_PER_DAY of them pay.
"""
import re
import secrets
import threading
from datetime import datetime, timedelta

from torre import jsonio

LOCK = threading.Lock()
FILE = 'minigames.json'
XP_PER_ROUND = 10
ROUNDS_PER_DAY = 3
BOARDS_FOR_XP = 5        # boards solved in a mix before it pays; a level pays once it is passed
SECONDS_PER_BOARD = 0.8  # nobody reads and solves a board faster
MAX_BOARDS = 1000
LEVELS = 10
MAX_STARS = 3
MAX_GAMES = 100
OPEN_RUNS = 20           # rounds begun and not finished yet: other tabs, rounds that were left
OPEN_FOR = timedelta(hours=12)
DONE_KEPT = 60           # rounds of today that went well, for a host that rewards them
GAME = re.compile(r'^[a-z][a-z0-9-]{1,39}$')


def load_state(path):
    state = jsonio.read_dict(path)
    for key in ('games', 'open', 'day', 'last'):
        if not isinstance(state.get(key), dict):
            state[key] = {}
    if not isinstance(state.get('best'), int):
        state['best'] = 0
    return state


def save_state(path, state):
    jsonio.write_json(path, state, indent=1)


def _today(state, now):
    """What is counted for one day only: rounds paid and the best of the day's mix."""
    date = now.date().isoformat()
    if state['day'].get('date') != date:
        state['day'] = {'date': date, 'paid': 0, 'best': 0, 'done': {}}
    return state['day']


def view(state, now):
    day = _today(state, now)
    return {'day': day['date'], 'best': state['best'], 'today': day['best'], 'games': state['games'],
            'rounds': {'paid': day['paid'], 'limit': ROUNDS_PER_DAY, 'xp': XP_PER_ROUND}}


def start(state, now):
    """A round begins. Its result is only taken with this id."""
    kept = {key: at for key, at in state['open'].items() if now - datetime.fromisoformat(at) < OPEN_FOR}
    run = secrets.token_urlsafe(9)
    state['open'] = dict(list(kept.items())[-(OPEN_RUNS - 1):] + [(run, now.isoformat())])
    return {'id': run}


def _whole(payload, key, least, most):
    value = payload.get(key)
    if not isinstance(value, int) or isinstance(value, bool) or not least <= value <= most:
        raise ValueError(f'"{key}" must be a whole number from {least} to {most}.')
    return value


def finish(state, payload, now):
    """Take a round's result: (what the player sees, XP to pay). Asked again, it answers the same and pays nothing."""
    run = str(payload.get('id'))
    if state['last'].get('id') == run:
        return {**view(state, now), **state['last']['result']}, 0
    began = state['open'].get(run)
    if began is None:
        raise ValueError('This round is not known.')
    kind = payload.get('kind')
    if kind not in ('mix', 'today', 'game'):
        raise ValueError('There is no such round.')
    solved = _whole(payload, 'solved', 0, MAX_BOARDS)
    if (now - datetime.fromisoformat(began)).total_seconds() < solved * SECONDS_PER_BOARD:
        raise ValueError('That is faster than anybody can play.')
    day = _today(state, now)
    if kind == 'game':
        new_best, done = _level(state, payload)
        what = payload['game']
    else:
        # A mix of the day that ends after midnight belongs to the day before.
        counts = kind == 'mix' or payload.get('day') == day['date']
        what = kind if counts else 'mix'
        holder, done = (state if kind == 'mix' else day), solved >= BOARDS_FOR_XP
        new_best = counts and solved > holder['best']
        if new_best:
            holder['best'] = solved
    del state['open'][run]
    earned = XP_PER_ROUND if done and day['paid'] < ROUNDS_PER_DAY else 0
    day['paid'] += bool(earned)
    if done:
        day['done'] = dict([*day.get('done', {}).items(), (run, what)][-DONE_KEPT:])
    result = {'earned': earned, 'newBest': new_best}
    state['last'] = {'id': run, 'result': result}
    return {**view(state, now), **result}, earned


def _level(state, payload):
    """Keep the stars of a level when there are more than before: (more than before, passed)."""
    game, level = payload.get('game'), _whole(payload, 'level', 1, LEVELS)
    stars = _whole(payload, 'stars', 0, MAX_STARS)
    if not isinstance(game, str) or not GAME.match(game):
        raise ValueError('There is no such game.')
    kept = list(state['games'].get(game) or [])
    if not kept and len(state['games']) >= MAX_GAMES:
        raise ValueError('There is no such game.')
    kept += [0] * (level - len(kept))
    better = stars > kept[level - 1]
    if better:
        kept[level - 1] = stars
        state['games'][game] = kept
    return better, stars > 0
