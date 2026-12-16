"""The downloaded legend files work in all consumers before and after compaction."""
import io
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

import chess

from torre import jsonio, paths
from torre.analysis import novelty
from torre.games import arena, download_masters, jdm, master_storage, masters
from torre.learning import trainer
from torre.tools import game_story


PGN = b'''[Event "Training"]
[White "Player,One"]
[Black "Rival,A"]
[Result "1-0"]

1.e4 e5 2.Nf3 Nc6 1-0

[Event "Test"]
[White "Rival,B"]
[Black "Player,One"]
[Result "*"]

1.d4 d5 *

''' * 12


class MasterStorage(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name) / 'games' / 'masters'
        self.data = Path(temp.name) / 'data'
        self.folder = self.data / 'masters' / 'pgn'
        self.folder.mkdir(parents=True)
        self.raw = self.folder / 'Player.pgn'
        self.archive = self.raw.with_suffix('.jdm')
        self.enterContext(patch.object(masters, 'PGN_DIR', self.home))
        self.enterContext(patch.object(download_masters, 'OUT', self.home))
        self.enterContext(patch.object(paths, 'DATA', self.data))
        self.addCleanup(masters.use_data_dir, masters.DATA_DIR)
        masters.use_data_dir(self.data)
        self.enterContext(patch.object(masters, '_summaries', {}))
        self.enterContext(patch.object(trainer, '_listings', {}))
        self.enterContext(patch.object(arena, '_pool_cache', {}))
        self.addCleanup(novelty._lines.cache_clear)

    def cli(self, *args):
        stream = io.StringIO()
        with redirect_stdout(stream), patch('sys.argv', ['download_masters', *args]):
            self.assertEqual(download_masters.main(), 0)
        return stream.getvalue()

    def test_restore_recreates_exact_original_and_never_overwrites(self):
        self.raw.write_bytes(PGN)
        self.cli('--compact')
        self.cli('--restore', '--dry-run')
        self.assertFalse(self.raw.exists())
        self.cli('--restore')
        self.assertEqual(self.raw.read_bytes(), PGN)
        self.assertFalse(self.archive.exists())
        self.cli('--compact')
        self.raw.write_bytes(b'updated elsewhere')
        self.cli('--restore')
        self.assertEqual(self.raw.read_bytes(), b'updated elsewhere')
        self.assertTrue(self.archive.exists())

    def test_mixed_library_and_all_consumers(self):
        self.raw.write_bytes(PGN)
        self.home.mkdir(parents=True)
        (self.home / 'Other.pgn').write_bytes(PGN.replace(b'Player', b'Other'))
        self.assertEqual(masters.summary('Player')['games'], 24)
        report = master_storage.compact(self.folder)
        self.assertEqual(report['converted'], 1)
        self.assertEqual(report['before_bytes'], len(PGN))
        self.assertEqual(report['after_bytes'], self.archive.stat().st_size)
        self.assertLess(report['after_bytes'], len(PGN))
        self.assertFalse(self.raw.exists())
        self.assertEqual(masters.path_for('Player'), self.archive)
        self.assertEqual(master_storage.read(self.raw), PGN)  # path captured just before conversion
        self.assertEqual(jdm.read_archive(self.archive.read_bytes(), limit=len(PGN)), {'Player.pgn': PGN})
        self.assertEqual({m['id'] for m in masters.available()}, {'Player', 'Other'})
        self.assertEqual(masters.book_move(masters.book('Player'), chess.Board())['move'].uci(), 'e2e4')
        self.assertEqual(len(trainer.master_games('Player')), 24)
        self.assertEqual(trainer.master_game('Player', 1)['side'], 'black')
        self.assertEqual(game_story.nth('Player', 0).headers['White'], 'Player,One')
        self.assertEqual(novelty.first_departure(['e4', 'e5', 'Nc3']), 3)
        self.assertEqual({line['games'] for line in arena.opening_pool(plies=2, min_games=1)}, {24})
        self.assertEqual(master_storage.compact(self.folder)['converted'], 0)

    def test_cli_dry_run_then_convert_both_locations_and_skip_redownload(self):
        self.home.mkdir(parents=True)
        self.raw.write_bytes(PGN)
        second = self.home / 'Second.pgn'
        second.write_bytes(PGN.replace(b'Training', b'M\xfcller'))
        before = second.read_bytes()
        self.assertIn('Would convert 1', self.cli('--compact', '--dry-run'))
        self.assertEqual(list(self.home.iterdir()), [second])
        self.assertEqual(list(self.folder.iterdir()), [self.raw])
        self.assertEqual(self.cli('--compact').count('Converted 1'), 2)
        self.assertEqual(master_storage.read(second.with_suffix('.jdm')), before)
        self.assertIn('Müller', masters.read_pgn(masters.path_for('Second')))
        self.assertIn('Second.jdm', self.cli('--list'))
        with patch.object(download_masters, 'fetch') as fetch:
            self.assertIn('already here', self.cli('Player'))
            fetch.assert_not_called()

    def test_new_download_and_force_refresh_switch_to_smaller_format(self):
        with patch.object(download_masters, 'fetch', return_value=PGN):
            self.assertIn('Player.jdm', self.cli('Player'))
        self.assertEqual(master_storage.read(masters.path_for('Player')), PGN)
        tiny = b'[Event "Tiny"]\n\n*'
        with patch.object(download_masters, 'fetch', return_value=tiny):
            self.assertIn('Player.pgn', self.cli('--force', 'Player'))
        self.assertEqual(masters.path_for('Player').read_bytes(), tiny)
        self.assertFalse((self.home / 'Player.jdm').exists())

    def test_a_complete_library_does_not_need_decoding_to_launch_a_studio(self):
        master_storage.save(self.folder, 'Player', PGN)
        with patch.object(download_masters, 'CHAMPIONS', ['Player']), \
                patch.object(master_storage, 'read') as read, patch.object(masters.FILL, 'start') as start:
            masters.start_fill()
            read.assert_not_called()
            start.assert_not_called()

    def test_damage_and_conflicts_do_not_replace_plain_files(self):
        self.raw.write_bytes(PGN)
        self.archive.write_bytes(b'damaged')
        report = master_storage.compact(self.folder)
        self.assertEqual(report['skipped'], 1)
        self.assertEqual(self.archive.read_bytes(), b'damaged')
        self.assertEqual(self.raw.read_bytes(), PGN)
        self.assertEqual(master_storage.files(self.folder), [self.raw])
        self.raw.unlink()
        self.assertEqual(masters.available(), [])
        self.assertEqual(arena.opening_pool(plies=2, min_games=1), [])
        self.assertIsNone(novelty.first_departure(['d4', 'd5']))
        with self.assertRaises(masters.MasterError):
            trainer.master_games('Player')

    def test_failed_verification_and_failed_publish_keep_raw_bytes(self):
        self.raw.write_bytes(PGN)
        with patch.object(jdm, 'read_archive', return_value={'Player.pgn': b'wrong'}), \
                self.assertLogs('torre.games.master_storage', 'WARNING'):
            self.assertEqual(master_storage.compact(self.folder)['converted'], 0)
        self.assertEqual(self.raw.read_bytes(), PGN)
        self.assertFalse(self.archive.exists())
        with patch.object(jsonio, 'write_bytes', side_effect=OSError('disk is full')):
            with self.assertRaises(OSError):
                master_storage.compact(self.folder)
        self.assertEqual(self.raw.read_bytes(), PGN)
        self.assertFalse(self.archive.exists())

    def test_a_changed_source_is_preserved(self):
        self.raw.write_bytes(PGN)
        pack = jdm.pack_pgn

        def interrupted(*args):
            self.raw.write_bytes(b'newer version')
            return pack(*args)

        with patch.object(jdm, 'pack_pgn', side_effect=interrupted):
            self.assertEqual(master_storage.compact(self.folder)['skipped'], 1)
        self.assertEqual(self.raw.read_bytes(), b'newer version')
        self.assertFalse(self.archive.exists())
