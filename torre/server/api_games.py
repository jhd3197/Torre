"""Routes for the game archive: listing and opening games, downloads, importing, the background
analysis, Insights and Stats, and the first-run setup."""
import base64
import contextlib
import hashlib
import io
import json
import logging
from datetime import date

import chess
import chess.pgn

import torre
from torre.analysis import analyze
from torre.ai import keys
from torre.server import appdata
from torre.analysis import board_view
from torre.analysis import bot_report
from torre.analysis import turning_point
from torre.coaching import coach_home
from torre.analysis import engine_service
from torre.analysis import limits
from torre.analysis import game_export
from torre.analysis import game_rating
from torre.games import importer, jdm, scoresheets
from torre.games.jdm_portable import MAX_FILES
from torre.server import jobs
from torre import jsonio
from torre.analysis import pgn_export
from torre.learning import puzzles
from torre import translations
from torre.server.routes import BadRequest, NotFound, Response, Routes

ROUTES = Routes()
IMPORT_JOB = importer.JOB
HOSTED_BATCH = 10
MINE_EVERY = 10  # games analyzed between two mining passes, at least
# The background analysis asks for half the cores (the engine budget may give it fewer while
# the board's own engines are busy), leaving the rest for them and the browser.
BACKGROUND_THREADS = min(analyze.MAX_WORKERS, max(1, limits.total_threads() // 2))
SUMMARY_FIELDS = ('id', 'date', 'opponent', 'user_color', 'user_result', 'user_rating', 'opp_rating', 'plies', 'user_accuracy', 'type', 'bot_id')
RESULTS = {1: 'win', .5: 'draw', 0: 'loss'}
FIRST_PAGE = 6
MAX_PAGE = 100
MAX_JDM_BYTES = 20_000_000  # Leave space for base64 under the studio's 30 MB JSON body limit.
MAX_PGN_BYTES = 30_000_000  # Cumulative across all files, after archive decompression.


def _result(game):
    score = game.get('user_result')
    return RESULTS.get(score) if type(score) in (float, int) else None


def _game_day(game):
    try:
        return date.fromisoformat(str(game.get('date')).replace('.', '-')).toordinal()
    except ValueError:
        return None


def _library():
    """(records, overview, revision) of every saved game: imported ones and those against bots."""
    paths = [appdata.DATA_DIR / name for name in ('games.jsonl', 'played.jsonl')]
    revision = tuple(jsonio.stamp(path) for path in paths)
    return jsonio.memo(('library', str(appdata.DATA_DIR)), revision, lambda: _library_snapshot(revision))


def _full_game(game):
    """A game against a bot that counts: no practice, no set-up position, not given up at once."""
    return (_result(game) and game.get('user_color') in ('white', 'black') and game.get('bot_id')
            and not game.get('coached') and game['bot_id'] != 'coach-rooky' and not game.get('phase_elo')
            and (game.get('initialFen') or chess.STARTING_FEN) == chess.STARTING_FEN
            and game['plies'] and not (game.get('resigned') and game['plies'] < 8))


def _bot_form(played):
    """Recent full games, newest first."""
    form = []
    for game in played:
        if not _full_game(game):
            continue
        result, elo = _result(game), game.get('opp_rating')
        # A level-only engine loss can suggest practice but gives no rating to match.
        form.append({'result': result, 'elo': elo if type(elo) is int and 250 <= elo <= 3200 else None})
        if len(form) == 3:
            break
    return form


def _standouts(records):
    """The opponent met most, from two games on, and the win against the strongest one. The newest of equals."""
    met, best = {}, None
    for game in records:
        result, name = _result(game), game.get('opponent')
        if not result or not name or (game.get('type') == 'studio' and not _full_game(game)):
            continue
        rival = met.setdefault(game.get('bot_id') or name, {'opponent': name, 'bot_id': game.get('bot_id'),
                                                            'counts': dict.fromkeys(RESULTS.values(), 0)})
        rival['counts'][result] += 1
        elo = game.get('opp_rating')
        if result == 'win' and type(elo) is int and elo > (best['opp_rating'] if best else 0):
            best = {k: game.get(k) for k in ('id', 'date', 'opponent', 'bot_id', 'opp_rating')}
    rival = max(met.values(), key=lambda one: sum(one['counts'].values()), default=None)
    return {'rival': rival if rival and sum(rival['counts'].values()) > 1 else None, 'best_win': best}


def _library_snapshot(revision):
    """Sort references once per archive revision. Only the visible games need full summaries."""
    # Dates have no time of day, so a game just finished here leads the day's imported ones.
    played = appdata.played_games()
    records = sorted([*played, *appdata.records('games.jsonl')],
                     key=lambda g: g.get('date') or '', reverse=True)
    counts = dict.fromkeys(RESULTS.values(), 0)
    form, rated = [], []
    newest = None
    for game in records:
        result = _result(game)
        if result:
            counts[result] += 1
            if len(form) < 20:
                form.append({k: game.get(k) for k in ('id', 'date', 'opponent', 'user_result', 'type', 'bot_id')})
        if len(rated) < 2:
            try:
                rating = int(game.get('user_rating') or 0)
            except (ValueError, TypeError, OverflowError):
                continue
            if rating > 0:
                # The profile compares the newest rating to the first one over 30 days older.
                day = _game_day(game)
                if not rated:
                    newest = day
                if not rated or (day and newest and day < newest - 30):
                    rated.append({'id': game.get('id'), 'date': game.get('date'), 'user_rating': rating})
    token = hashlib.sha256(repr(revision).encode()).hexdigest()[:20] if any(revision) else '0'
    return records, {'counts': counts, 'form': form, 'rated': rated, 'bot_form': _bot_form(played), **_standouts(records)}, token


def _plain(name):
    """Older bot games only kept the bot's id, so "Granny Rose" also has to find granny-rose."""
    return (name or '').strip().casefold().replace('-', ' ')


def _page_arg(params, key, default, minimum, maximum=None):
    raw = params.get(key, default)
    try:
        if type(raw) is int or (isinstance(raw, str) and raw.isdecimal()):
            value = int(raw)
            if value >= minimum and (maximum is None or value <= maximum):
                return value
    except ValueError:
        pass
    raise BadRequest('Invalid game library page.')


@ROUTES.get('/api/games')
@ROUTES.post('/api/games')
def games(req):
    """Plain GET keeps the complete legacy listing. The app posts page and filter parameters."""
    params = req.payload if req.method == 'POST' else {key: req.arg(key) for key in req.query}
    offset = _page_arg(params, 'offset', 0, 0)
    limit = _page_arg(params, 'limit', FIRST_PAGE, 1, MAX_PAGE)
    if not isinstance(params.get('q', ''), str):
        raise BadRequest('Invalid opponent search.')
    bot = params.get('bot', '')
    if not isinstance(bot, str) or len(bot) > 64:
        raise BadRequest('Invalid bot filter.')
    query = _plain(params.get('q', ''))
    result = params.get('result', 'all')
    if result not in ('all', 'win', 'loss', 'draw'):
        raise BadRequest('Invalid game result filter.')
    records, overview, revision = _library()
    engine = engine_service.ENGINE_PATH.exists()
    if req.method == 'GET' and not params:
        return {'games': [{k: g.get(k) for k in SUMMARY_FIELDS} for g in records], 'engine': engine}
    counts = dict.fromkeys(RESULTS.values(), 0)
    if bot or query or result != 'all':
        page = []
        matched = 0
        for game in records:
            if bot:
                if game.get('bot_id') != bot:
                    continue
                if _result(game):
                    counts[_result(game)] += 1
            if result != 'all' and _result(game) != result:
                continue
            if query and query not in _plain(game.get('opponent')):
                continue
            if offset <= matched < offset + limit:
                page.append(game)
            matched += 1
    else:
        page = records[offset:offset + limit]
        matched = len(records)
    listed = [{k: g.get(k) for k in SUMMARY_FIELDS} for g in page]
    if params.get('diary'):
        listed = [{**row, 'diary': _diary(game)} for row, game in zip(listed, page)]
    data = {'games': listed, 'engine': engine, 'total': len(records), 'matched': matched, 'revision': revision}
    if bot:
        data['counts'] = counts  # the whole record against this bot, whatever the other filters
    elif not offset and not query and result == 'all':
        data['overview'] = overview
    return data


def _diary(game):
    """What the diary shows of one listed game: the last position, how it ended, and what decided it."""
    analysis = appdata.analysis_record(game['id'])
    def build():
        return {**(turning_point.ending(game) or {}), 'accuracy': (analysis or {}).get('accuracy'),
                'turn': turning_point.find(game, analysis) if analysis else None}
    return jsonio.memo(('diary', str(appdata.DATA_DIR), game['id']), appdata.stamps('games.jsonl', 'played.jsonl', 'analysis.jsonl'), build)


def _game(game_id):
    game = appdata.game_record(game_id)
    if not game:
        raise NotFound('Game not found.')
    return game


@ROUTES.get('/api/games/(?P<rest>.*)/coach')
def game_coach(req):
    return coach_home.game(appdata.DATA_DIR, req.path.split('/')[-2], req.lang)


@ROUTES.get('/api/games/(?P<rest>.*)/export')
def game_download(req):
    game_id = req.path.split('/')[-2]
    game = _game(game_id)
    report = game_export.game_report(game['pgn'], appdata.analysis_record(game_id), record=game)
    data = (json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False) + '\n').encode('utf-8')
    return Response.file(data, 'application/json; charset=utf-8',
                         disposition=f'attachment; filename="{game_export.filename(report)}"')


def _scoresheet_download(data, name, compressed, *, library=False):
    size = len(data)
    content_type = 'application/x-chess-pgn; charset=utf-8'
    if compressed:
        data = jdm.pack_library(data) if library else jdm.pack_pgn(data, name)
        name = name.removesuffix('.pgn') + '.jdm'
        content_type = 'application/x-chess-jdm'
    response = Response.file(data, content_type, disposition=f'attachment; filename="{name}"')
    response.headers.append(('X-Torre-Pgn-Bytes', str(size)))
    return response


@ROUTES.get('/api/library/export.pgn', '/api/library/export.jdm')
def library_export(req):
    """Back up all saved standard games, independent of pagination or search filters."""
    data, _ = scoresheets.library_pgn(appdata.DATA_DIR)
    return _scoresheet_download(data, 'games.pgn', req.path.endswith('.jdm'), library=True)


@ROUTES.post('/api/library/compact')
def library_compact(req):
    from torre.games import library_storage
    try:
        return library_storage.compact(appdata.DATA_DIR)
    except ValueError as exc:
        raise BadRequest('The library could not be compacted. Check your game files.') from exc


@ROUTES.get('/api/games/(?P<rest>.*)/pgn', '/api/games/(?P<rest>.*)/jdm')
def game_pgn(req):
    game_id = req.path.split('/')[-2]
    game = _game(game_id)
    text = pgn_export.annotated_pgn(game['pgn'], appdata.analysis_record(game_id))
    name = pgn_export.filename(chess.pgn.read_game(io.StringIO(text)).headers)
    return _scoresheet_download(text.encode(), name, req.path.endswith('/jdm'))


@ROUTES.get('/api/games/(?P<rest>.*)')
def game_detail(req):
    game_id = req.path.rsplit('/', 1)[-1]
    game = _game(game_id)
    analysis = appdata.analysis_record(game_id)
    if analysis and not analyze.current(analysis, game):
        analysis = None
    detail = board_view.with_clocks(board_view.parse_pgn(game['pgn']), game)
    card = _phase_card(detail, game, analysis)
    return {**detail, 'record': game, 'analysis': analysis, 'phases': card and card['phases'],
            'phase_starts': card and card['starts'], 'rating': game_rating.for_game(game, analysis) if analysis else None}


def _phase_card(detail, game, analysis):
    """Accuracy, errors and a grade by phase for you ('you') and your opponent ('bot'), and the
    ply each phase starts at, from the stored evals (bot_report.report); None until analysed."""
    evals = (analysis or {}).get('evals') or []
    ucis = [m['uci'] for m in detail['moves']]
    if game.get('user_color') not in ('white', 'black') or len(evals) != len(ucis) + 1:
        return None
    try:
        return bot_report.report(detail['initialFen'], ucis, game['user_color'], evals, grades=analysis.get('move_grades'))
    except (ValueError, TypeError):
        return None


@ROUTES.get('/api/insights')
def insights(req):
    # The dispatcher treats bare None as an unmatched route. An empty library is JSON null.
    return appdata.current_insights(), 200


@ROUTES.get('/api/findings')
def what_games_say(req):
    """What the saved games say, for the Insights page (findings.py)."""
    from torre.analysis import findings
    return jsonio.memo(('findings', str(appdata.DATA_DIR), req.lang), appdata.stamps('games.jsonl', 'played.jsonl', 'analysis.jsonl'),
                       lambda: findings.build(appdata.DATA_DIR, req.lang))


@ROUTES.get('/api/insights/moves')
def move_examples(req):
    from torre.analysis import move_examples as examples, scoring
    grade = req.arg('grade')
    if grade and grade not in scoring.GRADES:
        raise BadRequest('Unknown move grade.')
    days = req.arg('days', '0')
    if days not in ('0', '30', '183'):
        raise BadRequest('Invalid date range.')
    offset = _page_arg({'offset': req.arg('offset', '0')}, 'offset', 0, 0)
    return examples.page(appdata.DATA_DIR, grade, int(days), req.arg('standard') != '1', offset)


@ROUTES.get('/api/stats')
def stats(req):
    return appdata.current_stats()


@ROUTES.post('/api/import')
def import_pgn(req):
    return board_view.parse_pgn(req.payload.get('pgn', ''))


@ROUTES.post('/api/export')
def export_game(req):
    payload = req.payload
    game = chess.pgn.Game.from_board(board_view.position(payload))
    headers = payload.get('headers') or {}
    for key in ('White', 'Black', 'Date', 'Result', 'TimeControl', 'Termination'):
        if key in headers:
            value = headers[key]
            if not isinstance(value, str) or len(value) > 200 or any(c in value for c in '\r\n"'):
                raise BadRequest('Invalid game header.')
            game.headers[key] = value
    report = game_export.game_report(str(game) + '\n', timings=payload.get('timings'),
                                     record={'user_color': payload.get('playerColor')})
    return {'filename': game_export.filename(report), 'report': report}


# --- the background analysis ----------------------------------------------------------

def _archive():
    return appdata.DATA_DIR / 'games.jsonl', appdata.DATA_DIR / 'analysis.jsonl'


class AnalysisJob(jobs.BackgroundJob):
    """Analyzes the archive's pending games (analyze.analyze_archive), mining puzzles as it goes."""
    busy_message = 'The analysis is already running.'
    label = 'The background analysis'

    def __init__(self):
        super().__init__({'running': False, 'total': 0, 'done': 0, 'failed': 0, 'current': None, 'error': None})
        self.stopped_by_user = False

    def status(self):
        state = super().status()
        if not state['running']:
            games, _, outdated = analyze.pending(*_archive())
            state.update(remaining=len(games), outdated=outdated)
        state['engine'] = engine_service.ENGINE_PATH.exists()
        if keys.hosted():
            state['batchLimit'] = HOSTED_BATCH
        return state

    def start(self):
        if not engine_service.ENGINE_PATH.exists():
            raise ValueError('Stockfish is not installed.')
        games, _, _ = analyze.pending(*_archive())
        if keys.hosted():
            # The bound is enforced here even for old clients or direct API requests.
            games = games[:HOSTED_BATCH]
        if not games:
            return
        self.launch({'running': True, 'total': len(games), 'done': 0, 'failed': 0, 'current': None, 'error': None}, games)
        self.stopped_by_user = False

    def stop(self):
        super().stop()
        self.stopped_by_user = True  # no automatic restart until the user starts it again

    def work(self, games):
        threads = 1 if keys.hosted() else BACKGROUND_THREADS
        analyze.analyze_archive(games, engine_service.ENGINE_PATH, *_archive(), puzzles.MINE_FILE,
                                threads=threads, batch=max(MINE_EVERY, 4 * threads), progress=self._progress,
                                mine_limit=HOSTED_BATCH if keys.hosted() else None,
                                on_mine=self._mined, should_stop=lambda: self.stopping)

    def finished(self):
        self.update(current=None)

    def _progress(self, index, game, result, error):
        with self.lock:
            self.state['done'] = index
            self.state['failed'] += 1 if error else 0
            self.state['current'] = {'opponent': game.get('opponent'), 'date': game.get('date')}

    def _mined(self, stage, value):
        """Turning the new analyses into puzzles from the player's own games (my_puzzles.py)."""
        if stage == 'start':
            self.update(current={'mining': True})
        elif stage == 'failed':  # a failed mine never hides the analysis itself
            logging.getLogger(__name__).error('Mining puzzles from the new analyses failed', exc_info=value)
            self.update(mine_error=str(value) or type(value).__name__)
        else:
            pack, mined = value
            with self.lock:
                self.state['puzzles_mined'] = self.state.get('puzzles_mined', 0) + mined
                self.state['my_puzzles'] = len(pack['puzzles'])
                self.state['current'] = None


ANALYSIS_JOB = AnalysisJob()


def auto_enabled():
    """Whether new games are analyzed without a click: the host allows it and the player's
    setting is on. "Analyze all" works either way."""
    return limits.background_analysis() and appdata.read_settings().get('auto_analyze') is not False


def auto_analyze():
    """Start analyzing unanalyzed games in the background, unless turned off in settings or by
    TORRE_BACKGROUND_ANALYSIS=0 (a shared host), already running, stopped by the user this session, or without Stockfish. True when it started."""
    if not auto_enabled() or ANALYSIS_JOB.stopped_by_user or not engine_service.ENGINE_PATH.exists():
        return False
    if ANALYSIS_JOB.busy() or not analyze.pending(*_archive())[0]:
        return False
    try:
        ANALYSIS_JOB.start()
    except jobs.JobBusy:
        return False
    return True


# --- importing --------------------------------------------------------------------------

def import_view(status, lang):
    """The import job for the page, with each unreadable game's reason in the page's language."""
    return {**status, 'failed': [{**f, 'error': translations.message(f.get('error'), lang)} for f in status.get('failed', [])]}


@ROUTES.get('/api/import/status')
def import_status(req):
    return import_view(IMPORT_JOB.status(), req.lang)


@ROUTES.post('/api/import/fetch')
def import_fetch(req):
    payload = req.payload
    IMPORT_JOB.fetch(payload.get('source'), payload.get('username'), payload.get('since'),
                     _archive()[0], on_success=appdata.remember_account)
    return import_view(IMPORT_JOB.status(), req.lang)


def _import_files(files):
    """Validate the entire batch before changing aliases or replacing a previous preview."""
    choose = 'Choose a PGN or JDM file or paste a game.'
    if not isinstance(files, list) or not files:
        raise importer.ImportProblem(choose)
    remaining, compressed, members = MAX_PGN_BYTES, MAX_JDM_BYTES, MAX_FILES
    for item in files:
        if not isinstance(item, dict) or ('text' in item) == ('jdm' in item):
            raise importer.ImportProblem(choose)
        if 'text' in item:
            text = item['text']
            if not isinstance(text, str):
                raise importer.ImportProblem(choose)
            remaining -= len(text.encode('utf-8'))
            if remaining < 0:
                raise importer.ImportProblem('Import at most 30 MB of game text at a time.')
            yield str(item.get('name') or 'file'), text, False
            continue
        encoded = item['jdm']
        if not isinstance(encoded, str) or not encoded:
            raise importer.ImportProblem('Invalid or damaged JDM archive.')
        if len(encoded) > 4 * ((compressed + 2) // 3):
            raise importer.ImportProblem('Import at most 20 MB of JDM files at a time.')
        try:
            data = base64.b64decode(encoded, validate=True)
        except ValueError:
            raise importer.ImportProblem('Invalid or damaged JDM archive.') from None
        compressed -= len(data)
        if compressed < 0:
            raise importer.ImportProblem('Import at most 20 MB of JDM files at a time.')
        # Tiny or empty PGNs still carry a filename and a table entry per member.
        decoded = jdm.read_archive(data, remaining)
        members -= len(decoded)
        if members < 0:
            raise importer.ImportProblem('JDM archive is too large.')
        for name, raw in decoded.items():
            remaining -= len(raw)
            if remaining < 0:
                raise importer.ImportProblem('Import at most 30 MB of game text at a time.')
            yield name, jdm._pgn_text(raw), True


@ROUTES.post('/api/import/files')
def import_files(req):
    """Parse uploaded files into the import preview, or ask which player you are."""
    if IMPORT_JOB.busy():
        raise jobs.JobBusy(IMPORT_JOB.busy_message)
    files = list(_import_files(req.payload.get('files')))
    me = req.payload.get('me')
    alias = me.strip() if isinstance(me, str) else ''
    names = appdata.my_names()
    if alias:
        names.add(alias.lower())
    pgn_text = '\n'.join(text for _, text, archive in files if archive or not text.lstrip().startswith('{'))
    players = importer.pgn_players(pgn_text)
    if players and not any(name.lower() in names for name, _ in players):
        status = {**IMPORT_JOB.status(), 'phase': 'choose', 'players': [{'name': n, 'games': c} for n, c in players[:12]]}
        return import_view(status, req.lang)
    records, failed = [], []
    for name, text, archive in files:
        if archive:
            found, broken = importer.pgn_games(text, names)
            broken = [{**f, 'where': f"{name} {f['where']}"} for f in broken]
        else:
            found, broken = importer.read_file(name, text, names)
        records += found
        failed += broken
    if not records and not failed:
        raise importer.ImportProblem('No games were found in this file.')
    IMPORT_JOB.load(records, failed, _archive()[0], source='file')
    if alias and records:
        appdata.remember_alias(alias)
    return import_view(IMPORT_JOB.status(), req.lang)


@ROUTES.post('/api/import/link')
def import_link(req):
    """One game from its chess.com or Lichess link, saved to the library: its id, to open its
    review, or the two players when the page must ask which one you were."""
    payload = req.payload
    me = payload.get('me')
    accounts = appdata.setup_state()['accounts']
    try:
        record = importer.link_game(payload.get('url'), appdata.my_names(), me, accounts.get('chesscom'))
    except importer.ChooseSide as choose:
        return {'choose': choose.players}
    if isinstance(me, str) and me.strip():
        appdata.remember_alias(me.strip())
    added, _ = importer.append([record], _archive()[0])
    if added:
        auto_analyze()
    return {'id': record['id'], 'added': bool(added)}


@ROUTES.post('/api/import/commit')
def import_commit(req):
    ids = req.payload.get('ids')
    if not isinstance(ids, list):
        raise BadRequest('"ids" must be a list.')
    result = IMPORT_JOB.commit(ids, _archive()[0])
    if result.get('added'):
        auto_analyze()  # new games become drills and puzzles without a click
    return import_view(result, req.lang)


@ROUTES.post('/api/import/cancel')
def import_cancel(req):
    IMPORT_JOB.cancel()
    return import_view(IMPORT_JOB.status(), req.lang)


@ROUTES.get('/api/analysis')
def analysis_status(req):
    return {**ANALYSIS_JOB.status(), 'auto': auto_enabled()}


@ROUTES.post('/api/analysis/start')
def analysis_start(req):
    with contextlib.suppress(jobs.JobBusy):  # already running: the page just shows it
        ANALYSIS_JOB.start()
    return ANALYSIS_JOB.status()


@ROUTES.post('/api/analysis/stop')
def analysis_stop(req):
    ANALYSIS_JOB.stop()
    return ANALYSIS_JOB.status()


@ROUTES.post('/api/settings/auto-analyze')
def auto_analyze_setting(req):
    enabled = req.payload.get('enabled')
    appdata.update_settings(lambda s: s.__setitem__('auto_analyze', bool(enabled)))
    if enabled:
        auto_analyze()
    return {**ANALYSIS_JOB.status(), 'auto': auto_enabled()}


@ROUTES.get('/api/setup')
def setup(req):
    return appdata.setup_state()


@ROUTES.post('/api/setup')
def setup_answer(req):
    appdata.update_settings(lambda s: s.__setitem__('onboarded', bool(req.payload.get('onboarded', True))))
    return appdata.setup_state()


def release_notes(text):
    """The newest release in RELEASE_NOTES.md: its title, date and opening paragraph."""
    lines = text.splitlines()
    heading = next((line[2:].strip() for line in lines if line.startswith('# ')), '')
    title, _, date = heading.partition(' — ')
    start = next((i for i, line in enumerate(lines) if line.startswith('# ')), len(lines)) + 1
    paragraph = []
    for line in lines[start:]:
        if line.startswith('#') or (not line.strip() and paragraph):
            break
        if line.strip():
            paragraph.append(line.strip())
    return {'title': title.strip(), 'date': date.strip() or None, 'summary': ' '.join(paragraph)}


@ROUTES.get('/api/about')
def about(req):
    """Settings → About: the app's version, where its data lives, and what the latest release changed."""
    notes = appdata.ROOT / 'RELEASE_NOTES.md'  # in a source checkout; an installed package has none
    return {
        'name': 'Torre', 'version': torre.__version__, 'dataDir': str(appdata.DATA_DIR),
        'release': release_notes(notes.read_text(encoding='utf-8')) if notes.exists() else None,
    }
