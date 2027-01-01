"""The Arena's recorded matches: the tool that makes them, and the matches that ship with Torre."""
import contextlib
import io
import json
import re
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import chess
import chess.engine

from torre.games import arena, impossible
from torre.tools import arena_shows

FOOLS_MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4']


def quiet(*argv):
    """Run a command of the tool; (what it returned, what it printed)."""
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        code = arena_shows.main([str(a) for a in argv])
    return code, out.getvalue()


class Judge:
    """A stand-in for Stockfish: each position has the score it was given (White's view), and the best
    move is always the first legal one."""
    id = {'name': 'Stockfish 18'}

    def __init__(self, *scores):
        self.scores = list(scores)

    def analyse(self, board, limit, multipv):
        score = self.scores[len(board.move_stack)]
        value = chess.engine.Mate(score) if isinstance(score, str) and (score := int(score[1:])) else chess.engine.Cp(score)
        return [{'score': chess.engine.PovScore(value, chess.WHITE), 'pv': [next(iter(board.legal_moves))]}]


def saved_match(moves, match_id='a1', result='0-1', termination='checkmate', white=0, notes=None, **extra):
    """One line of arena.jsonl: a language model against Stockfish."""
    return {
        'id': match_id, 'date': '2026-12-29 12:00', 'settings': {'games': 1, 'movetime': 0.1},
        'players': [
            {'name': 'Llama 3.1 8B', 'engineId': None, 'elo': None, 'engine': 'ollama/llama3.1:8b', 'version': '8.0B Q4_K_M 46e0c10c039e',
             'ai': {'model': 'ollama/llama3.1:8b', 'level': 0, 'effort': None, 'answers': 'free', 'tries': 3, 'fallback': 'random'}},
            {'name': 'Stockfish', 'engineId': 'stockfish', 'elo': None, 'engine': 'Stockfish', 'version': 'Stockfish 18'},
        ],
        'games': [{'number': 1, 'white': white, 'result': result, 'termination': termination, 'plies': len(moves), 'moves': moves, 'ai': notes or [None] * len(moves)}],
        **extra,
    }


