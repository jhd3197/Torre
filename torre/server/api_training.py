"""Routes for training: the day's plan, drills from your games, opening and endgame practice,
puzzles, lessons, the profile and awards, the trainer modes, and the coach's voice packs."""
import os
from functools import lru_cache
from pathlib import Path

import chess

from torre.learning import achievements
from torre.server import appdata
from torre.coaching import coach_home
from torre.coaching import coach_ledger
from torre.coaching import coach_lessons
from torre.coaching import skills
from torre.learning import daily_set
from torre.learning import drill_row
from torre.learning import drills
from torre.learning import endgames
from torre.analysis import engine_service
from torre import jsonio
from torre.learning import lessons
from torre.learning import minigames
from torre.learning import openings
from torre.learning import packs
from torre.learning import puzzles
from torre.learning import story
from torre.learning import story_check
from torre.learning import trainer
from torre.analysis import phases
from torre.analysis import scoring
from torre.analysis.board_view import position
from torre.server.routes import MEDIA_TYPES, BadRequest, Conflict, NotFound, Response, Routes, Unavailable

ROUTES = Routes()
MINE_PER_DAY = 5  # new puzzles from your own games offered in a day's plan


def _once_per_change(name, build):
    """What is worked out by replaying every game, remembered until a game or its analysis changes."""
    return jsonio.memo((name, str(appdata.DATA_DIR)), appdata.stamps('analysis.jsonl', 'games.jsonl', 'played.jsonl'), build)


def _saved_games():
    return {g['id']: g for name in ('games.jsonl', 'played.jsonl') for g in appdata.records(name) if isinstance(g, dict) and g.get('id')}


def drill_deck():
    """Your mistakes and blunders, and the forced mates you let go, in the order they are asked."""
    def build():
        analysis = appdata.records('analysis.jsonl')
        return drills.spread({**drills.missed_mate_cards(analysis, _saved_games()), **drills.build_deck(analysis)})
    return _once_per_change('drill-deck', build)


def slip_deck(skill):
    """The moves in your games where the coach saw this weakness."""
    def build():
        found = {}
        for game_id, rows in coach_ledger.scan_games(appdata.DATA_DIR).items():
            for row in rows:
                owner = skills.skill_for_tag(row['tag'])
                if owner:
                    found.setdefault(owner, {}).setdefault(game_id, set()).add(row['ply'])
        games = _saved_games()
        return {owner: drills.spread(drills.slip_cards(appdata.records('analysis.jsonl'), games, plies)) for owner, plies in found.items()}
    return _once_per_change('slip-decks', build).get(skill, {})


def today_view(now=None):
    """The day's "fix your mistakes" plan, in order: drills from your games (due, then new), missed
    puzzles to retry (puzzles.reviews), then a few new puzzles mined from your games."""
    now = now or drills.now_utc()
    with drills.LOCK:
        deck = _row_view('', drill_deck(), drills.load_state(appdata.DATA_DIR / 'drills.json'), now)
    packs_ = puzzles.load_packs()
    with puzzles.LOCK:
        progress = puzzles.load_state(appdata.DATA_DIR / 'puzzles.json')
    mine = {p['id'] for p in packs_['themes'].get(puzzles.MINE, [])}
    fresh = len(mine - set(progress['puzzles']))
    today = now.date().isoformat()
    tried_today = len({a['id'] for a in progress['history'] if a.get('rated') and a['id'] in mine and a['at'][:10] == today})
    plan = {'drills': {k: deck[k] for k in ('due', 'new', 'new_total', 'total', 'learned', 'mastered', 'next_due')},
            'reviews': puzzles.reviews(packs_, progress, now),
            'mine': {'total': len(mine), 'fresh': fresh, 'today': min(fresh, max(0, MINE_PER_DAY - tried_today))}}
    plan['todo'] = sum(1 for p in deck['row'] if p['status'] in (None, drill_row.MISSED))  # what the Mistakes page asks
    return plan


@lru_cache(maxsize=1)
def _repertoire(data_dir, *stamps):
    return openings.build_repertoire(appdata.records('games.jsonl'), {a['id']: a for a in appdata.records('analysis.jsonl')})


def opening_deck(progress):
    """Repertoire cards from your games (rebuilt when they change) plus the lines you added."""
    return openings.full_deck(_repertoire(appdata.DATA_DIR, *appdata.stamps('games.jsonl', 'analysis.jsonl')), progress)


