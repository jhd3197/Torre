"""Asking a model: the one way every Torre feature calls an AI, so they share the key, the
options and the errors.

- ask(): a reply shaped like a pydantic schema (the coach's advice, explanations, reviews).
- driver(): a Prompture driver for code that drives a model itself (the Arena's chess harness).
- options(): the call options, the same everywhere: room for the answer, one timeout, the
  reasoning effort in the one word Prompture takes, and no thinking for local models where
  thinking only makes a short answer slow.
- test(): one tiny call, to check that a model answers.

Where the host provides the AI (policy.py), every call goes to its address with its key.

Errors come back as AiError (a RuntimeError, so callers that catch those keep working), with a
message for the player and never a key.
"""
import logging
import re
import time

from torre.ai import keys, policy, runtime

log = logging.getLogger(__name__)

TIMEOUT_S = 300
TEST_TIMEOUT_S = 120
# What the player hears when the host's address refuses, in place of its status and address.
LIMIT = 'You have used all the AI included for now. You can ask again when it renews.'
BUSY = 'That is a lot of questions at once. Wait a minute, then ask again.'
UNREACHABLE = 'The AI did not answer. Try again in a moment.'


class AiError(RuntimeError):
    """The model could not be asked or did not answer; the message is for the player."""


def options(model, *, max_tokens=2000, timeout=TIMEOUT_S, effort=None, think=None):
    """The call options for `model`. `effort` is passed both as Prompture's neutral "effort" and
    as OpenAI's "reasoning_effort", so an older Prompture still hears it on either provider."""
    out = {'max_tokens': max_tokens, 'timeout': timeout}
    if effort:
        out.update(effort=effort, reasoning_effort=effort)
    if think is None:
        think = not model.startswith(('ollama/', 'lmstudio/'))  # a local reasoning model is far faster without thinking
    if not think and model.startswith('ollama/'):
        out['think'] = False
    return out


def require(model):
    """Raise AiError unless `model` can be asked here."""
    if policy.mode() == policy.OFF:
        raise AiError(policy.TURNED_OFF)
    if not runtime.prompture_installed():
        raise AiError(runtime.MISSING_PROMPTURE)
    if not model:
        raise AiError(runtime.NO_MODEL)
    refused = policy.refusal(model)
    if refused:
        raise AiError(refused)


def message(error):
    """A provider's error as one short line for the player, without anything that looks like a key.
    From the host's address, what it means for the player: the details go to the log."""
    text = str(error).strip().splitlines()[0] if str(error).strip() else type(error).__name__
    if policy.mode() == policy.HOST and re.search(r'https?:|request failed', text):
        log.warning('The host AI did not answer: %s', text)
        status = re.search(r'\b(402|429)\b', text)
        return UNREACHABLE if not status else LIMIT if status[1] == '402' else BUSY
    return re.sub(r'(sk|key|token)[-_A-Za-z0-9]{12,}', '…', text)[:300]


def ask(schema, model, text, *, data_dir=None, **option_args):
    """`model`'s reply shaped like the pydantic `schema`, as a dict. Raises AiError."""
    require(model)
    if policy.mode() == policy.HOST:
        return _ask_host(schema, model, text, option_args)
    from prompture import extract_with_model
    key = keys.key_for(data_dir or runtime.DATA_DIR, model)
    extra = {'api_key': key} if key else {}
    try:
        result = extract_with_model(schema, text, model, options=options(model, **option_args), max_retries=2, **extra)
    except AiError:
        raise
    except Exception as error:  # a provider's own errors: no credit, refused key, cut off, not JSON...
        raise AiError(message(error)) from error
    out = result['model'] if isinstance(result, dict) else result
    return out.model_dump()


def _ask_host(schema, model, text, option_args):
    """ask() through the host's address."""
    from prompture import extract_and_jsonify
    try:
        result = extract_and_jsonify(text, schema.model_json_schema(), driver=policy.driver(model),
                                     model_name=f'openai_compatible/{model}', options=options(model, **option_args))
        return schema.model_validate(result['json_object']).model_dump()
    except Exception as error:  # over the limit, refused key, not JSON, or not the shape asked for
        raise AiError(message(error)) from error


def driver(model, data_dir=None):
    """A Prompture driver for `model` with the saved key (or the host's), or None to let Prompture
    build its own."""
    require(model)
    if policy.mode() == policy.HOST:
        return policy.driver(model)
    key = keys.key_for(data_dir or runtime.DATA_DIR, model)
    if not key:
        return None
    from prompture.drivers import get_driver_for_model
    return get_driver_for_model(model, api_key=key)


def test(model, data_dir=None):
    """{'ok', 'seconds', 'reply' | 'error'}: one short question, to check the model answers."""
    started = time.monotonic()
    try:
        chosen = driver(model, data_dir)
        if chosen is None:
            from prompture.drivers import get_driver_for_model
            chosen = get_driver_for_model(model)
        reply = chosen.generate_messages([{'role': 'user', 'content': 'Reply with the single word: ready'}],
                                         options(model, max_tokens=200, timeout=TEST_TIMEOUT_S))
        text = (reply.get('text') or '').strip()
        if not text:
            raise AiError('The model answered with nothing.')
        return {'ok': True, 'seconds': round(time.monotonic() - started, 1), 'reply': text[:80]}
    except Exception as error:
        return {'ok': False, 'seconds': round(time.monotonic() - started, 1), 'error': message(error)}