class RecordTests(unittest.TestCase):
    def test_a_player_is_written_as_a_model_or_as_an_engine_with_its_rating(self):
        self.assertEqual(arena_shows.player('stockfish'), {'engineId': 'stockfish'})
        self.assertEqual(arena_shows.player('stockfish:1500'), {'engineId': 'stockfish', 'elo': 1500})
        self.assertEqual(arena_shows.player('ollama/llama3.1:8b', name='Llama 3.1 8B', tokens=900),
                         {'ai': {'model': 'ollama/llama3.1:8b', 'level': 0, 'answers': 'free', 'effort': None, 'name': 'Llama 3.1 8B', 'maxTokens': 900}})

    def test_a_model_that_costs_money_does_not_play_without_a_limit(self):
        with tempfile.TemporaryDirectory() as folder, mock.patch.object(arena, 'ArenaJob') as job:
            with self.assertRaisesRegex(SystemExit, 'openai/gpt-6-astra cost money.*--cap'):
                quiet('record', '--data', folder, '--white', 'openai/gpt-6-astra', '--black', 'stockfish')
            job.assert_not_called()
        self.assertEqual(arena_shows.paid([arena_shows.player(name) for name in ('ollama/llama3.1:8b', 'lmstudio/any', 'stockfish')]), [])

    def test_a_game_needs_two_players_or_one_to_go_on_with(self):
        with self.assertRaisesRegex(SystemExit, '--white and --black'):
            quiet('record', '--data', 'nowhere', '--white', 'stockfish')
        with tempfile.TemporaryDirectory() as folder, self.assertRaisesRegex(SystemExit, 'No match zz'):
            quiet('record', '--data', folder, '--continue', 'zz')

    def test_a_game_is_played_and_kept_and_goes_on_from_where_it_stopped(self):
        """With the Arena's own code and two players that cost nothing: they play the moves they are given."""
        line = {'moves': list(FOOLS_MATE)}

        class Puppet:
            name = 'Puppet'

            def describe(self):
                return {'name': 'Puppet', 'engineId': 'stockfish', 'elo': None, 'engine': 'Puppet', 'rating': None}

            prepare = version = lambda self, *args: None

            @contextlib.contextmanager
            def process(self):
                yield None

            def choose(self, process, board, movetime, rng):
                if len(board.move_stack) == line.get('stop'):
                    raise RuntimeError('no more moves')
                return chess.Move.from_uci(line['moves'][len(board.move_stack)]), {'ai': {'reason': 'A move.', 'cost': 0.0, 'seconds': 0.1}}

        with tempfile.TemporaryDirectory() as folder, mock.patch.object(arena, 'make_player', lambda spec, data_dir=None: Puppet()), \
                mock.patch.object(arena.engines, 'installed', return_value=False):
            line['stop'] = 2
            with self.assertLogs(arena.log, 'ERROR'):
                code, out = quiet('record', '--data', folder, '--white', 'stockfish', '--black', 'stockfish')
            first = json.loads(Path(folder, 'arena.jsonl').read_text(encoding='utf-8').splitlines()[0])
            self.assertEqual((code, first['games'][0]['moves'], first['games'][0]['result']), (0, FOOLS_MATE[:2], '*'))
            self.assertIn('no more moves', out)
            line.pop('stop')
            code, out = quiet('record', '--data', folder, '--continue', first['id'])
            second = json.loads(Path(folder, 'arena.jsonl').read_text(encoding='utf-8').splitlines()[1])
        self.assertEqual((second['games'][0]['moves'], second['games'][0]['result'], second['settings']['startMoves']), (FOOLS_MATE, '0-1', FOOLS_MATE[:2]))
        self.assertIn('0-1 checkmate, 4 plies', out)

    def test_a_model_that_thinks_forever_is_made_to_answer(self):
        try:
            from prompture.drivers.ollama_driver import OllamaDriver
        except ImportError:
            self.skipTest('needs Prompture')
        chat = [{'role': 'system', 'content': 'Rules.'}, {'role': 'user', 'content': 'Your move?'}]
        reply = {'text': 'e4', 'meta': {'completion_tokens': 1800, 'total_tokens': 2500, 'raw_response': {'message': {'content': '', 'thinking': 'Center is good, so\n'}}}}
        with mock.patch('requests.head'), mock.patch.object(OllamaDriver, 'generate_messages', return_value=reply) as asked, \
                mock.patch.object(arena_shows, 'ollama', return_value={'response': '{"move": "e4"}', 'eval_count': 12}) as again:
            done = arena_shows.hurried('ollama/deepseek-r1:8b', 1800).generate_messages(chat, {'json_schema': {'type': 'object'}, 'max_tokens': 32000})
            self.assertEqual(asked.call_args.args[1]['max_tokens'], 1800)
            self.assertEqual((done['text'], done['meta']['completion_tokens'], done['meta']['total_tokens']), ('{"move": "e4"}', 1812, 2512))
            # It goes on from its own thinking, which is closed for it, and answers in the shape it was asked for.
            body = again.call_args.args[1]
            self.assertEqual(body['prompt'], 'Rules.<｜User｜>Your move?<｜Assistant｜><think>\nCenter is good, so\n</think>\n\n')
            self.assertEqual((body['model'], body['format']), ('deepseek-r1:8b', {'type': 'object'}))
            # An answer that came in time is left as it is.
            again.reset_mock()
            reply['meta']['raw_response']['message']['content'] = '{"move": "d4"}'
            arena_shows.hurried('ollama/deepseek-r1:8b', 1800).generate_messages(chat, {})
            again.assert_not_called()


