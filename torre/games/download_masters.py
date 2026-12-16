"""Download master games (PGN Mentor's free player files) into games/masters/ to pick game stories from.

These files are for choosing games only and stay out of git: a game story ships
just the one game's moves and headers plus our own notes (moves are facts; no
one's annotations are copied). PGN Mentor's player files carry no annotations.

    python -m torre.games.download_masters              # every legend
    python -m torre.games.download_masters Tal Morphy   # some players
    python -m torre.games.download_masters --list       # installed collections
    python -m torre.games.download_masters --compact --dry-run
    python -m torre.games.download_masters --compact
    python -m torre.games.download_masters --restore

Existing players are skipped unless you use --force. New downloads use JDM
when smaller. Compaction replaces PGNs in both master folders after verifying
that each JDM recovers every original byte. It never touches personal games.
"""

import argparse
import io
import sys
import time
import urllib.request
import zipfile
from torre import paths
from torre import net
from torre.games import master_storage

OUT = paths.HOME / 'games' / 'masters'
SOURCE = 'https://www.pgnmentor.com/players/{name}.zip'
AGENT = 'chess-jd/1.0 (personal study app; picks game stories)'
PAUSE = 1.5  # seconds between downloads, to be polite

# PGN Mentor's file names for the Hall of Legends: the players the history lessons are about,
# then the other world champions, the great uncrowned and today's stars.
# (Vera Menchik and Ju Wenjun have figurines but no PGN Mentor file.)
CHAMPIONS = ['Philidor', 'DeLaBourdonnais', 'Anderssen', 'Morphy', 'Steinitz', 'Chigorin', 'Pillsbury', 'Lasker', 'Rubinstein',
             'Capablanca', 'Alekhine', 'Nimzowitsch', 'Reti', 'Euwe', 'Botvinnik', 'Smyslov', 'Tal', 'Petrosian', 'Spassky',
             'Fischer', 'Karpov', 'Korchnoi', 'Kasparov', 'Kramnik', 'Anand', 'Carlsen', 'PolgarJ',
             'Marshall', 'Tartakower', 'Keres', 'Bronstein', 'Najdorf', 'Larsen', 'Gaprindashvili', 'Chiburdanidze', 'PolgarS',
             'Topalov', 'Hou', 'Ding', 'Gukesh', 'Nakamura', 'Caruana', 'Nepomniachtchi', 'Aronian', 'Firouzja', 'So']


def fetch(name):
    request = urllib.request.Request(SOURCE.format(name=name), headers={'User-Agent': AGENT})
    with net.urlopen(request, timeout=60) as response:
        data = response.read()
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        pgns = [n for n in archive.namelist() if n.lower().endswith('.pgn')]
        if not pgns:
            raise ValueError('the zip holds no PGN')
        return b'\n\n'.join(archive.read(n) for n in pgns)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('players', nargs='*', help='PGN Mentor file names (default: the champions)')
    parser.add_argument('--force', action='store_true', help='download again even if present')
    parser.add_argument('--list', action='store_true', help='list the downloaded files and stop')
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--compact', action='store_true', help='replace installed master PGNs with smaller JDM files')
    mode.add_argument('--restore', action='store_true', help='recover installed master PGNs from portable JDM')
    parser.add_argument('--dry-run', action='store_true', help='measure compaction without changing any files')
    args = parser.parse_args()
    if args.dry_run and not (args.compact or args.restore):
        parser.error('--dry-run requires --compact or --restore')
    if (args.compact or args.restore) and (args.list or args.force or args.players):
        parser.error('Conversion can only be combined with --dry-run')
    folders = (OUT, paths.DATA / 'masters' / 'pgn')
    if args.compact or args.restore:
        for folder in folders:
            try:
                report = master_storage.compact(folder, dry_run=args.dry_run, restore=args.restore)
            except (OSError, ValueError) as exc:
                print(f'Could not finish compacting {folder}: {exc}', file=sys.stderr)
                return 1
            action = 'Would convert' if args.dry_run else 'Converted'
            kind = 'archives' if args.restore else 'PGNs'
            print(f'{folder}: {action} {report["converted"]} {kind}, skipped {report["skipped"]}. '
                  f'{report["before_bytes"]:,} -> {report["after_bytes"]:,} bytes.')
        return 0
    if args.list:
        failed = False
        for folder in folders:
            for path in master_storage.files(folder):
                try:
                    print(f'{path.name:24} {master_storage.read(path).count(b"[Event "):6} games')
                except (OSError, ValueError) as exc:
                    print(f'Cannot read {path}: {exc}', file=sys.stderr)
                    failed = True
        return int(failed)
    failed = []
    for i, name in enumerate(args.players or CHAMPIONS):
        if not args.force and any(master_storage.find(folder, name) for folder in folders):
            print(f'skip {name} (already here)')
            continue
        if i:
            time.sleep(PAUSE)
        try:
            data = fetch(name)
            target = master_storage.save(OUT, name, data)
        except Exception as exc:  # one bad file should not stop the rest
            print(f'FAILED {name}: {exc}')
            failed.append(name)
            continue
        print(f'{target.name}: {data.count(b"[Event ")} games')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