@lru_cache(maxsize=2)
def _tablebase(directory):
    return endgames.tablebase_probe(Path(directory))


def endgame_probe():
    """Syzygy WDL probing when tablebase files are in SYZYGY_PATH or data/syzygy, else None."""
    return _tablebase(os.environ.get('SYZYGY_PATH') or str(appdata.DATA_DIR / 'syzygy'))


@ROUTES.get('/api/today')
def today(req):
    return today_view()


def _asked(params):
    """(the row's name, its deck) for what the page wants: the day's row, only lesson positions (only=lessons),
    the slips of one weakness (skill=fork), or one part of the game (phase=endgame)."""
    skill, phase = params.get('skill'), params.get('phase')
    if params.get('only') == 'lessons':
        return 'lessons', {}
    if skill:
        if skill not in skills.SKILLS:
            raise NotFound('There is no such skill.')
        return f'skill:{skill}', slip_deck(skill)
    if phase:
        if phase not in phases.PHASES:
            raise NotFound('There is no such part of a game.')
        return f'phase:{phase}', {cid: card for cid, card in drill_deck().items() if card.get('phase') == phase}
    return '', drill_deck()


def _row_cards(name, deck, progress):
    """A scheduled row also asks for the positions of finished lessons."""
    return drills.full_deck(deck, progress) if name in drill_row.SCHEDULED else deck


def _row_view(name, deck, progress, now, row=None, lang='en'):
    """The counts of a deck, its row with how each position went, and the position to answer now. A run about one
    weakness says which."""
    cards, bots = _row_cards(name, deck, progress), appdata.bot_ids()
    row = row or drill_row.load(cards, progress, now, name)
    counts = drills.next_card(deck, progress, now) if name in drill_row.SCHEDULED else drills.queue(deck, progress, now)
    counts.pop('_queue', None)
    asked = drill_row.current(row)
    def place(cid):
        card = cards[cid]
        return {'id': cid, 'status': row['done'].get(cid), 'opponent': card.get('opponent'), 'bot': bots.get(card.get('game_id')),
                'date': card.get('date'), 'lesson': card.get('lesson'), 'lesson_title': card.get('lesson_title')}
    return {**counts, 'card': {**drills.card_view(cards[asked]), 'bot': bots.get(cards[asked].get('game_id'))} if asked else None,
            'row': [place(cid) for cid in row['ids']], 'xp': row['xp'],
            'title': coach_lessons.Lines(lang).skill(name[6:], 'title') if name.startswith('skill:') else None,
            'solved': sum(1 for cid in cards if drills.solved(progress['cards'].get(cid))),
            'more': drill_row.waiting(cards, progress, now, name)}


def _why(card, lang):
    """What went wrong with the move played in the game: the tactic in Rooky's words when there is one, the
    opponent's best answer, and the piece each side could win."""
    if card.get('source') == 'lesson':
        return None
    board = chess.Board(card['fen'])
    why = {'best_wins': scoring.piece_won(board, chess.Move.from_uci(card['best'])), 'reply': None, 'reply_san': None, 'reply_wins': None}
    slip = coach_home.slip(appdata.DATA_DIR, card['game_id'], card['ply'], lang)
    if slip:
        why.update({**{key: slip[key] for key in ('skill', 'kind', 'title', 'line')}, 'rule': (slip['seek'] or {}).get('rule') or slip['idea']})
    best = (appdata.analysis_record(card['game_id']) or {}).get('best_moves') or []
    if card['ply'] < len(best) and best[card['ply']]:
        board.push_san(card['played'])
        reply = chess.Move.from_uci(best[card['ply']])
        if reply in board.legal_moves:
            why.update(reply=reply.uci(), reply_san=board.san(reply), reply_wins=scoring.piece_won(board, reply))
    return why


@ROUTES.get('/api/drills')
def drills_next(req):
    name, deck = _asked({key: req.arg(key) for key in ('only', 'skill', 'phase')})
    with drills.LOCK:
        return _row_view(name, deck, drills.load_state(appdata.DATA_DIR / 'drills.json'), drills.now_utc(), lang=req.lang)


@ROUTES.post('/api/drills/more')
def drills_more(req):
    """The next row, for a player who has finished one and wants to go on."""
    name, deck = _asked(req.payload)
    with drills.LOCK:
        state_path = appdata.DATA_DIR / 'drills.json'
        progress, now = drills.load_state(state_path), drills.now_utc()
        row = drill_row.further(_row_cards(name, deck, progress), progress, now, name)
        if row['ids']:
            drills.save_state(state_path, progress)
        return _row_view(name, deck, progress, now, row, req.lang)


