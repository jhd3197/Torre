"""Cross-check the browser packer with the reference JDM v1.0 command line, both ways."""
import argparse
import base64
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

cli = argparse.ArgumentParser(description=__doc__)
cli.add_argument('jdm', type=Path, help='a built JDM v1.0.0 checkout')
cli.add_argument('--extra', type=Path, nargs='*', default=[], help='more PGN files to try, each on its own')
args = cli.parse_args()
sys.dont_write_bytecode = True
sys.path.insert(0, str(args.jdm.resolve()))
import indexed  # noqa: E402
import jdm  # noqa: E402

LICHESS = b'''[Event "Rated blitz game"]
[Site "https://lichess.org/abcdefgh"]
[White "a"]
[Black "b"]
[Result "1-0"]
[WhiteElo "1500"]

1. e4 { [%clk 0:05:00] } 1... e5 { [%clk 0:05:00] } 2. Nf3?! $6 (2. f4 exf4 (2... d5 {no}) 3. Nf3) 2... Nc6 3. Bb5 a6 1-0


'''
ODD = [
    b'% a comment before the first game\n\n',
    b'[Event "From a position"]\n[FEN "8/8/8/8/8/k7/8/K6R w - - 0 1"]\n\n1. Rh3+ *\n\n',
    b'[Event "Unfinished variation"]\n\n1. e4 (1. d4 *\n\n',
    b'[Event "No moves"]\n[Result "*"]\n\n*\n\n',
    b'[Event "Illegal"]\n\n1. e5 Ke4 2. zzz *\n\n',
    b'[Event "Mate spelling"]\n\n1. f3 e5 2. g4 Qh4+ 0-1\n\n',
    b'[Event "Mate spelling"]\r\n\r\n1. f3 e5 2. g4 Qh4 0-1\r\n\r\n',
    b'[Event "Ma\xf1ana"]\n\n1. e4 c5 ; rest of the line\n2. Nf3 {two\nlines} d6 1/2-1/2\n',
    b'[Event "No blank line"]\n1. e4 e5',
]


def masters(n):
    lines = (b'e4 e5 Nf3 Nc6', b'd4 d5 c4 e6 Nc3 Nf6', b'f3 e5 g4 Qh4#', b'c4')
    for i in range(n):
        tags = [b'Club', b'Local', b'2026.01.01', str(i).encode(), b'One', b'Two', b'1-0', b'', str(1500 + i % 400).encode()]
        if i % 2:
            tags.append(f'C{i % 99:02}'.encode())
        yield jdm.pgn_record(tags, lines[i % 4], i % 4)


with TemporaryDirectory(dir='.build') as temp:
    out = Path(temp)
    fixture = json.loads((args.jdm / 'web/fixture.json').read_bytes())
    sets = {
        'mixed': {name: b''.join(map(base64.b64decode, rows)) for name, rows in fixture['expected'].items()}
                 | {'Club.pgn': b''.join(masters(1600)), 'Odd.pgn': b''.join(ODD), 'Online.pgn': LICHESS * 30, 'Empty.pgn': b''},
        'single': {'One game.pgn': LICHESS},
        'text': {'Notes.pgn': b'1. e4 e5 and nothing else'},
    }
    for path in args.extra:
        sets[path.stem] = {path.name: path.read_bytes()}
    for folder in ('sets', 'ours', 'reference'):
        (out / folder).mkdir()
    for name, files in sets.items():
        files = dict(sorted(files.items(), key=lambda item: item[0].casefold()))
        sets[name] = files
        (out / 'sets' / name).mkdir()
        for file, data in files.items():
            (out / 'sets' / name / file).write_bytes(data)
        if sum(map(len, files.values())) > 2_000_000:
            continue
        for kind, data in (('compact', jdm.pack(files)[0]), ('dense', jdm.pack(files, dense=True)[0]),
                           ('portable', jdm.passthrough(files)), ('indexed', indexed.pack(files))):
            (out / 'reference' / f'{name}.{kind}.jdm').write_bytes(data)
    subprocess.run(['node', 'test.mjs', str(out)], check=True)
    for name, files in sets.items():
        ours = (out / 'ours' / f'{name}.jdm').read_bytes()
        assert jdm.unpack(ours) == files, name
        print(f'{name}: the reference command line restored every byte.')
