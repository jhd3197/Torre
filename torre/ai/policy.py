"""Whose AI this Torre uses, set by whoever runs it (in the environment, read on every call):

  TORRE_AI=own    each player connects their own models, logins or keys (the default)
  TORRE_AI=off    no AI: no model is asked, and nothing offers to set one up
  TORRE_AI=host   the host provides it, and players choose among its models:
    TORRE_AI_HOST_URL      an OpenAI-compatible address, such as http://127.0.0.1:1984/v1
    TORRE_AI_HOST_KEY      this studio's own key for that address
    TORRE_AI_HOST_MODELS   the models on offer as provider/name, comma separated, the default first

Any other value, or a host setup with a part missing, is off: a typo never opens what the host
meant to close. A studio serves one player, so a host with plans starts each player's studio with
the values of their plan. The limits belong to the address: it answers 402 once a key has used its
share, and 429 when it asks too fast, and Torre tells the player so (calls.message). A player's saved keys stay in their
data folder, unused, until the host goes back to "own".
"""
import os
from typing import NamedTuple

OWN, OFF, HOST = 'own', 'off', 'host'
ENV = 'TORRE_AI'
URL_ENV, KEY_ENV, MODELS_ENV = 'TORRE_AI_HOST_URL', 'TORRE_AI_HOST_KEY', 'TORRE_AI_HOST_MODELS'

TURNED_OFF = 'AI is turned off on this Torre.'
NOT_OFFERED = 'This model is not one of those included here. Pick another in Settings > AI.'


class Host(NamedTuple):
    url: str
    key: str
    models: tuple


def _env(name):
    return os.environ.get(name, '').strip()


def host():
    """The host's address, key and models, or None unless TORRE_AI=host and all three are set."""
    if _env(ENV).lower() != HOST:
        return None
    named = [m.strip() for m in _env(MODELS_ENV).split(',')]
    found = Host(_env(URL_ENV).rstrip('/'), _env(KEY_ENV), tuple(dict.fromkeys(m for m in named if '/' in m.strip('/'))))
    return found if all(found) else None


def mode():
    """OWN, OFF or HOST."""
    wanted = _env(ENV).lower()
    if wanted in ('', OWN):
        return OWN
    return HOST if host() else OFF


def refusal(model):
    """Why `model` may not be asked here, for the player, or None when it may."""
    current = mode()
    if current == OFF:
        return TURNED_OFF
    return NOT_OFFERED if current == HOST and model not in host().models else None


def driver(model):
    """A Prompture driver that asks the host's address for `model`."""
    from prompture.drivers.openai_compatible_driver import OpenAICompatibleDriver
    url, key, _ = host()
    return OpenAICompatibleDriver(endpoint=url, api_key=key, model=model)