@ROUTES.post('/api/drills/answer')
def drills_answer(req):
    if not engine_service.ENGINE_PATH.exists():
        raise Unavailable('Stockfish is not installed.')
    name, deck = _asked(req.payload)
    with drills.LOCK:
        state_path, card_id = appdata.DATA_DIR / 'drills.json', str(req.payload.get('id'))
        progress = drills.load_state(state_path)
        now = drills.now_utc()
        cards = _row_cards(name, deck, progress)
        row = drill_row.load(cards, progress, now, name)
        result = drills.answer(deck, progress, card_id, str(req.payload.get('move')), engine_service.evaluate, now)
        xp = story.XP_PER_REVIEW if result['correct'] and result['reviewed'] else 0
        row = drill_row.mark(progress, now, name, row, card_id, result['correct'], xp)
        drills.save_state(state_path, progress)
        result = {**result, 'xp': xp, 'why': _why(cards[card_id], req.lang), 'next': _row_view(name, deck, progress, now, row, req.lang)}
    if xp:
        appdata.award_profile_xp(xp)
    return result


@ROUTES.get('/api/openings', '/api/openings/next')
def openings_next(req):
    with openings.LOCK:
        progress = openings.load_state(appdata.DATA_DIR / 'openings.json')
        return openings.next_card(opening_deck(progress), progress, drills.now_utc())


@ROUTES.post('/api/openings/answer', '/api/openings/lines', '/api/openings/lines/delete')
def openings_change(req):
    payload = req.payload
    with openings.LOCK:
        state_path = appdata.DATA_DIR / 'openings.json'
        progress = openings.load_state(state_path)
        now, xp = drills.now_utc(), 0
        if req.path == '/api/openings/answer':
            result = openings.answer(opening_deck(progress), progress, str(payload.get('id')), str(payload.get('move')), now)
            xp = story.XP_PER_REVIEW if result['correct'] and result['reviewed'] else 0
        elif req.path == '/api/openings/lines':
            line = openings.add_line(progress, payload.get('color'), payload.get('line'), now, req.lang)
            missed = payload.get('missed')  # the plies missed when the line was just learned on the board
            if isinstance(missed, list):
                xp = openings.learn_line(progress, line, missed, now) * story.XP_PER_REVIEW
            result = {'line': openings.line_view(line, progress, now)}
        else:
            openings.delete_line(progress, str(payload.get('id')))
            result = {}
        openings.save_state(state_path, progress)
        result = {**result, 'xp': xp, 'next': openings.next_card(opening_deck(progress), progress, now)}
    if xp:
        appdata.award_profile_xp(xp)
    return result


@ROUTES.get('/api/endgames')
def endgames_catalog(req):
    with endgames.LOCK:
        return endgames.catalog(endgames.load_state(appdata.DATA_DIR / 'endgames.json'), req.lang)


@ROUTES.post('/api/endgames/move')
def endgames_move(req):
    # Your move in an endgame: judged, answered by a low-depth Stockfish, and recorded.
    payload = req.payload
    endgame = endgames.BY_ID.get(str(payload.get('id')))
    if endgame is None:
        raise NotFound('Position not found.')
    if not isinstance(payload.get('moves'), list):
        raise BadRequest('"moves" must be a list.')
    if not engine_service.ENGINE_PATH.exists():
        raise Unavailable('Stockfish is not installed.')
    with engine_service.endgame_defender() as engine:
        result = endgames.play(endgame, payload['moves'], endgames.engine_think(engine), endgame_probe())
    with endgames.LOCK:
        state_path = appdata.DATA_DIR / 'endgames.json'
        progress = endgames.load_state(state_path)
        entry = endgames.record(progress, endgame['id'], result, result['used'], endgames.now_utc())
        endgames.save_state(state_path, progress)
    return {**result, 'progress': entry}


@ROUTES.get('/api/puzzles')
def puzzles_catalog(req):
    with puzzles.LOCK:
        packs, progress = puzzles.load_packs(), puzzles.load_state(appdata.DATA_DIR / 'puzzles.json')
        return {**puzzles.catalog(packs, progress, req.lang), 'today': daily_set.summary(packs, progress, puzzles.now_utc())}