class PackTests(unittest.TestCase):
    def test_the_show_holds_the_game_as_it_was_played(self):
        tried = [{'move': 'Qh5', 'why': 'blocked', 'piece': 'queen', 'to': 'h5', 'from': 'd1'}]
        notes = [{'reason': 'I open the\n f-file.', 'seconds': 4.26}, None, {'reason': 'A bold push.', 'seconds': 6, 'impossible': tried, 'rescued': True}, None]
        show = arena_shows.packed([saved_match(FOOLS_MATE, notes=notes)], 'fool', Judge(20, -90, -80, 'm-1'))
        self.assertEqual((show['slug'], show['date'], show['ids'], show['result'], show['end']), ('fool', '2026-12-29', ['a1'], '0-1', 'checkmate'))
        self.assertEqual((show['uci'], show['san']), ('f2f3 e7e5 g2g4 d8h4', 'f3 e5 g4 Qh4#'))
        self.assertEqual(show['evals'], [20, -90, -80, 'm-1', -3000])
        self.assertEqual((show['seconds'], show['says']), ([4.3, None, 6, None], {'1': 'I open the f-file.', '3': 'A bold push.'}))
        self.assertEqual((show['impossible'], show['random']), ({'3': tried}, [3]))
        self.assertEqual((show['tries'], show['fallback'], show['judge']), (3, 'random', 'Stockfish 18'))
        self.assertEqual(show['grades']['3'], 'blunder')
        self.assertEqual(show['best']['3'], chess.Board('rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2').san(chess.Move.from_uci('g1h3')))
        self.assertEqual(show['moments'][-1], [4, 'mate'])
        self.assertEqual(show['players'], [
            {'name': 'Llama 3.1 8B', 'model': 'ollama/llama3.1:8b', 'help': 0, 'effort': None, 'answers': 'free', 'build': '8.0B Q4_K_M 46e0c10c039e'},
            {'name': 'Stockfish', 'engine': 'stockfish', 'version': 'Stockfish 18', 'elo': None, 'movetime': 0.1}])
        self.assertEqual(arena_shows.card(show), {
            'slug': 'fool', 'date': '2026-12-29', 'players': show['players'], 'result': '0-1', 'end': 'checkmate', 'plies': 4, 'impossible': [1, 0], 'random': [1, 0]})

    def test_white_stands_first_whoever_was_asked_first(self):
        show = arena_shows.packed([saved_match(FOOLS_MATE, white=1)], 'fool', Judge(20, -90, -80, 'm-1'))
        self.assertEqual([p['name'] for p in show['players']], ['Stockfish', 'Llama 3.1 8B'])

    def test_a_continued_game_keeps_what_was_said_in_every_part(self):
        said = [{'reason': 'One.'}, {'reason': 'Two.'}]
        first = saved_match(FOOLS_MATE[:2], 'a1', '*', 'stopped', notes=said)
        second = saved_match(FOOLS_MATE, 'b2', notes=[None, None, {'reason': 'Three.'}, None])
        show = arena_shows.packed([first, second], 'fool', Judge(20, -90, -80, 'm-1'))
        self.assertEqual((show['ids'], show['says']), (['a1', 'b2'], {'1': 'One.', '2': 'Two.', '3': 'Three.'}))
        with self.assertRaisesRegex(SystemExit, 'c3 is not a part of b2'):
            arena_shows.merged_notes([saved_match(['e2e4'], 'c3', '*', 'stopped'), second])

    def test_a_game_that_was_never_finished_is_not_shown(self):
        with self.assertRaisesRegex(SystemExit, 'never finished'):
            arena_shows.packed([saved_match(FOOLS_MATE[:2], result='*', termination='stopped')], 'fool', Judge(20, -90, -80))

    def test_long_reasons_are_cut_at_a_sentence_or_a_word(self):
        self.assertEqual(arena_shows.short('  Good \n move. '), 'Good move.')
        self.assertEqual(arena_shows.short('I take the center now. Then the king is safe behind it.', 40), 'I take the center now…')
        self.assertEqual(arena_shows.short('Developing pieces quickly, naturally', 28), 'Developing pieces quickly…')

    def test_the_moments_are_the_rare_ones_first_and_never_two_side_by_side(self):
        moves = ['a2a3'] * 12
        moves[5], moves[7] = 'b7b8n', 'c7c8q'
        verdicts = [{'cp': 0, 'mate': None}] * 13
        verdicts[4:] = [{'cp': -900, 'mate': None}] * 9     # White's third move throws everything away
        notes = [None] * 12
        notes[8], notes[9] = {'rescued': True}, {'impossible': [{}, {}]}
        verdicts[3] = {'cp': -900, 'mate': None}
        found = arena_shows.moments(moves, verdicts, [None] * 12, notes, '0-1')
        self.assertEqual(found, [[3, 'blunder'], [6, 'promotion'], [9, 'random'], [12, 'mate']])
        self.assertEqual(arena_shows.moments(moves, verdicts, [None] * 12, notes, '1/2-1/2')[-1], [12, 'draw'])
        many = arena_shows.moments(['a2a3'] * 60, [{'cp': 0, 'mate': None}] * 61, [None] * 60, [{'rescued': True}] * 60, '1-0')
        self.assertEqual(len(many), arena_shows.MOMENTS)

    def test_the_list_keeps_its_order_and_a_new_match_goes_last(self):
        with tempfile.TemporaryDirectory() as folder:
            for slug in ('a', 'b', 'c'):
                show = arena_shows.packed([saved_match(FOOLS_MATE)], slug, Judge(20, -90, -80, 'm-1'))
                Path(folder, f'{slug}.json').write_text(json.dumps(show), encoding='utf-8')
            Path(folder, 'index.json').write_text(json.dumps([{'slug': 'c'}, {'slug': 'gone'}, {'slug': 'a'}]), encoding='utf-8')
            arena_shows.write_index(folder)
            self.assertEqual([entry['slug'] for entry in json.loads(Path(folder, 'index.json').read_text(encoding='utf-8'))], ['c', 'a', 'b'])


