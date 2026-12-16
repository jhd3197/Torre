"""Versioned, independently readable blocks in the append-only game journals.

Normal JSON records and compressed blocks can coexist. An imported block holds
a real JDX2 archive (one PGN per row) and the metadata separately. Bot games
already store UCI moves, so their JSON is compressed directly without a lossy
round trip through SAN. Never reencode analysis or settings.
"""
import base64
from contextlib import contextmanager
import json
import os
from pathlib import Path
import zlib

from torre import jsonio
from torre.games.jdm_portable import pack_files, read_archive

BLOCK = 256
MAX_BLOCK = 8 * 1024 * 1024
VERSION = 'games-1'
ERROR = 'The library could not be compacted. Check your game files.'


@contextmanager
def writer(folder):
    """Serialize read/modify/write against simultaneous CLI and studio imports."""
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / '.games.lock').open('a+b') as lock:
        if os.name == 'nt':
            import msvcrt
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl
            fcntl.flock(lock, fcntl.LOCK_EX)
        yield  # closing the descriptor releases either lock


def _b64(data):
    return base64.b64encode(data).decode('ascii')


def _encode(value):
    return json.dumps(value, separators=(',', ':'), allow_nan=False).encode('ascii')


def expand(block):
    """Decode a single complete block, or fail before exposing any partial rows."""
    try:
        n = block['count']
        if block['$torre'] != VERSION or type(n) is not int or not 1 <= n <= BLOCK:
            raise ValueError(ERROR)
        decoder = zlib.decompressobj()
        meta = decoder.decompress(base64.b64decode(block['meta'], validate=True), MAX_BLOCK + 1)
        if not decoder.eof or decoder.unused_data or len(meta) > MAX_BLOCK:
            raise ValueError(ERROR)
        rows = json.loads(meta)
        if not isinstance(rows, list) or len(rows) != n or not all(isinstance(r, dict) for r in rows):
            raise ValueError(ERROR)
        if 'jdm' in block:
            files = read_archive(base64.b64decode(block['jdm'], validate=True), MAX_BLOCK)
            if len(files) != n:
                raise ValueError(ERROR)
            for i, row in enumerate(rows):
                row['pgn'] = files[f'{i}.pgn'].decode('utf-8')
        elif not all(isinstance(r.get('moves'), list) for r in rows):
            raise ValueError(ERROR)
        return rows
    except (KeyError, TypeError, ValueError, zlib.error, RecursionError) as exc:
        raise ValueError(ERROR) from exc


def _block(rows, *, compress):
    plain = b''.join(_encode(row) + b'\n' for row in rows)
    if not compress or len(rows) < 2 or len(plain) > MAX_BLOCK:
        return plain
    block = {'$torre': VERSION, 'count': len(rows)}
    if all(isinstance(r.get('pgn'), str) for r in rows):
        meta = [dict(r) for r in rows]
        block['jdm'] = _b64(pack_files({f'{i}.pgn': r.pop('pgn').encode() for i, r in enumerate(meta)}))
    elif all(isinstance(r.get('moves'), list) for r in rows):
        meta = rows
    else:
        return plain
    block['meta'] = _b64(zlib.compress(_encode(meta)))
    result = _encode(block) + b'\n'
    if len(result) >= len(plain):
        return plain
    if expand(json.loads(result)) != rows:
        raise ValueError(ERROR)
    return result


def encode(rows, *, compress=True):
    return b''.join(_block(rows[i:i + BLOCK], compress=compress) for i in range(0, len(rows), BLOCK))


def compact(data_dir, *, restore=False, dry_run=False):
    """Check every record before atomic replacement. A second run is a no-op."""
    folder = Path(data_dir)
    report = dict(beforeBytes=0, afterBytes=0, games=0)
    if not folder.is_dir():
        return report
    with writer(folder):
        pending = []
        for name in ('games.jsonl', 'played.jsonl'):
            path = folder / name
            version = jsonio.stamp(path)
            if not version:
                continue
            rows = jsonio.read_jsonl(path, strict=True)
            if not all(isinstance(r, dict) and 'id' in r for r in rows):
                raise ValueError(ERROR)
            before = version[1]
            candidate = encode(rows, compress=not restore)
            report['games'] += len(rows)
            report['beforeBytes'] += before
            if (restore and candidate != path.read_bytes()) or (not restore and len(candidate) < before):
                pending.append((path, version, candidate))
                report['afterBytes'] += len(candidate)
            else:
                report['afterBytes'] += before
        if not dry_run:
            for path, version, data in pending:
                if jsonio.stamp(path) != version:
                    raise ValueError(ERROR)
                jsonio.write_bytes(path, data)
    return report
