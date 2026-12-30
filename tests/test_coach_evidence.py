"""What the Coach page shows of a weakness: .venv/Scripts/python -m unittest tests.test_coach_evidence -v"""
import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

from torre import translations
from torre.coaching import coach_focus, coach_home, coach_lessons
from torre.learning import drills
from torre.voice import narrate
from tests.test_findings import analysis, bot_game

NOW = datetime(2026, 9, 10, 12, tzinfo=timezone.utc)
SKILL = 'mate-in-one'  # 3...Nf6 in the bot games lets White mate


class EvidenceTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.data = Path(folder.name)

    def save(self, *games):
        for name, rows in (('played.jsonl', games), ('analysis.jsonl', [analysis(g) for g in games])):
            (self.data / name).write_text(''.join(json.dumps(row) + '\n' for row in rows), encoding='utf-8')

    def focus(self, now=NOW, lang='en'):
        return coach_home.home(self.data, lang, now)['focus'][0]

    def test_the_games_the_slips_and_the_newest_moments(self):
        self.save(*[bot_game(day) for day in (1, 2, 3)], bot_game(4, 'white'), *[bot_game(day) for day in (5, 6, 7, 8)])
        top = self.focus()
        self.assertEqual(top['skill'], SKILL)
        self.assertEqual([(game['game'], game['ok']) for game in top['history'][2:5]], [('game-3', False), ('game-4', True), ('game-5', False)])
        self.assertEqual(top['slips'], {'total': 7, 'solved': 0})
        self.assertEqual([moment['game'] for moment in top['moments']], [f'game-{day}' for day in (8, 7, 6, 5, 3, 2, 1)])
        moment = top['moments'][0]
        self.assertEqual((moment['kind'], moment['number'], moment['san'], moment['move'], moment['reply'], moment['reply_san'], moment['bot']),
                         ('allowed', 3, 'Nf6', 'g8f6', 'h5f7', 'Qxf7#', '01-2'))
        self.assertGreater(moment['before'], moment['after'])
        self.assertEqual(moment['line'], 'This move allowed checkmate in one.')
        self.assertNotIn('best', moment)

    def test_a_position_answered_well_counts_as_solved(self):
        self.save(bot_game(5), bot_game(6))
        state = drills.load_state(self.data / 'drills.json')
        drills.review(state, 'game-6:6', True, NOW)
        drills.save_state(self.data / 'drills.json', state)
        top = self.focus()
        self.assertEqual(top['slips'], {'total': 2, 'solved': 1})
        self.assertEqual([(m['game'], m['solved']) for m in top['moments']], [('game-6', True), ('game-5', False)])

    def test_games_since_the_start_split_into_watched_and_alone(self):
        self.save(bot_game(8))
        self.assertEqual((self.focus()['watched'], self.focus()['alone']), (False, {'games': 0, 'clean': 0}))
        clean = {**bot_game(12), 'moves': ['e2e4', 'e7e5'], 'result': '1/2-1/2'}
        games = [bot_game(8), bot_game(11, coached=True), clean, bot_game(13)]
        self.save(*games)
        rows = [analysis(game) if game is not clean else {**analysis(game), 'evals': [[30, None]] * 3, 'worst_moves': [], 'moves': []} for game in games]
        (self.data / 'analysis.jsonl').write_text(''.join(json.dumps(row) + '\n' for row in rows), encoding='utf-8')
        top = self.focus(NOW + timedelta(days=4))
        self.assertTrue(top['watched'])
        self.assertEqual(top['alone'], {'games': 2, 'clean': 1})

    def test_a_skill_games_cannot_show_claims_nothing_about_them(self):
        self.save(bot_game(8))
        coach_home.home(self.data, 'en', NOW)
        coach_home.act(self.data, {'action': 'choose', 'skill': 'pin'}, NOW)
        top = self.focus()
        self.assertEqual((top['skill'], top['history'], top['moments'], top['alone']), ('pin', [], [], None))

    def test_choosing_a_weakness_puts_it_first_and_keeps_its_start(self):
        self.save(bot_game(8))
        before = coach_home.home(self.data, 'en', NOW)['focus']
        other = before[-1]
        coach_home.act(self.data, {'action': 'choose', 'skill': other['skill']}, NOW + timedelta(days=1))
        after = coach_home.home(self.data, 'en', NOW + timedelta(days=1))['focus']
        self.assertEqual([row['skill'] for row in after], [other['skill'], *(r['skill'] for r in before if r is not other)])
        self.assertEqual(after[0]['since'], other['since'])
        coach_home.act(self.data, {'action': 'choose', 'skill': 'promotion'}, NOW + timedelta(days=2))
        again = coach_home.home(self.data, 'en', NOW + timedelta(days=2))['focus']
        self.assertEqual((again[0]['skill'], again[0]['since'], len(again)), ('promotion', '2026-09-12', coach_focus.SLOTS))

    def test_rooky_says_the_news_and_the_idea_in_recorded_lines(self):
        self.save(bot_game(8), bot_game(9))
        lines = coach_lessons.Lines('en')
        idea = lines.skill(SKILL, 'idea')
        self.assertEqual(coach_home.home(self.data, 'en', NOW)['says'], [idea])
        self.assertEqual(coach_home.home(self.data, 'en', NOW + timedelta(days=30))['says'], [idea])
        week = {'ok': 0, 'missed': 0, 'games_missed': 0}
        focus = [{'skill': SKILL, 'goal': {'count': 6, 'pct': 75}, 'fresh': {'count': 5, 'ok': 4, 'pct': 80}, 'week': week}]
        fresh = [{**focus[0], 'fresh': {'count': 1}}]
        self.assertEqual(coach_lessons.says(lines, [{**fresh[0], 'week': {**week, 'games_missed': 4}}], [], True, played=True), [idea])
        self.assertEqual(coach_lessons.says(lines, fresh, [], True, played=True), [lines.t('briefing.cleanWeek'), idea])
        self.assertEqual(coach_lessons.says(lines, [{**fresh[0], 'skill': 'pin'}], [], True, played=True), [lines.skill('pin', 'idea')])
        done = [{'kind': 'graduated', 'skill': 'fork'}]
        for lang in translations.LANGS:
            with self.subTest(lang=lang):
                lines, recorded = coach_lessons.Lines(lang), set(narrate.all_lines(lang))
                said = [coach_lessons.says(lines, [], [], False), coach_lessons.says(lines, focus, [], True),
                        coach_lessons.says(lines, focus, done, True), coach_lessons.says(lines, fresh, [], True, played=True)]
                self.assertEqual([line for two in said for line in two if line not in recorded], [])
                self.assertEqual({len(two) for two in said}, {2})
        self.assertEqual(coach_lessons.says(coach_lessons.Lines('en'), focus, [], True)[1], coach_lessons.Lines('en').t('briefing.almost'))


if __name__ == '__main__':
    unittest.main()
