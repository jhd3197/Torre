"""PGN and JDM must share the same scoresheets and the same import safeguards."""
import base64
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import chess.pgn

from torre import jsonio
from torre.games import importer, jdm, jdm_portable
from torre.server import api_games, appdata, studio


PGN = '''[Event "Club"]
[Site "https://www.chess.com/game/live/123456"]
[Date "2026.07.01"]
[White "María"]
[Black "Bob"]
[Result "0-1"]

1. f3 { [%clk 0:09:45] } e5 2. g4 Qh4# 0-1
'''


def archive(data):
    return {'name': 'club.jdm', 'jdm': base64.b64encode(data).decode('ascii')}


class JdmApiTests(unittest.TestCase):
    def setUp(self):
        self.folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.path = self.folder / 'games.jsonl'
        self.enterContext(patch.object(appdata, 'DATA_DIR', self.folder))
        self.job = self.enterContext(patch.object(api_games, 'IMPORT_JOB', importer.ImportJob()))
        self.analyze = self.enterContext(patch.object(api_games, 'auto_analyze'))
        self.addCleanup(jsonio.forget)

    def request(self, path, payload=None, *, status=200, lang='en'):
        handler = object.__new__(studio.Handler)
        handler.path = path
        body = json.dumps(payload).encode() if payload is not None else b''
        handler.headers = {'Host': '127.0.0.1:1886', 'Content-Type': 'application/json', 'X-Chess-Studio': '1',
                           'Content-Length': str(len(body)), 'X-Lang': lang}
        handler.rfile, handler.wfile = io.BytesIO(body), io.BytesIO()
        codes, headers = [], {}
        handler.send_response = codes.append
        handler.send_header = headers.__setitem__
        handler.end_headers = lambda: None
        if payload is None:
            handler.do_GET()
        else:
            handler.do_POST()
        data = handler.wfile.getvalue()
        self.assertEqual(codes, [status], data[:256])
        if headers['Content-Type'].startswith('application/json'):
            return json.loads(data)
        self.assertEqual(int(headers['Content-Length']), len(data))
        self.assertEqual(headers['Cache-Control'], 'no-store')
        return headers, data

    def test_mixed_files_choose_alias_preview_save_and_reimport(self):
        second = PGN.replace('123456', '222').replace('Bob', 'Ann')
        third = PGN.replace('123456', '333').replace('Bob', 'Chris')
        data = jdm_portable.pack_files({'one.pgn': PGN.encode(), 'two.pgn': second.encode()})
        files = [archive(data), {'name': 'three.pgn', 'text': third}]
        choose = self.request('/api/import/files', {'files': files})
        self.assertEqual(choose['phase'], 'choose')
        self.assertEqual(choose['players'][0], {'name': 'María', 'games': 3})
        ready = self.request('/api/import/files', {'files': files, 'me': 'María'})
        self.assertEqual(ready['phase'], 'ready')
        self.assertFalse(self.path.exists())
        self.assertEqual(len(ready['games']), 3)
        self.assertFalse(ready['failed'])
        self.analyze.assert_not_called()
        done = self.request('/api/import/commit', {'ids': ['123456', '333']})
        self.assertEqual(done['added'], 2)
        self.analyze.assert_called_once()
        before = self.path.read_bytes()
        headers, pgn = self.request('/api/library/export.pgn')
        self.assertIn('filename="games.pgn"', headers['Content-Disposition'])
        self.assertIn('María'.encode(), pgn)
        self.assertIn(b'[%clk 0:09:45]', pgn)
        self.assertNotIn(b'Ann', pgn)
        self.assertEqual(pgn.count(b'[Event '), 2)
        headers, data = self.request('/api/library/export.jdm')
        self.assertEqual(headers['Content-Type'], 'application/x-chess-jdm')
        self.assertEqual(headers['X-Torre-Pgn-Bytes'], str(len(pgn)))
        self.assertIn('filename="games.jdm"', headers['Content-Disposition'])
        self.assertEqual(jdm.read_archive(data), {'games.pgn': pgn})
        preview = self.request('/api/import/files', {'files': [archive(data)]})
        self.assertEqual([game['exists'] for game in preview['games']], [True, True])
        done = self.request('/api/import/commit', {'ids': ['123456', '333']})
        self.assertEqual((done['added'], done['duplicates']), (0, 2))
        self.assertEqual(self.path.read_bytes(), before)

    def test_one_game_preserves_the_same_annotations_as_pgn(self):
        self.path.write_text(json.dumps({'id': '7', 'pgn': PGN}), encoding='utf-8')
        analysis = {'id': '7', 'evals': [[cp, None] for cp in (0, -20, -10, -80, -120)]}
        (self.folder / 'analysis.jsonl').write_text(json.dumps(analysis), encoding='utf-8')
        _, pgn = self.request('/api/games/7/pgn')
        headers, data = self.request('/api/games/7/jdm')
        self.assertTrue(headers['Content-Disposition'].endswith('.jdm"'))
        self.assertEqual(list(jdm.read_archive(data).values()), [pgn])
        self.assertIn(b'[%eval ', pgn)
        self.assertIn(b'[%clk ', pgn)
        _, library = self.request('/api/library/export.pgn')
        self.assertNotIn(b'[%eval ', library)
        self.request('/api/games/missing/jdm', status=404)

    def test_user_file_comments_variations_and_nags_survive_both_formats(self):
        annotated = PGN.replace('f3 { [%clk 0:09:45] }', 'f3 $6 { Note [%clk 0:09:45] [%eval -0.32] } (1. e4 e5)')
        for item in ({'name': 'lesson.pgn', 'text': annotated}, archive(jdm.pack_pgn(annotated.encode()))):
            with self.subTest(kind='jdm' if 'jdm' in item else 'pgn'), tempfile.TemporaryDirectory() as folder, \
                    patch.object(appdata, 'DATA_DIR', Path(folder)):
                preview = self.request('/api/import/files', {'files': [item], 'me': 'María'})
                self.assertEqual(preview['games'][0]['plies'], 4)
                self.assertEqual(self.request('/api/import/commit', {'ids': ['123456']})['added'], 1)
                _, pgn = self.request('/api/library/export.pgn')
                _, data = self.request('/api/library/export.jdm')
                self.assertEqual(jdm.read_archive(data)['games.pgn'], pgn)
                game = chess.pgn.read_game(io.StringIO(pgn.decode()))
                self.assertEqual([n.san() for n in game.variations], ['f3', 'e4'])
                first = game.variations[0]
                self.assertIn('Note', first.comment)
                self.assertIn(6, first.nags)
                self.assertEqual(first.clock(), 585)
                self.assertEqual(first.eval().white().score(), -32)

    def test_bot_games_round_trip_without_exposing_settings_or_losing_start_position(self):
        board = chess.Board()
        board.push_uci('e2e4')
        bot = {'id': 'local-session', 'date': '2026.12.01', 'user_color': 'black',
               'moves': ['e7e5', 'g1f3'], 'initialFen': board.fen(), 'bot_id': 'Rook',
               'result': '1-0', 'elo': 1600, 'resigned': True}
        path = self.folder / 'played.jsonl'
        path.write_text(json.dumps(bot), encoding='utf-8')
        (self.folder / 'settings.json').write_text('{"aliases":["unrelated"]}', encoding='utf-8')
        _, data = self.request('/api/library/export.jdm')
        pgn = jdm.read_archive(data)['games.pgn']
        self.assertNotIn(b'local-session', pgn)
        self.assertNotIn(b'unrelated', pgn)
        game = chess.pgn.read_game(io.StringIO(pgn.decode()))
        self.assertFalse(game.errors)
        self.assertEqual(game.board().fen(), board.fen())
        self.assertEqual([move.uci() for move in game.mainline_moves()], bot['moves'])
        self.assertEqual(game.headers['Result'], '1-0')
        self.assertEqual(game.headers['WhiteElo'], '1600')
        self.assertEqual(game.headers['Termination'], 'Resignation')
        local = self.request('/api/import/files', {'files': [archive(data)]})
        self.assertTrue(local['games'][0]['exists'])
        with patch.object(appdata, 'DATA_DIR', self.folder / 'new'):
            ready = self.request('/api/import/files', {'files': [archive(data)]})
            [row] = ready['games']
            self.assertFalse(row['exists'])
            self.assertEqual((row['user_color'], row['opponent'], row['user_result']), ('black', 'Rook', 0))
            self.assertEqual(self.request('/api/import/commit', {'ids': [row['id']]})['added'], 1)

    def test_bad_batches_leave_previous_preview_and_aliases_untouched(self):
        files = [archive(jdm.pack_pgn(PGN.encode()))]
        before = self.request('/api/import/files', {'files': files, 'me': 'María'})
        settings = self.folder / 'settings.json'
        original = settings.read_bytes()
        for bad in ({'jdm': '***'}, {'jdm': 12}, {'jdm': 'YWJj', 'text': PGN},
                    archive(b'JDX2' + b'broken'), archive(b'JDI3')):
            with self.subTest(file=bad):
                error = self.request('/api/import/files', {'files': files + [bad], 'me': 'Other'}, status=400)
                self.assertTrue(error['error'])
                self.assertEqual(self.job.status(), before)
                self.assertEqual(settings.read_bytes(), original)
                self.assertFalse(self.path.exists())
        self.analyze.assert_not_called()

    def test_import_limits_apply_to_combined_files(self):
        data = jdm.pack_pgn(PGN.encode())
        files = [archive(data)] * 2
        with patch.object(api_games, 'MAX_JDM_BYTES', len(data)):
            self.request('/api/import/files', {'files': files}, status=400)
        with patch.object(api_games, 'MAX_FILES', 1):
            self.request('/api/import/files', {'files': files}, status=400)
        with patch.object(api_games, 'MAX_PGN_BYTES', len(PGN.encode())):
            self.request('/api/import/files', {'files': files}, status=400)
            self.request('/api/import/files', {'files': [{'text': 'x'}, archive(data)]}, status=400)
        self.assertEqual(self.job.status()['phase'], 'idle')

    def test_empty_or_damaged_library_never_produces_partial_backup(self):
        error = self.request('/api/library/export.jdm', status=400, lang='es')
        self.assertEqual(error['error'], 'No hay partidas guardadas para exportar.')
        for bad in ('{', '{}', 'null'):
            self.path.write_text(json.dumps({'pgn': PGN}) + '\n' + bad + '\n', encoding='utf-8')
            self.request('/api/library/export.pgn', status=400)
        self.path.write_text(json.dumps({'pgn': PGN}), encoding='utf-8')
        (self.folder / 'played.jsonl').write_text('{"moves":["bogus"]}', encoding='utf-8')
        self.request('/api/library/export.jdm', status=400)
