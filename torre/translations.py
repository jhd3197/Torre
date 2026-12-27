"""Server-side text in the reader's language.

English is the source everywhere. Translations are overlays that only hold text:

    lessons/<lang>/<slug>.json      a lesson's titles, texts, narration... (same step ids)
    content/<lang>/themes.json      puzzle themes: {slug: {"title", "summary"}}
    content/<lang>/awards.json      awards: {id: {"title", "description", "unit"}}
    content/<lang>/messages.json    API messages: {"English message": "translation"}

Anything missing falls back to English, so a half-translated language still works.
translate_content.py writes these files.
"""
import json
import re
import threading
from pathlib import Path
from torre import paths

ROOT = Path(__file__).resolve().parents[1]
CONTENT_DIR = paths.CONTENT
LANGS = ('en', 'es', 'pt', 'de')
NAMES = {'en': 'English', 'es': 'Spanish', 'pt': 'Brazilian Portuguese', 'de': 'German'}
DEFAULT = 'en'
# The piece letters moves are written with, where a language's text uses its own (pt: Cf3, Dxd5, R for the king).
MOVE_LETTERS = {'pt': dict(zip('KQRBN', 'RDTBC')), 'de': dict(zip('KQRBN', 'KDTLS'))}
_PIECE = re.compile(r'\b[KQRBN](?=[a-h]?[1-8]?x?[a-h][1-8])|(?<=[a-h][18]=)[QRBN]')

_cache = {}
_lock = threading.Lock()


def language(value):
    """A supported language code from a header value such as 'es', 'es-MX' or 'pt-BR'; English otherwise."""
    code = (value or '').strip().lower()[:2]
    return code if code in LANGS else DEFAULT


def moves(text, lang):
    """`text` with its chess moves in the language's piece letters: 'Nf3' -> 'Cf3' in Portuguese."""
    letters = MOVE_LETTERS.get(lang)
    return _PIECE.sub(lambda m: letters[m.group()], text) if letters and text else text


def load(path):
    """A JSON overlay file, cached until it changes on disk; {} when missing or broken."""
    path = Path(path)
    try:
        stamp = path.stat().st_mtime_ns
    except OSError:
        return {}
    with _lock:
        hit = _cache.get(path)
        if hit and hit[0] == stamp:
            return hit[1]
    try:
        data = json.loads(path.read_text(encoding='utf-8'))
    except (OSError, json.JSONDecodeError):
        data = {}
    with _lock:
        _cache[path] = (stamp, data if isinstance(data, dict) else {})
    return _cache[path][1]


def content(lang, name):
    """content/<lang>/<name>.json, or {} for English and missing files."""
    return {} if lang == DEFAULT else load(CONTENT_DIR / lang / f'{name}.json')


def message(text, lang):
    """An API message in `lang` (messages are keyed by their English text). One that carries a value
    is keyed with {} in its place: "{} is not installed."."""
    if not isinstance(text, str):
        return text
    known = content(lang, 'messages')
    if text in known:
        return known[text]
    for english, own in known.items():
        if '{}' in english and (found := re.fullmatch('(.+)'.join(map(re.escape, english.split('{}'))), text)):
            return own.format(*found.groups())
    return text


def opening_name(name, lang, table=None):
    """An opening's name in `lang`, part by part: "Sicilian Defense: Najdorf Variation" -> "Defensa Siciliana:
    Variante Najdorf". The English name stays the key everywhere; content/<lang>/openings.json maps each
    part (tools/opening_names.py writes it), and a part it does not know stays English."""
    if not isinstance(name, str) or lang == DEFAULT:
        return name
    known = content(lang, 'openings') if table is None else table
    return ''.join(known.get(part, part) if i % 2 == 0 else part for i, part in enumerate(re.split(r'(: |, )', name)))


def entry(lang, name, key, field, fallback):
    """One translated field of a keyed item (a theme's title...), or the English fallback."""
    value = content(lang, name).get(key, {}).get(field) if lang != DEFAULT else None
    return value if isinstance(value, str) and value.strip() else fallback
