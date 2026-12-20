"""Portable JDM support, plus the optional native CLI for trusted indexed archives."""
import logging
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import threading

from torre.games.jdm_portable import MAX_BYTES, pack_pgn, read_archive


_NATIVE = threading.Lock()


def _run(*args, timeout=600):
    script = Path(os.environ.get('TORRE_JDM', '')).expanduser()
    if not script.is_absolute() or not script.is_file():
        raise ValueError('Set TORRE_JDM to the absolute path of your built JDM checkout’s jdm.py.')
    command = [sys.executable, '-B', '-E', '-s', str(script), *map(str, args)]
    try:
        done = subprocess.run(command, capture_output=True, timeout=timeout,
                              env={**os.environ, 'RAYON_NUM_THREADS': os.getenv('RAYON_NUM_THREADS', '2')})
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError('JDM did not finish within the time limit.') from exc
    if done.returncode:
        message = done.stderr.decode('utf-8', 'replace').strip().splitlines()
        raise ValueError(message[-1][:500] if message else 'JDM could not process this archive.')
    return done.stdout


def pack_library(data):
    """Try the indexed chess codec on larger libraries, prefer smaller verified bytes.

    Only the studio's own PGN export reaches the trusted encoder. No HTTP
    uploads, filenames or user-controlled tool arguments go to a subprocess.
    """
    portable = pack_pgn(data)
    if not (64 * 1024 <= len(data) <= 30_000_000 and os.getenv('TORRE_JDM')):
        return portable
    if not _NATIVE.acquire(blocking=False):
        return portable
    try:
        with TemporaryDirectory(prefix='torre-jdm-') as tmp:
            source = Path(tmp) / 'games.pgn'
            dest = Path(tmp) / 'library.jdm'
            source.write_bytes(data)
            # The reference encoder verifies reconstruction before publishing its file.
            _run('index', source, dest, timeout=45)
            if dest.stat().st_size < len(portable):
                result = dest.read_bytes()
                if result.startswith(b'JDI3'):
                    return result
    except (OSError, RuntimeError, ValueError):
        logging.getLogger(__name__).warning('Could not index the library. Returning portable JDM.')
    finally:
        _NATIVE.release()
    return portable


def _pgn_text(data):
    """Keep UTF-8 intact when legacy bytes occur in a player name."""
    text = data.decode('utf-8-sig', 'surrogateescape')
    if text.isascii():
        return text
    return text.translate(_LEGACY_BYTES)


_LEGACY_BYTES = {
    0xDC00 + n: bytes([n]).decode('cp1252', 'replace') for n in range(128, 256)
}


def scoresheets(source, member=None, game=None):
    """Decode a local archive. An indexed selection reads just one record."""
    with source.open('rb') as archive:
        if archive.read(4) == b'JDX2':
            if game is not None:
                raise ValueError('Selecting a game requires an indexed JDM file.')
            if source.stat().st_size > MAX_BYTES + 2**21:
                raise ValueError('JDM archive is too large.')
            archive.seek(0)
            files = read_archive(archive.read())
            if member is not None and member not in files:
                raise ValueError('No matching PGN in this JDM archive.')
            for name, data in files.items():
                if member is None or name == member:
                    yield name, _pgn_text(data)
            return
    if game is not None:
        if not member:
            raise ValueError('Use --member with --game to select a PGN inside the archive.')
        yield member, _pgn_text(_run('get', '--', source.resolve(), member, game))
        return
    with TemporaryDirectory(prefix='torre-jdm-') as temp:
        output = Path(temp) / 'scoresheets'
        _run('unpack', source.resolve(), output)
        found = False
        for path in sorted(output.iterdir(), key=lambda p: p.name.casefold()):
            if path.suffix.lower() == '.pgn' and (member is None or member == path.name):
                found = True
                yield path.name, _pgn_text(path.read_bytes())
        if not found:
            raise ValueError('No matching PGN in this JDM archive.')


def export_library(data_dir, destination, compact=False):
    """Export the PGNs stored for imported games, leaving JSON and analysis intact."""
    ext = destination.suffix.lower()
    if ext not in ('.pgn', '.jdm') or (compact and ext != '.jdm'):
        raise ValueError('Choose a new .pgn or .jdm file. Use --compact only with .jdm.')
    if destination.exists():
        raise ValueError('Choose a new output file. That path already exists.')
    from torre.games.scoresheets import library_pgn
    text, count = library_pgn(data_dir)
    if ext == '.jdm' and os.environ.get('TORRE_JDM'):
        with TemporaryDirectory(prefix='torre-jdm-') as temp:
            src = Path(temp) / 'games.pgn'
            src.write_bytes(text)
            _run('pack' if compact else 'index', src, destination.resolve())
    else:
        if ext == '.jdm':
            text = pack_pgn(text)
        with destination.open('xb') as out:
            out.write(text)
    return count
