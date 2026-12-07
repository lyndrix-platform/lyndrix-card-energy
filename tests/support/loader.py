"""``entrypoint.py`` imported the way the core imports it: by path, as a module of its own."""

from __future__ import annotations

import importlib.util
import sys
from types import ModuleType

from tests.conftest import REPO_ROOT

_NAME = "_card_energy_under_test"


def load_entrypoint(*, fresh: bool = False) -> ModuleType:
    if fresh:
        sys.modules.pop(_NAME, None)
    if _NAME not in sys.modules:
        spec = importlib.util.spec_from_file_location(_NAME, REPO_ROOT / "entrypoint.py")
        assert spec is not None and spec.loader is not None
        module = importlib.util.module_from_spec(spec)
        sys.modules[_NAME] = module
        spec.loader.exec_module(module)
    return sys.modules[_NAME]
