"""Going over your own game pays once: which games already did, and how many more can today.

The browser says when you have seen the key moves, so like a mini-game's result it is a claim and can only ever be
worth little: the game has to be in your record and long enough to learn from, and REVIEWS_PER_DAY of them pay.
"""
import threading

from torre import jsonio

LOCK = threading.Lock()
FILE = 'game_reviews.json'
XP_PER_GAME = 10
REVIEWS_PER_DAY = 3
LEAST_PLIES = 8


def load_state(path):
    state = jsonio.read_dict(path)
    if not isinstance(state.get('paid'), list):
        state['paid'] = []
    if not isinstance(state.get('day'), dict):
        state['day'] = {}
    return state


def save_state(path, state):
    jsonio.write_json(path, state, indent=1)


def view(state, game, now):
    """What the review of a recorded game is worth: the points, 0 when it pays nothing, and whether it has paid."""
    if game['id'] in state['paid']:
        return {'points': XP_PER_GAME, 'paid': True}
    date = now.date().isoformat()
    if state['day'].get('date') != date:
        state['day'] = {'date': date, 'paid': 0}
    open_today = state['day']['paid'] < REVIEWS_PER_DAY and len(game.get('moves', [])) >= LEAST_PLIES
    return {'points': XP_PER_GAME if open_today else 0, 'paid': False}


def finish(state, game, now):
    """You have seen its key moves: (what the page shows, XP to pay). Asked again, it pays nothing."""
    worth = view(state, game, now)
    earned = 0 if worth['paid'] else worth['points']
    if earned:
        state['paid'].append(game['id'])
        state['day']['paid'] += 1
        worth = view(state, game, now)
    return {**worth, 'earned': earned}, earned
