"""Today's puzzles: .venv/Scripts/python -m unittest tests.test_daily_set -v"""
import json
import random
import tempfile
import unittest
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from torre.learning import daily_set
from torre.learning import puzzles
from torre.learning import story
from tests.test_puzzles import fake, packs_of

NOW = datetime(2026, 12, 28, 9, tzinfo=timezone.utc)
CLEAN = ([], False, False, 40)
MISSED = ([], False, True, 40)


def play(packs, state, pid, how=CLEAN, now=NOW):
    return puzzles.record(packs, state, pid, *how, now)


def ids(view):
    return [step["id"] for step in view["steps"]]


class DailySetTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.packs = puzzles.load_packs(mine=False)

    def setUp(self):
        self.state = puzzles.load_state(Path("does-not-exist.json"))

    def known(self, rating=1500):
        """A player whose rating can be trusted."""
        self.state.update(rating=rating, rated=daily_set.TRUSTED)

    def open(self, now=NOW, **more):
        return daily_set.today(self.packs, self.state, now, rng=random.Random(7), **more)

    def test_a_set_stays_the_same_all_day_and_changes_the_next(self):
        self.known()
        first, picked = self.open()
        self.assertTrue(picked)
        self.assertEqual(len(set(ids(first))), daily_set.SIZE)
        self.state["rating"] = 2200  # an evening of solving does not move the set
        again, picked = daily_set.today(self.packs, self.state, NOW + timedelta(hours=14))
        self.assertFalse(picked)
        self.assertEqual(ids(again), ids(first))
        tomorrow, picked = daily_set.today(self.packs, self.state, NOW + timedelta(days=1))
        self.assertTrue(picked)
        self.assertFalse(set(ids(tomorrow)) & set(ids(first)))

    def test_the_day_is_counted_in_utc(self):
        caracas = timezone(timedelta(hours=-4))
        self.open(datetime(2026, 12, 27, 21, tzinfo=caracas))  # 01:00 UTC on the 28th
        self.assertEqual(self.state["today"]["day"], "2026-12-28")

    def test_the_new_puzzles_climb_from_below_the_rating_to_above_it(self):
        self.known(1500)
        view, _ = self.open()
        ratings = [self.packs["by_id"][s["id"]]["rating"] for s in view["steps"] if s["kind"] == "new"]
        self.assertEqual(len(ratings), 7)
        self.assertLessEqual(ratings[0], 1350)
        self.assertGreaterEqual(ratings[-1], 1600)
        self.assertTrue(all(later > earlier - 200 for earlier, later in zip(ratings, ratings[1:])), ratings)

    def test_a_first_set_starts_easy_and_ends_with_the_puzzle_of_the_day(self):
        view, _ = self.open()
        self.assertEqual([s["kind"] for s in view["steps"]], ["new"] * 7 + ["day"])
        self.assertLessEqual(self.packs["by_id"][view["steps"][0]["id"]]["rating"], 700)

    def test_the_site_names_the_puzzle_of_the_day(self):
        self.known(1500)
        view, _ = self.open(first="00Uo9", number=79)  # rated 1198: a gentle start
        self.assertEqual((view["steps"][0]["id"], view["steps"][0]["kind"], view["number"]), ("00Uo9", "day", 79))
        self.known(900)
        self.state.pop("today")
        view, _ = self.open(first="00Uo9", number=79)  # well above this player: kept for the end
        self.assertEqual((view["steps"][-1]["id"], view["steps"][-1]["kind"]), ("00Uo9", "day"))
        self.state.pop("today")
        view, _ = self.open(first="gone", number=79)  # an id these packs do not have
        self.assertNotIn("gone", ids(view))
        self.assertIn("day", [s["kind"] for s in view["steps"]])

    def test_without_a_site_the_puzzle_of_the_day_takes_long_to_come_back(self):
        days = [daily_set.day_puzzle(self.packs, date(2026, 12, 28) + timedelta(days=i)) for i in range(60)]
        self.assertEqual(len(set(days)), 60)
        self.assertEqual(days[0], daily_set.day_puzzle(self.packs, date(2026, 12, 28)))
        low, high = daily_set.DAY_RATING
        self.assertTrue(all(low <= self.packs["by_id"][pid]["rating"] <= high for pid in days))

    def test_missed_puzzles_come_back_two_at_a_time(self):
        self.known()
        missed = [p["id"] for p in self.packs["themes"]["fork"][:3]]
        for i, pid in enumerate(missed):
            play(self.packs, self.state, pid, MISSED, NOW - timedelta(days=3, minutes=-i))
        view, _ = self.open()
        self.assertEqual([s["id"] for s in view["steps"] if s["kind"] == "again"], missed[:2])
        self.assertEqual(len(set(ids(view))), daily_set.SIZE)
        self.assertNotIn(missed[2], ids(view))

    def test_steps_show_how_they_went(self):
        self.known()
        view, _ = self.open()
        self.assertEqual({s["result"] for s in view["steps"]}, {None})
        a, b, c = ids(view)[:3]
        later = NOW + timedelta(minutes=5)
        gain = (play(self.packs, self.state, a, CLEAN, later)["delta"]
                + play(self.packs, self.state, b, (["Qd2"], False, False, 40), later)["delta"]
                + play(self.packs, self.state, c, MISSED, later)["delta"])
        play(self.packs, self.state, c, CLEAN, later)  # a second try does not rewrite the first
        view, picked = daily_set.today(self.packs, self.state, later)
        self.assertFalse(picked)
        self.assertEqual([s["result"] for s in view["steps"]][:4], ["clean", "solved", "missed", None])
        self.assertEqual((view["done"], view["clean"], view["gain"], view["rating"]), (3, 1, gain, self.state["rating"]))

    def test_an_attempt_before_the_set_does_not_count(self):
        self.known()
        play(self.packs, self.state, "00Uo9", CLEAN, NOW - timedelta(minutes=1))
        view, _ = self.open(first="00Uo9")
        self.assertIsNone(view["steps"][0]["result"])

    def test_another_set_only_after_this_one_is_done(self):
        self.known()
        view, _ = self.open(first="00Uo9", number=79)
        same, picked = daily_set.today(self.packs, self.state, NOW, more=True)
        self.assertFalse(picked)
        self.assertEqual(ids(same), ids(view))
        finished = []
        for i, pid in enumerate(ids(view), 1):
            now = NOW + timedelta(minutes=i)
            play(self.packs, self.state, pid, CLEAN, now)
            finished.append(daily_set.finish(self.packs, self.state, now))
        self.assertEqual(finished, [False] * 7 + [True])
        self.assertFalse(daily_set.finish(self.packs, self.state, NOW + timedelta(minutes=9)))  # paid once
        more, picked = daily_set.today(self.packs, self.state, NOW + timedelta(minutes=10), more=True)
        self.assertTrue(picked)
        self.assertEqual((more["set"], more["number"], more["done"], len(more["steps"])), (2, 79, 0, daily_set.SIZE))
        self.assertFalse(set(ids(more)) & set(ids(view)))
        self.assertNotIn("day", [s["kind"] for s in more["steps"]])
        reloaded, picked = daily_set.today(self.packs, self.state, NOW + timedelta(minutes=11))
        self.assertFalse(picked)
        self.assertEqual(ids(reloaded), ids(more))

    def test_a_set_finished_after_midnight_still_counts(self):
        self.known()
        view, _ = self.open(NOW.replace(hour=23, minute=55))
        for i, pid in enumerate(ids(view), 1):
            now = NOW.replace(hour=23, minute=55) + timedelta(minutes=i)
            play(self.packs, self.state, pid, CLEAN, now)
        self.assertTrue(daily_set.finish(self.packs, self.state, now))

    def test_the_players_own_puzzle_joins_the_set(self):
        self.known()
        packs = {**self.packs, "themes": {**self.packs["themes"]}, "by_id": {**self.packs["by_id"]}}
        own = {**fake("mine1", 1500), "themes": ["mateIn1"]}
        packs["themes"][puzzles.MINE] = [own]
        packs["by_id"]["mine1"] = own
        view, _ = daily_set.today(packs, self.state, NOW, rng=random.Random(7))
        self.assertEqual([s["id"] for s in view["steps"] if s["kind"] == "mine"], ["mine1"])
        self.assertEqual(len(ids(view)), daily_set.SIZE)

    def test_a_player_who_tried_everything_still_gets_a_set(self):
        packs = packs_of(*(fake(f"p{i:02d}", 1000 + 20 * i) for i in range(12)))
        self.known()
        for pid in packs["by_id"]:
            play(packs, self.state, pid, CLEAN, NOW - timedelta(days=40))
        view, _ = daily_set.today(packs, self.state, NOW, rng=random.Random(7))
        self.assertEqual(len(set(ids(view))), daily_set.SIZE)

    def test_few_or_no_puzzles_make_a_short_set(self):
        packs = packs_of(*(fake(f"p{i}", 1200) for i in range(3)))
        view, _ = daily_set.today(packs, self.state, NOW)
        self.assertEqual(len(set(ids(view))), 3)
        none = {"themes": {}, "by_id": {}, "problems": []}
        view, _ = daily_set.today(none, puzzles.load_state(Path("does-not-exist.json")), NOW)
        self.assertEqual((view["steps"], view["done"]), ([], 0))

    def test_a_broken_save_is_picked_again(self):
        for broken in ({"day": "2026-12-28"}, {"day": "2026-12-28", "sets": []}, "2026-12-28", None):
            with self.subTest(kept=broken):
                self.state["today"] = broken
                view, picked = daily_set.today(self.packs, self.state, NOW)
                self.assertTrue(picked)
                self.assertEqual(len(view["steps"]), daily_set.SIZE)


class DailySetServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import threading
        from http.server import ThreadingHTTPServer
        from torre.server import studio
        cls.studio = studio
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), studio.Handler)
        cls.base = f"http://127.0.0.1:{cls.server.server_address[1]}"
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.studio.use_data_dir(Path(tmp.name))

    def call(self, path, body=None):
        from urllib.request import Request, urlopen
        data = None if body is None else json.dumps(body).encode()
        request = Request(self.base + path, data, {"Content-Type": "application/json", "X-Chess-Studio": "1"})
        with urlopen(request) as response:
            return json.loads(response.read())

    def test_playing_the_whole_set_pays_a_bonus_and_opens_another(self):
        self.assertEqual(self.call("/api/puzzles")["today"], {"done": 0, "total": 8, "set": 0})
        today = "/api/puzzles/today?first=00Uo9&number=79"
        view = self.call(today)
        self.assertEqual((view["set"], view["number"], view["done"], len(view["steps"])), (1, 79, 0, 8))
        self.assertEqual(ids(self.call(today)), ids(view))
        self.assertEqual(ids(self.call(today, {})), ids(view))  # not done yet: no other set
        xp = self.call("/api/profile")["xp"]
        played = [self.call("/api/puzzles/attempt", {"id": pid, "misses": [], "hint": False, "revealed": False, "seconds": 50})
                  for pid in ids(view)]
        self.assertEqual([a["set_done"] for a in played], [False] * 7 + [True])
        self.assertEqual([a["xp"] for a in played], [story.XP_PER_PUZZLE] * 7 + [story.XP_PER_PUZZLE + story.XP_PER_SET])
        self.assertEqual(self.call(today)["xp"], sum(a["xp"] for a in played))
        self.assertEqual(self.call("/api/profile")["xp"], xp + 8 * story.XP_PER_PUZZLE + story.XP_PER_SET)
        self.assertEqual([s["result"] for s in self.call(today)["steps"]], ["clean"] * 8)
        self.assertEqual(self.call("/api/puzzles")["today"], {"done": 8, "total": 8, "set": 1})
        more = self.call(today, {})
        self.assertEqual((more["set"], more["done"]), (2, 0))
        self.assertFalse(set(ids(more)) & set(ids(view)))
        self.assertEqual(self.call("/api/puzzles")["today"], {"done": 0, "total": 8, "set": 2})

    def test_a_strange_number_is_left_out(self):
        self.assertEqual(len(self.call("/api/puzzles/today?number=soon")["steps"]), 8)


if __name__ == "__main__":
    unittest.main()
