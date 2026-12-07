"""The host plugin's test helpers, loaded from the checkout ``EDASH_HOST_PATH`` points at.

The host is a Python package called ``app`` - like this plugin. So it is loaded under another name
(``edash_host_app``); its relative imports keep working. Without the variable the tests that need it are skipped
with a message that says so.
"""

from __future__ import annotations

import importlib
import importlib.util
import os
import sys
from pathlib import Path
from types import ModuleType

ENV = "EDASH_HOST_PATH"
_ALIAS = "edash_host_app"


def host_path() -> Path | None:
    value = os.environ.get(ENV)
    if not value:
        return None
    path = Path(value)
    return path if (path / "app" / "testing" / "card_pack.py").is_file() else None


def skip_reason() -> str:
    if not os.environ.get(ENV):
        return f"{ENV} is not set: point it at a checkout of lyndrix-plugin-extended-dashboards (card package helpers)"
    return f"{ENV}={os.environ[ENV]} has no app/testing/card_pack.py (needs a host with card package support)"


def card_pack() -> ModuleType:
    """The host's ``app.testing.card_pack`` (``CardPackHarness``, ``check_cards_file``)."""
    root = host_path()
    assert root is not None, skip_reason()
    if _ALIAS not in sys.modules:
        package_dir = root / "app"
        spec = importlib.util.spec_from_file_location(
            _ALIAS, package_dir / "__init__.py", submodule_search_locations=[str(package_dir)]
        )
        assert spec is not None and spec.loader is not None
        module = importlib.util.module_from_spec(spec)
        sys.modules[_ALIAS] = module
        sys.dont_write_bytecode = True  # never write .pyc files into the host checkout
        spec.loader.exec_module(module)
    return importlib.import_module(f"{_ALIAS}.testing.card_pack")
