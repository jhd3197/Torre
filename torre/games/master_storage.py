"""One scoresheet collection per player, in either PGN or lossless JDM.

The downloaded files in data/masters/pgn may be shared by several hosted
studios. Always publish a complete replacement before retiring an older copy.
"""
import contextlib
import logging
import lzma
import os
import re
from pathlib import Path

from torre import jsonio
from torre.games import jdm

log = logging.getLogger(__name__)
MAX_PLAYER_BYTES = 32 * 1024 * 1024


def find(folder, name):
    # A plain PGN wins if an interrupted conversion left both files in place.
    for extension in ('.pgn', '.jdm'):
        path = folder / (name + extension)
        if path.is_file():
            return path
    return None


def files(folder):
    """List each player once, with the same precedence as find()."""
    by_player = {}
    for pattern in ('*.pgn', '*.jdm'):
        for path in folder.glob(pattern):
            if path.is_file():
                by_player.setdefault(path.stem, path)
    return [by_player[name] for name in sorted(by_player)]


def _decode(archive, member):
    entries = jdm.read_archive(archive, limit=MAX_PLAYER_BYTES)
    if len(entries) != 1 or next(iter(entries)).casefold() != member.casefold():
        raise ValueError(f'Expected exactly one PGN named {member}.')
    return next(iter(entries.values()))


def read(path):
    """Return PGN bytes even when the collection has just changed format."""
    try:
        data = path.read_bytes()
    except FileNotFoundError:
        alternate = find(path.parent, path.stem)
        if not alternate or alternate == path:
            raise
        path = alternate
        data = path.read_bytes()
    return _decode(data, path.stem + '.pgn') if path.suffix.lower() == '.jdm' else data


def text(path):
    return jdm._pgn_text(read(path))


def _pack(name, data):
    if not data or len(data) > MAX_PLAYER_BYTES:
        return None
    try:
        archive = jdm.pack_pgn(data, name)
        if len(archive) >= len(data):
            return None
        if _decode(archive, name) != data:
            raise ValueError('JDM did not reproduce the original PGN.')
        return archive
    except (ValueError, lzma.LZMAError) as exc:
        log.warning('Keeping %s as PGN: %s', name, exc)
        return None


@contextlib.contextmanager
def _publish(folder):
    # Only serialize the short two-name switch, never network access or compression.
    # The OS releases the lock when a worker exits, including after a crash.
    with (folder / '.master-storage.lock').open('a+b') as lock:
        if os.name == 'nt':
            import msvcrt
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl
            fcntl.flock(lock.fileno(), fcntl.LOCK_EX)
        yield


def save(folder, name, data):
    """Save a download. A small file or an unsuccessful conversion stays PGN."""
    if not re.fullmatch(r'[A-Za-z][A-Za-z0-9_-]{0,40}', name):
        raise ValueError('Invalid master name.')
    raw, archive = folder / f'{name}.pgn', folder / f'{name}.jdm'
    packed = _pack(raw.name, data)
    target, old = (archive, raw) if packed else (raw, archive)
    folder.mkdir(parents=True, exist_ok=True)
    with _publish(folder):
        jsonio.write_bytes(target, packed or data)
        old.unlink(missing_ok=True)
    return target


def compact(folder, *, dry_run=False, restore=False):
    """Convert PGN to JDM, or restore original PGN files, without overwriting either."""
    result = dict(converted=0, skipped=0, before_bytes=0, after_bytes=0)
    for raw in sorted(Path(folder).glob('*.jdm' if restore else '*.pgn')):
        if raw.is_symlink() or not raw.is_file():
            continue
        target = raw.with_suffix('.pgn' if restore else '.jdm')
        size = raw.stat().st_size
        result['before_bytes'] += size
        result['after_bytes'] += size
        if size > MAX_PLAYER_BYTES or target.exists() or target.is_symlink():
            result['skipped'] += 1
            continue
        data = raw.read_bytes()
        converted = _decode(data, target.name) if restore else _pack(raw.name, data)
        if not converted:
            result['skipped'] += 1
            continue
        if not dry_run:
            with _publish(raw.parent):
                if target.exists() or target.is_symlink() or raw.is_symlink() or raw.read_bytes() != data:
                    result['skipped'] += 1
                    continue
                jsonio.write_bytes(target, converted)
                if read(target) != (converted if restore else data):
                    raise ValueError(f'Cannot verify {target}. Original file retained.')
                raw.unlink()
        result['converted'] += 1
        result['after_bytes'] -= size - len(converted)
    return result