class PriceTests(unittest.TestCase):
    def test_a_match_costs_each_side_its_tokens(self):
        with mock.patch.object(arena_shows, 'rate', return_value=(2.0, 10.0)) as rate:
            self.assertAlmostEqual(arena_shows.estimate('openai/any', 40, 1000, 2000), 40 * (0.002 + 0.02))
            code, out = quiet('price', '--white', 'openai/any', '--black', 'stockfish', '--moves', 40, '--input', 1000, '--output', 2000)
            self.assertEqual(code, 0)
            self.assertIn('White: openai/any, $2.0 in and $10.0 out per million tokens: $0.88 for 40 moves', out)
            self.assertIn('Black: stockfish costs nothing', out)
            self.assertIn('One match: about $0.88', out)
            rate.return_value = None
            code, out = quiet('price', '--white', 'openai/unheard-of', '--black', 'ollama/llama3.1:8b', '--input', 1, '--output', 1)
            self.assertEqual((code, out.strip()), (1, 'White: openai/unheard-of has no price in the list'))


class ShippedMatches(unittest.TestCase):
    """The matches on the page are real games: each move is legal, and each number belongs to it."""

    def test_every_match_is_a_whole_legal_game_that_ends_as_it_says(self):
        index = json.loads((arena_shows.SHOWS / 'index.json').read_text(encoding='utf-8'))
        files = {file.stem for file in arena_shows.SHOWS.glob('*.json')} - {'index'}
        self.assertEqual({entry['slug'] for entry in index}, files)
        for entry in index:
            show = json.loads((arena_shows.SHOWS / f"{entry['slug']}.json").read_text(encoding='utf-8'))
            with self.subTest(show['slug']):
                self.assertEqual(entry, arena_shows.card(show))
                self.assertRegex(show['date'], r'^2026-\d\d-\d\d$')
                board, uci, san = chess.Board(), show['uci'].split(), show['san'].split()
                self.assertEqual((len(san), len(show['evals']), len(show['seconds'])), (len(uci), len(uci) + 1, len(uci)))
                for ply, (move, name) in enumerate(zip(uci, san), 1):
                    # What it tried first could not be played there, for the reason that is given.
                    for tried in show['impossible'].get(str(ply), []):
                        self.assertEqual(impossible.explain(board, tried['move']), tried, f'before move {ply}')
                    self.assertEqual(board.san(chess.Move.from_uci(move)), name)
                    if best := show['best'].get(str(ply)):
                        self.assertNotEqual(board.parse_san(best).uci(), move)
                    board.push_uci(move)
                outcome = board.outcome(claim_draw=True)
                self.assertEqual((outcome.result(), re.sub('_', ' ', outcome.termination.name.lower())), (show['result'], show['end']))
                for player in show['players']:
                    self.assertTrue(player.get('model') or re.search(r'\d', player['version']), player)


if __name__ == '__main__':
    unittest.main()
