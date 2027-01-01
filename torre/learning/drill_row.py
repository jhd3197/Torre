"""The row of positions on the Mistakes page: what is asked now, and how each one went.

A row has five positions. The day's own row mixes reviews that are due with new positions (drills.queue). A run
about one weakness or one part of the game has a row of its own: the positions still to fix, whatever the
schedule says. Whoever wants more gets a further row. No position is asked in two rows of one day.

A position missed once is asked again after the others. Found then, it is 'fixed'; missed again, it waits for
another day. A row is written down with its first answer, so it is the same on every visit of the day:

    state["rows"] = {"day": "2026-12-29", "seen": [id], "runs": {name: {"ids": [id], "done": {id: status}, "xp": 10}}}
"""
from torre.learning import drills

SIZE = 5
REVIEWS = 2  # of the five, while there are new positions, so no day repeats the one before
RIGHT, MISSED, FIXED, LATER = "right", "missed", "fixed", "later"
SCHEDULED = ("", "lessons")  # these follow the schedule; every other name is a run


def _today(state, now):
    rows = state.get("rows") or {}
    day = now.date().isoformat()
    return rows if rows.get("day") == day else {"day": day, "seen": [], "runs": {}}


def _pick(deck, state, now, name, further=False):
    seen = set(_today(state, now)["seen"])
    if name not in SCHEDULED:
        return [cid for cid in deck if cid not in seen and not drills.solved(state["cards"].get(cid))][:SIZE]
    info = drills.queue(deck, state, now, len(deck) if further else drills.NEW_PER_DAY)
    due = [cid for cid in info["_queue"][:info["due"]] if cid not in seen]
    new = [cid for cid in info["_queue"][info["due"]:] if cid not in seen]
    reviews = due[:max(REVIEWS, SIZE - len(new))]
    return reviews + new[:SIZE - len(reviews)]


def load(deck, state, now, name=""):
    """The row called `name` as it stands today, or a fresh one."""
    row = _today(state, now)["runs"].get(name) or {"ids": _pick(deck, state, now, name), "done": {}, "xp": 0}
    return {**row, "ids": [cid for cid in row["ids"] if cid in deck]}


def _keep(state, now, name, row, seen=()):
    rows = _today(state, now)
    state["rows"] = {**rows, "seen": [*rows["seen"], *seen], "runs": {**rows["runs"], name: row}}


def current(row):
    """The position to ask now: the first without an answer, then the first missed once. None at the end."""
    waiting = [cid for cid in row["ids"] if cid not in row["done"]]
    again = [cid for cid in row["ids"] if row["done"].get(cid) == MISSED]
    return next(iter(waiting + again), None)


def mark(state, now, name, row, card_id, correct, xp=0):
    """Write an answer into the row. One given twice, or to a position outside it, changes nothing."""
    before = row["done"].get(card_id)
    if card_id not in row["ids"] or before not in (None, MISSED):
        return row
    status = (RIGHT if correct else MISSED) if before is None else FIXED if correct else LATER
    row = {**row, "done": {**row["done"], card_id: status}, "xp": row["xp"] + xp}
    _keep(state, now, name, row, [card_id] if before is None else [])
    return row


def waiting(deck, state, now, name=""):
    """How many positions a further row would have today."""
    return len(_pick(deck, state, now, name, further=True))


def further(deck, state, now, name=""):
    """Start the next row of the day and return it. An empty one means there is nothing left for today."""
    row = {"ids": _pick(deck, state, now, name, further=True), "done": {}, "xp": 0}
    if row["ids"]:
        _keep(state, now, name, row)
    return row
