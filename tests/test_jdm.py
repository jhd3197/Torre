"""Local archive import, export and dry-run checks with an isolated Torre library."""
from contextlib import redirect_stdout, redirect_stderr
import io
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from torre import cli

GAME = '''[Event "Test"]
[Site "?"]
[Date "2026.10.07"]
[White "Alice"]
[Black "Bob"]
[Result "0-1"]

1. f3 { [%clk 0:09:45] } e5 2. g4 Qh4# 0-1
'''


class ArchiveTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.data = self.root / 'source'
        self.pgn = self.root / 'import.pgn'
        self.pgn.write_text(GAME, encoding='utf-8')
        self.archive = self.root / 'two words.jdm'

    def invoke(self, *args, data=None, expected=0):
        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            status = cli.main(['--data-dir', str(data or self.data), *map(str, args)])
        self.assertEqual(status, expected, err.getvalue())
        return out.getvalue() + err.getvalue()

    def test_legacy_player_names(self):
        from torre.games.jdm import _pgn_text

        raw = b'\xef\xbb\xbf[White "Jos\xc3\xa9"]\r\n[Black "W\xe4lbers"]'
        self.assertEqual(_pgn_text(raw), '[White "José"]\r\n[Black "Wälbers"]')

    def test_plain_export_and_errors_without_jdm(self):
        with patch.dict(os.environ, {'TORRE_JDM': ''}):
            self.invoke('import', self.pgn, '--username', 'Alice')
            output = self.root / 'scores.pgn'
            self.invoke('export', output)
            self.assertIn('[%clk 0:09:45]', output.read_text())
            self.invoke('export', output, expected=1)
            self.invoke('export', self.archive)
            self.assertEqual(self.archive.read_bytes()[:4], b'JDX2')
            restored = self.root / 'restored'
            self.invoke('import', self.archive, '--username', 'Alice', data=restored)
            self.assertEqual(json.loads((self.data / 'games.jsonl').read_bytes()),
                             json.loads((restored / 'games.jsonl').read_bytes()))
            self.invoke('export', self.root / 'x.txt', expected=1)
            self.invoke('import', self.archive, '--username', 'Alice', '--game', '1', expected=1)

    @unittest.skipUnless(os.getenv('TORRE_JDM'), 'set TORRE_JDM to a built checkout to test the real codec')
    def test_local_round_trip(self):
        self.invoke('import', self.pgn, '--username', 'Alice')
        original = (self.data / 'games.jsonl').read_bytes()
        for kind in ('compact', 'indexed'):
            output = self.archive.with_name(kind + ' library.jdm')
            self.invoke('export', output, *(['--compact'] if kind == 'compact' else []))
            other = self.root / kind
            options = ['--member', 'games.pgn'] + (['--game', '1'] if kind == 'indexed' else [])
            args = ['import', output, '--username', 'Alice', *options]
            self.assertIn('Would import 1', self.invoke(*args, '--dry-run', data=other))
            self.assertFalse(other.exists())
            self.invoke(*args, data=other)
            self.assertIn('1 duplicates', self.invoke(*args, data=other))
            self.assertEqual(json.loads((other / 'games.jsonl').read_bytes()), json.loads(original))
            self.assertEqual((self.data / 'games.jsonl').read_bytes(), original)
            output.write_bytes(output.read_bytes()[:-1])
            self.invoke(*args, data=other, expected=1)
            self.assertEqual(json.loads((other / 'games.jsonl').read_bytes()), json.loads(original))