@ROUTES.get('/api/puzzles/next')
def puzzles_next(req):
    query = req.query
    with puzzles.LOCK:
        progress = puzzles.load_state(appdata.DATA_DIR / 'puzzles.json')
    try:
        if 'run' in query:  # Streak or Storm: the index-th puzzle of the run, none of this run's again
            found = puzzles.pick_run(puzzles.load_packs(), progress, query['run'][0], int(query.get('index', ['0'])[0]),
                                     [pid for pid in query.get('exclude', [''])[0].split(',') if pid])
        else:
            found = puzzles.pick_next(puzzles.load_packs(), progress, query.get('theme', [puzzles.MIXED])[0], query.get('after', [None])[0])
    except ValueError as exc:
        raise NotFound(str(exc)) from exc
    return {'id': found}


@ROUTES.get('/api/puzzles/today')
def puzzles_today(req):
    return _todays_set(req)


@ROUTES.post('/api/puzzles/today')
def puzzles_another_set(req):  # today's set is done and the player wants more
    return _todays_set(req, more=True)


def _todays_set(req, more=False):
    # torre.sh adds its own puzzle of the day, so the app and the public page show the same one.
    number = req.arg('number')
    with puzzles.LOCK:
        state_path = appdata.DATA_DIR / 'puzzles.json'
        progress = puzzles.load_state(state_path)
        view, changed = daily_set.today(puzzles.load_packs(), progress, puzzles.now_utc(), first=req.arg('first'),
                                        number=int(number) if number.isdecimal() and len(number) < 8 else None, more=more)
        if changed:
            puzzles.save_state(state_path, progress)
    return view


@ROUTES.get('/api/puzzles/(?P<rest>.*)')
def puzzle(req):
    raw = puzzles.load_packs()['by_id'].get(req.path.rsplit('/', 1)[-1])
    if raw is None:
        raise NotFound('Puzzle not found.')
    try:
        view = puzzles.view(raw, req.lang)
    except puzzles.PuzzleError as exc:
        return {'error': f'This puzzle is broken: {exc}'}, 500
    with puzzles.LOCK:
        progress = puzzles.load_state(appdata.DATA_DIR / 'puzzles.json')['puzzles'].get(raw['id'])
    return {**view, 'progress': progress}


@ROUTES.post('/api/puzzles/run')
def puzzles_run(req):  # a finished Streak or Storm: unrated, only the best score is kept
    with puzzles.LOCK:
        state_path = appdata.DATA_DIR / 'puzzles.json'
        progress = puzzles.load_state(state_path)
        result = puzzles.record_run(progress, req.payload.get('mode'), req.payload.get('score'), puzzles.now_utc())
        puzzles.save_state(state_path, progress)
    return result


@ROUTES.get('/api/minigames')
def minigames_record(req):
    with minigames.LOCK:
        return minigames.view(minigames.load_state(appdata.DATA_DIR / minigames.FILE), lessons.now_utc())


@ROUTES.post('/api/minigames/start')
def minigames_start(req):
    with minigames.LOCK:
        path = appdata.DATA_DIR / minigames.FILE
        state = minigames.load_state(path)
        run = minigames.start(state, lessons.now_utc())
        minigames.save_state(path, state)
    return run


@ROUTES.post('/api/minigames/finish')
def minigames_finish(req):
    with minigames.LOCK:
        path = appdata.DATA_DIR / minigames.FILE
        state = minigames.load_state(path)
        result, xp = minigames.finish(state, req.payload, lessons.now_utc())
        minigames.save_state(path, state)
    if xp:
        appdata.award_profile_xp(xp)
    return result


@ROUTES.post('/api/puzzles/attempt')
def puzzles_attempt(req):
    payload = req.payload
    before = appdata.award_counts()
    with puzzles.LOCK:
        state_path = appdata.DATA_DIR / 'puzzles.json'
        progress = puzzles.load_state(state_path)
        result = puzzles.record(puzzles.load_packs(), progress, str(payload.get('id')), payload.get('misses', []),
                                payload.get('hint'), payload.get('revealed'), payload.get('seconds'), puzzles.now_utc())
        set_done = daily_set.finish(puzzles.load_packs(), progress, puzzles.now_utc())
        puzzles.save_state(state_path, progress)
    # A first-attempt solve pays (partial solves count, puzzles.SOLVED_MIN), and so does the last step of today's set.
    xp = (story.XP_PER_PUZZLE if result['rated'] and result['result'] == 'solved' else 0) + (story.XP_PER_SET if set_done else 0)
    if xp:
        appdata.award_profile_xp(xp)
    return {**result, 'xp': xp, 'set_done': set_done, 'improved': achievements.improvements(before, appdata.award_counts(), req.lang)}


