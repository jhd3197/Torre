"""No user library or engine required. Exercise identical app rows across migrations."""
import hashlib
import json
import lzma
import os
from pathlib import Path
import struct
import tempfile
import unittest
from unittest.mock import patch

from torre import jsonio
from torre.games import importer, jdm, library_storage as storage
from torre.games.jdm_portable import pack_files
from torre.games.scoresheets import library_pgn
from torre.analysis import analyze, game_stats
from torre.server import appdata

GAME = '[Event "Demo"]\n[White "Luz"]\n[Black "B"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1'


class GameStorage(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.games = self.folder / 'games.jsonl'
        self.played = self.folder / 'played.jsonl'
        self.analysis = self.folder / 'analysis.jsonl'
        self.rows = [importer.to_record(GAME.replace('Demo', f'Event {i}'), {'luz'}, id=str(i), type='pgn')
                     for i in range(18)]
        self.bots = [dict(id=f'bot-{i}', moves=['f2f3', 'e7e5', 'g2g4', 'd8h4'], user_color='white',
                          result='0-1', bot_id='sf18', date='2026.10.07') for i in range(8)]
        self.addCleanup(jsonio.forget)

    def plain(self):
        for path, rows in ((self.games, self.rows), (self.played, self.bots)):
            path.write_bytes(b''.join(json.dumps(r).encode() + b'\n' for r in rows))
        self.analysis.write_bytes(b'{"id":"x","extra":"untouched"}\n')

    def test_compact_restore_and_interleaved_new_imports(self):
        self.plain()
        original = self.games.read_bytes()
        before = library_pgn(self.folder)
        self.assertEqual(jsonio.read_records(self.games), self.rows)
        forecast = storage.compact(self.folder, dry_run=True)
        self.assertEqual(original, self.games.read_bytes())
        actual = storage.compact(self.folder)
        self.assertEqual(forecast, actual)
        self.assertEqual(actual['games'], len(self.rows + self.bots))
        self.assertLess(actual['afterBytes'], actual['beforeBytes'])
        self.assertEqual(actual['afterBytes'], self.games.stat().st_size + self.played.stat().st_size)
        self.assertEqual(jsonio.read_records(self.games), self.rows)
        self.assertEqual(jsonio.read_records(self.played), self.bots)
        self.assertEqual(library_pgn(self.folder), before)
        stamp = jsonio.stamp(self.games)
        storage.compact(self.folder)
        self.assertEqual(stamp, jsonio.stamp(self.games))
        self.assertEqual(importer.append(self.rows, self.games), (0, len(self.rows)))
        self.assertEqual(importer.append([dict(self.rows[0], id='more')], self.games), (1, 0))
        self.assertEqual(len(jsonio.read_records(self.games)), len(self.rows)+1)
        storage.compact(self.folder, restore=True)
        self.assertEqual([json.loads(line) for line in self.games.read_bytes().splitlines()],
                         self.rows + [dict(self.rows[0], id='more')])
        self.assertEqual([json.loads(line) for line in self.played.read_bytes().splitlines()], self.bots)
        self.assertEqual(self.analysis.read_bytes(), b'{"id":"x","extra":"untouched"}\n')

    def test_batch_append_is_readable_by_review_stats_and_analysis(self):
        rows = [dict(self.rows[0], id=str(i)) for i in range(storage.BLOCK + 3)]
        self.assertEqual(importer.append(rows, self.games), (len(rows), 0))
        self.assertEqual(len(self.games.read_bytes().splitlines()), 2)
        self.assertEqual(jsonio.read_jsonl(self.games), rows)
        with patch.object(appdata, 'DATA_DIR', self.folder):
            self.assertEqual(appdata.records('games.jsonl'), rows)
        self.assertEqual(game_stats._jsonl(self.games), rows)
        pending, _, _ = analyze.pending(self.games, self.analysis)
        self.assertEqual([r['id'] for r in pending], [r['id'] for r in rows])

    def test_unreadable_row_and_write_failure_keep_originals(self):
        self.plain()
        original = self.games.read_bytes()
        with patch.object(os, 'replace', side_effect=OSError('disk error')), self.assertRaises(OSError):
            storage.compact(self.folder)
        self.assertEqual(self.games.read_bytes(), original)
        self.played.write_bytes(b'{broken\n')
        with self.assertRaises(ValueError):
            storage.compact(self.folder)
        self.assertEqual(self.games.read_bytes(), original)
        self.assertEqual(self.played.read_bytes(), b'{broken\n')

    def test_bad_block_does_not_silently_drop_games(self):
        importer.append(self.rows, self.games)
        block = json.loads(self.games.read_bytes())
        for bad in (dict(block, jdm=block['jdm'][:-3]), dict(block, count=1),
                    dict(block, meta=block['meta'][:-3]), {**block, '$torre': 'future'}):
            self.games.write_text(json.dumps(bad))
            with self.assertRaises(ValueError):
                jsonio.read_jsonl(self.games)
            with self.assertRaises(ValueError):
                library_pgn(self.folder)


class PortableArchive(unittest.TestCase):
    def test_reference_jdx2_reads_both_ways(self):
        files = {'Fixture.pgn': GAME.encode(), 'Más.pgn': b'\xef\xbb\xbf' + GAME.encode() + b'\r\n'}
        manifest = json.dumps([[k, len(v)] for k, v in files.items()]).encode()
        plain = struct.pack('<I', len(manifest)) + manifest + b''.join(files.values())
        xz = lzma.compress(plain, preset=6)
        reference = b'JDX2' + hashlib.sha256(xz).digest() + xz
        self.assertEqual(jdm.read_archive(reference), files)
        packed = pack_files(files)
        self.assertEqual(lzma.decompress(packed[36:]), plain)
        self.assertEqual(packed[4:36], hashlib.sha256(packed[36:]).digest())

    def test_declared_and_actual_size_bad_names_and_trailing_stream(self):
        for names in ([['a.pgn', 1]], [['a.pgn', 12]], [['../x.pgn', 3]], [['A.pgn', 1], ['a.pgn', 2]],
                      [['NUL.pgn', 3]], [['a.txt', 3]], [['x.pgn', -1]], [['x.pgn', True]], []):
            header = json.dumps(names).encode()
            xz = lzma.compress(struct.pack('<I', len(header)) + header + b'abc')
            with self.assertRaises(ValueError):
                jdm.read_archive(b'JDX2' + hashlib.sha256(xz).digest() + xz, 10)
        packed = jdm.pack_pgn(b'a' * 2048)
        with self.assertRaises(ValueError):
            jdm.read_archive(packed, 2047)
        for xz in (packed[36:] + lzma.compress(b'x'), packed[36:-3]):
            with self.assertRaises(ValueError):
                jdm.read_archive(b'JDX2' + hashlib.sha256(xz).digest() + xz)
