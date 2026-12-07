"""Test bootstrap.

The suite runs in two places:

* inside a core checkout (``PYTHONPATH=<core>/app``) against the real ``core.api`` - ``core.services`` must be
  imported first there (circular import in lyndrix-core);
* on a bare checkout. Then a minimal stand-in for ``core.api`` is installed (``tests/core_stub.py``).

The host's helpers (``app/testing/card_pack.py``) come from a checkout of the host plugin that
``EDASH_HOST_PATH`` points at; tests that need it are skipped with a message when it is not set.
"""

import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

try:  # pragma: no cover - only with a core on the path
    import core.services  # noqa: F401

    HAVE_CORE = True
except Exception:
    HAVE_CORE = False

from tests.core_stub import install_core_stub  # noqa: E402

if not HAVE_CORE:
    install_core_stub()

__all__ = ["HAVE_CORE", "REPO_ROOT"]