def _first_moves():
    loaded, _ = lessons.load_all()
    basics = [lesson for lesson in loaded.values() if lesson['category'] == 'basics']
    check = basics[:story.PLACEMENT_SIZE]
    if [lesson['slug'] for lesson in check] != list(story_check.TASKS):
        raise Unavailable('The Story check is unavailable.')
    return basics, check


@ROUTES.get('/api/story/placement')
def story_positions(req):
    # Every run asks for the same eight skills, each in a position made up for it. Nothing
    # writes to a generated lesson or reuses a previous run's best answers.
    _, check = _first_moves()
    return {'exercises': [{'slug': lesson['slug'], 'title': lessons.localize(lesson, req.lang)['title'],
                           **story_check.exercise(lesson['slug'])} for lesson in check]}


@ROUTES.post('/api/story/placement')
def story_result(req):
    # Each value says whether this exercise was solved on the first try unaided.
    # This is self-assessment only. The ordinary skip action is a separate choice.
    basics, check = _first_moves()
    results = req.payload.get('results')
    if (not isinstance(results, dict) or results.keys() != {lesson['slug'] for lesson in check}
            or not all(isinstance(clean, bool) for clean in results.values())):
        raise BadRequest('Report one result for every Story position.')
    score = sum(results.values())
    with lessons.LOCK:
        progress = lessons.load_state(appdata.DATA_DIR / 'lessons.json')['lessons']
        profile_path = appdata.DATA_DIR / 'profile.json'
        profile = story.load_profile(profile_path)
        profile['storyScore'] = score
        story.save_profile(profile_path, profile)
    remaining = [lesson for lesson in basics if not progress.get(lesson['slug'], {}).get('completed')]
    eligible = [lesson['slug'] for lesson in remaining if results.get(lesson['slug'])]
    upcoming = next((lesson for lesson in remaining if lesson['slug'] not in eligible), None)
    return {'placement': story.placement(score), 'eligible': eligible,
            'next': lessons.localize(upcoming, req.lang)['title'] if upcoming else None}


@ROUTES.get('/api/lessons')
def lessons_catalog(req):
    with lessons.LOCK:
        loaded, problems = lessons.load_all()
        localized = {slug: lessons.localize(lesson, req.lang) for slug, lesson in loaded.items()}
        return lessons.catalog(localized, problems, lessons.load_state(appdata.DATA_DIR / 'lessons.json'))


@ROUTES.get('/api/lessons/(?P<rest>.*)')
def lesson(req):
    slug = req.path.rsplit('/', 1)[-1]
    found = appdata.find_lesson(slug, req.lang)
    if not found:
        raise NotFound('Lesson not found.')
    with lessons.LOCK:
        progress = lessons.load_state(appdata.DATA_DIR / 'lessons.json')['lessons'].get(slug, {})
        ledger = story.load(appdata.DATA_DIR / 'story.json')
    return {**found, 'step': lessons.position(found, progress), 'completed': progress.get('completed'),
            'skipped': bool(progress.get('skipped')), 'stepResults': story.step_results(found, ledger),
            'xpPerStep': story.XP_PER_STEP,
            'stars': story.stars(found, ledger, None if progress.get('skipped') else progress.get('completed'))}


@ROUTES.post('/api/lessons/skip')
def lessons_skip(req):
    # "I already know this", or the lessons a placement check showed you know: marked done, no stars.
    slugs = req.payload.get('slugs')
    if not isinstance(slugs, list) or not slugs or not all(isinstance(s, str) for s in slugs):
        raise BadRequest('"slugs" must be a list of lesson slugs.')
    with lessons.LOCK:
        loaded, _ = lessons.load_all()
        state_path = appdata.DATA_DIR / 'lessons.json'
        progress = lessons.load_state(state_path)
        skipped = [s for s in slugs if not (progress['lessons'].get(s) or {}).get('completed')]
        for slug in slugs:
            lessons.skip(loaded, progress, slug, lessons.now_utc())
        lessons.save_state(state_path, progress)
    return {'skipped': skipped}


