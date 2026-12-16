"""JDM 1.0 JDX2, the portable whole-file codec. No paths or subprocesses on import.

See https://github.com/jhd3197/JDM/blob/v1.0.0/FORMAT.md. Keep these bytes
interoperable with the reference CLI even on installations without Rust.
"""
import hashlib
import json
import lzma
import re
import struct
import threading

U32 = struct.Struct('<I')
MAX_FILES = 4096
MAX_HEADER = 1024 * 1024
MAX_BYTES = 512 * 1024 * 1024
BAD = 'Invalid or damaged JDM archive.'
LARGE = 'JDM archive is too large.'
OTHER = 'Use the JDM command line to unpack this archive before importing the PGN.'
# Bound concurrent encoder memory in a threaded studio.
_ENCODER = threading.Lock()


def _name(name):
    if (not isinstance(name, str) or not re.fullmatch(r'[^\\/:*?"<>|\x00-\x1f]{1,251}\.pgn', name, re.I)
            or re.match(r'^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]) *\.', name, re.I)):
        raise ValueError(BAD)
    return name.casefold()


def pack_files(files):
    if not files or len(files) > MAX_FILES or len({_name(k) for k in files}) != len(files):
        raise ValueError(BAD)
    names = json.dumps([[name, len(data)] for name, data in files.items()]).encode()
    if len(names) > MAX_HEADER or sum(map(len, files.values())) > MAX_BYTES:
        raise ValueError(LARGE)
    prefix = U32.pack(len(names)) + names
    with _ENCODER:
        # A small dictionary keeps short personal batches cheap to encode.
        preset = 2 if len(prefix) + sum(map(len, files.values())) < 2**20 else 6
        stream = lzma.compress(prefix + b''.join(files.values()), preset=preset)
    return b'JDX2' + hashlib.sha256(stream).digest() + stream


def pack_pgn(data: bytes, name='games.pgn') -> bytes:
    return pack_files({name: data})


def read_archive(data: bytes, limit: int = MAX_BYTES) -> dict[str, bytes]:
    if data[:4] in (b'JDI3', b'JDP2', b'JDP5'):
        raise ValueError(OTHER)
    if data[:4] != b'JDX2' or hashlib.sha256(data[36:]).digest() != data[4:36]:
        raise ValueError(BAD)
    limit = min(MAX_BYTES, limit)
    if limit < 0:
        raise ValueError(LARGE)
    try:
        xz = lzma.LZMADecompressor(format=lzma.FORMAT_XZ, memlimit=32 * 1024 * 1024)
        header = xz.decompress(data[36:], max_length=4)
        if len(header) != 4:
            raise ValueError(BAD)
        size = U32.unpack(header)[0]
        if not 1 <= size <= MAX_HEADER:
            raise ValueError(BAD)
        table = json.loads(xz.decompress(b'', max_length=size).decode('utf-8'))
        if not isinstance(table, list) or not 1 <= len(table) <= MAX_FILES:
            raise ValueError(BAD)
        total, seen = 0, set()
        for entry in table:
            if not isinstance(entry, list) or len(entry) != 2:
                raise ValueError(BAD)
            name, length = entry
            key = _name(name)
            if key in seen or type(length) is not int or length < 0:
                raise ValueError(BAD)
            seen.add(key)
            total += length
        if total > limit:
            raise ValueError(LARGE)
        raw = xz.decompress(b'', max_length=total + 1)
        if not xz.eof or xz.unused_data or len(raw) != total:
            raise ValueError(BAD)
    except (lzma.LZMAError, EOFError, RecursionError, ValueError) as exc:
        if str(exc) == LARGE:
            raise
        raise ValueError(BAD) from exc
    files, start = {}, 0
    for name, length in table:
        files[name] = raw[start:start + length]
        start += length
    return files
