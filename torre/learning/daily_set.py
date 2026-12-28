"""Today's puzzles: a set of SIZE steps, different every day, picked for one player.

One step is the puzzle of the day, the same for everybody. On torre.sh that is the one on the
public page and in the morning email: the site adds its id and number to the request. The other
steps belong to the player: puzzles they missed that are due again, a fresh one from their own
games, and new ones that start below their rating and climb past it.

A set is picked once and kept under "today" in puzzles.json, so it stays the same all day (UTC) on
every device while the rating moves. How a step went is read from the attempts puzzles.record()
saves anyway. A finished set can be followed by another, as often as the player likes.
"""
import hashlib
import random
from datetime import date, timezone

from torre.learning import puzzles, story

SIZE = 8
REVIEWS = 2  # missed puzzles in one set, at most
# How far from the rating the new puzzles aim: the first of them and the last. A player with fewer
# than TRUSTED rated puzzles still has the starting rating, so theirs begin a lot lower.
CLIMB = (-250, 200)
FIRST_CLIMB = (-900, 0)
TRUSTED = 10
DAY_RATING = (1000, 1900)  # the puzzle of the day, when no site picks it
LAUNCH = date(2026, 10, 11)


def day_puzzle(packs, day):
    """The puzzle of the day without a site to pick one: every puzzle in range has its turn before one comes back."""
    mine = {p['id'] for p in packs['themes'].get(puzzles.MINE, [])}
    low, high = DAY_RATING
    pool = sorted((pid for pid, p in packs['by_id'].items() if low <= p['rating'] <= high and pid not in mine),
                  key=lambda pid: hashlib.sha256(f'torre-daily:{pid}'.encode()).digest())
    return pool[(day - LAUNCH).days % len(pool)] if pool else None


def _idea(puzzle):
    """What a puzzle is about, so one set does not repeat it: its first theme we know."""
    return next((tag for tag in puzzle.get('themes', []) if tag in puzzles.TAG_TO_SLUG), None)


def _fresh(packs, state, count, used, rng):
    """`count` untried puzzles, easiest aim first, each about something else while there is a choice."""
    low, high = CLIMB if state['rated'] >= TRUSTED else FIRST_CLIMB
    mine = {p['id'] for p in packs['themes'].get(puzzles.MINE, [])}
    pool = [p for pid, p in packs['by_id'].items() if pid not in used and pid not in mine and pid not in state['puzzles']]
    if len(pool) < count:  # everything has been tried: let the old ones back in
        pool = [p for pid, p in packs['by_id'].items() if pid not in used]
    found, ideas = [], set()
    for i in range(count):
        target = state['rating'] + low + (high - low) * i / max(1, count - 1)
        left = [p for p in pool if p['id'] not in found]
        pid = puzzles.near([p for p in left if _idea(p) not in ideas], target, rng) or puzzles.near(left, target, rng)
        if pid is None:
            break
        found.append(pid)
        ideas.add(_idea(packs['by_id'][pid]))
    return found


def pick(packs, state, now, first=None, rng=random):
    """A new set as [[id, kind]]. `first` is the puzzle of the day, for the day's first set only.

    Kinds: "day" (everybody's), "again" (missed before), "mine" (from the player's games), "new".
    The new ones keep their climb, with the others between them. The puzzle of the day opens the
    set, or closes it when it is harder than the rest or the player's level is not known yet.
    """
    used = {first}
    again = []
    while len(again) < REVIEWS:
        pid = puzzles.pick_next(packs, state, puzzles.MISSED, used, now=now)
        if pid is None:
            break
        again.append(pid)
        used.add(pid)
    mine = [p['id'] for p in packs['themes'].get(puzzles.MINE, []) if p['id'] not in state['puzzles'] and p['id'] not in used]
    mine = [rng.choice(mine)] if mine else []
    used.update(mine)
    extra = [[pid, 'again'] for pid in again] + [[pid, 'mine'] for pid in mine]
    steps = []
    for i, pid in enumerate(_fresh(packs, state, SIZE - bool(first) - len(extra), used, rng)):
        steps.append([pid, 'new'])
        if i < len(extra):
            steps.append(extra[i])
    if first:
        last = state['rated'] < TRUSTED or packs['by_id'][first]['rating'] > state['rating'] + CLIMB[1]
        steps.insert(len(steps) if last else 0, [first, 'day'])
    return steps


def _results(state, entry):
    """{puzzle id: its first attempt since this set was picked}."""
    found = {}
    for attempt in state['history']:
        if attempt['at'] >= entry['at']:
            found.setdefault(attempt['id'], attempt)
    return found


def _current(state, now):
    """The last set picked today, or None."""
    kept = state.get('today')
    if not isinstance(kept, dict) or kept.get('day') != now.date().isoformat() or not kept.get('sets'):
        return None
    return kept['sets'][-1]


def today(packs, state, now, first=None, number=None, more=False, rng=random):
    """(what the screen shows, whether `state` changed): today's set, picked now if there is none
    yet, or another one when `more` is asked for and the last is done."""
    now = now.astimezone(timezone.utc)
    entry = _current(state, now)
    changed = entry is None or (more and _done(packs, state, entry))
    if changed:
        opening = entry is None
        if opening:
            first = first if first in packs['by_id'] else day_puzzle(packs, now.date())
            state['today'] = {'day': now.date().isoformat(), 'number': number, 'sets': []}
        entry = {'at': now.isoformat(), 'rating': state['rating'],
                 'steps': pick(packs, state, now, first if opening else None, rng)}
        state['today']['sets'].append(entry)
    return view(packs, state, entry), changed


def summary(packs, state, now):
    """How far the player is in today's set, for the home page. Set 0 means it was not opened yet."""
    entry = _current(state, now.astimezone(timezone.utc))
    if entry is None:
        return {'done': 0, 'total': SIZE, 'set': 0}
    seen = view(packs, state, entry)
    return {'done': seen['done'], 'total': len(seen['steps']), 'set': seen['set']}


def _done(packs, state, entry):
    results = _results(state, entry)
    return all(pid in results for pid, _ in entry['steps'] if pid in packs['by_id'])


def finish(packs, state, now):
    """True once per set: when its last step has just been played, even if midnight has passed by then."""
    kept = state.get('today')
    entry = kept['sets'][-1] if isinstance(kept, dict) and kept.get('sets') else None
    if entry is None or entry.get('done') or not entry['steps'] or not _done(packs, state, entry):
        return False
    entry['done'] = now.isoformat()
    return True


def view(packs, state, entry):
    """A set for the screen. `result` is null until a step is played, then "clean" (first try, no
    help), "solved" (with a slip or a hint) or "missed"."""
    results = _results(state, entry)
    steps = []
    for pid, kind in entry['steps']:
        if pid not in packs['by_id']:
            continue  # the packs changed since the set was picked
        attempt = results.get(pid)
        result = attempt and ('missed' if attempt['result'] != 'solved' else 'clean' if attempt['score'] >= 1 else 'solved')
        steps.append({'id': pid, 'kind': kind, 'result': result})
    kept = state['today']
    played = [results[s['id']] for s in steps if s['result']]
    paid = sum(story.XP_PER_PUZZLE for a in played if a['rated'] and a['result'] == 'solved')
    return {'day': kept['day'], 'number': kept.get('number'), 'set': len(kept['sets']), 'steps': steps,
            'done': len(played), 'clean': sum(s['result'] == 'clean' for s in steps),
            'rating': state['rating'], 'gain': sum(a.get('delta', 0) for a in played),
            'xp': paid + (story.XP_PER_SET if entry.get('done') else 0)}
