"""A minimal stand-in for ``core.api``.

Used on a bare checkout, and by the host checkout the tests load (``tests/support/host.py``). It covers exactly the
names this plugin and the host's card-package code import from the core, so a new import fails loudly here instead of
being papered over.
"""

import logging
import sys
import types
from types import SimpleNamespace


def install_core_stub() -> None:
    from pydantic import BaseModel, ConfigDict

    class _Loose(BaseModel):
        model_config = ConfigDict(extra="allow")

    class ModuleManifest(_Loose):
        id: str
        name: str
        version: str

    class PluginHealthStatus(_Loose):
        status: str = "unknown"

    api = types.ModuleType("core.api")
    api.ModuleManifest = ModuleManifest
    api.PluginHealthStatus = PluginHealthStatus
    api.get_logger = logging.getLogger
    # The host's model package imports it (app/model/database.py) although the card helpers never use a database.
    api.db_instance = SimpleNamespace(engine=None, SessionLocal=None, is_connected=False)
    core = types.ModuleType("core")
    core.__path__ = []  # type: ignore[attr-defined]
    core.api = api  # type: ignore[attr-defined]
    sys.modules["core"] = core
    sys.modules["core.api"] = api