@ROUTES.post('/api/lessons/placement')
def lessons_placement(req):
    # A quick check over a category's lessons you have not taken: one position from each.
    category = req.payload.get('category')
    if category not in lessons.CATEGORIES:
        raise BadRequest(f'"category" must be one of {", ".join(lessons.CATEGORIES)}.')
    with lessons.LOCK:
        progress = lessons.load_state(appdata.DATA_DIR / 'lessons.json')
    done = {slug for slug, entry in progress['lessons'].items() if entry.get('completed')}
    slug = coach_lessons.ensure_placement(appdata.DATA_DIR, category, done)
    if slug is None:
        raise Conflict('There is nothing left to check in this section.')
    return {'slug': slug}


@ROUTES.post('/api/lessons/progress')
def lessons_progress(req):
    with lessons.LOCK:
        state_path = appdata.DATA_DIR / 'lessons.json'
        progress = lessons.load_state(state_path)
        slug = str(req.payload.get('slug'))
        found = appdata.find_lesson(slug)
        entry = lessons.record({slug: found} if found else {}, progress, slug, req.payload.get('step'), lessons.now_utc())
        lessons.save_state(state_path, progress)
        return entry


@ROUTES.post('/api/lessons/(?P<slug>.*?)/steps/(?P<step>.*)')
def lesson_step(req):
    found = appdata.find_lesson(req.params['slug'])
    if found is None:
        raise NotFound('Lesson not found.')
    step = next((s for s in found['steps'] if s['id'] == req.params['step']), None)
    if step is None:
        raise NotFound('Step not found.')
    with lessons.LOCK:
        story_path, profile_path = appdata.DATA_DIR / 'story.json', appdata.DATA_DIR / 'profile.json'
        ledger, profile = story.load(story_path), story.load_profile(profile_path)
        result = story.record_step(found, step, ledger, profile, req.payload, lessons.now_utc())
        story.save(story_path, ledger)
        story.save_profile(profile_path, profile)
    if step['kind'] == 'play' and not found.get('coach'):  # its key position becomes an FSRS review card (first time only)
        with drills.LOCK:
            drills_path = appdata.DATA_DIR / 'drills.json'
            progress = drills.load_state(drills_path)
            if drills.add_lesson_card(progress, found, step, drills.now_utc()):
                drills.save_state(drills_path, progress)
    return result


@ROUTES.get('/api/profile')
def profile(req):
    with lessons.LOCK:
        return story.profile_view(story.load_profile(appdata.DATA_DIR / 'profile.json'), lessons.now_utc())


@ROUTES.get('/api/achievements')
def awards(req):
    return {'awards': achievements.board(appdata.award_counts(), req.lang)}


@ROUTES.get('/api/trainer/(?P<rest>.*)')
def trainer_get(req):
    # Learn from your mistakes and guess the move (trainer.py).
    return trainer.get(req.path, req.query, appdata.game_record, appdata.analysis_record, appdata.DATA_DIR)


@ROUTES.post('/api/trainer/(?P<rest>.*)')
def trainer_post(req):
    def engine_call(work):
        with engine_service.analysis() as engine:
            return work(engine)
    return trainer.post(req.path, req.payload, appdata.DATA_DIR,
                        engine_call if engine_service.ENGINE_PATH.exists() else None, position)


@ROUTES.get('/api/packs')
def packs_view(req):
    return packs.view(appdata.DATA_DIR)


@ROUTES.post('/api/packs/install')
def packs_install(req):
    packs.JOB.start(appdata.DATA_DIR, str(req.payload.get('id')))
    return packs.view(appdata.DATA_DIR)


@ROUTES.post('/api/packs/cancel')
def packs_cancel(req):
    packs.JOB.stop()
    return packs.view(appdata.DATA_DIR)


@ROUTES.post('/api/packs/remove')
def packs_remove(req):
    packs.remove(appdata.DATA_DIR, str(req.payload.get('id')))
    return packs.view(appdata.DATA_DIR)


@ROUTES.get('/audio/(?P<rest>.*)')
def audio(req):
    # The coach's recorded lines, from the installed voice pack.
    parts = req.path.split('/')
    target = packs.audio_file(appdata.DATA_DIR, parts[2], parts[3]) if len(parts) == 4 else None
    if target is None:
        raise NotFound('Not found')
    cache = 'public, max-age=86400' if target.suffix == '.mp3' else 'no-store'
    return Response.file(target.read_bytes(), MEDIA_TYPES[target.suffix], cache)
