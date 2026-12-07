"""lyndrix-card-energy - card package for Extended Dashboards.

A card package is a plugin without an API of its own. It contributes card types: a schema file the host
validates dashboards against (``app/cards.json``) and a browser bundle with the components
(``app/ui/static/ui_bundle.js``, built from ``app/ui/react``). The only thing that happens here is the
announcement on the event bus, as described in the host's ``docs/card-contract.md``:

  host    -> dash:cards_discover {}                         at host start and after every host reload
  package -> dash:cards {plugin, version, cards}            at own start and as the answer to a discover
  package -> dash:cards_bye {plugin}                        on stop

Everything stays inside one instance (never ``cluster=True``): every instance has the same plugins loaded and
announces for itself. Without the host the plugin loads and stays idle - nobody listens, nothing breaks.

Layout
------
  entrypoint.py            manifest and bus wiring only
  app/cards.json           the card types with their schemas - the single source (read here, imported by the bundle)
  app/ui/react/            the browser components (TypeScript)
  app/ui/static/           the built bundle, committed (the core's installer builds nothing)
  locales/                 card_energy.<lang>.json - texts of the cards, served by the core to the browser
"""

import asyncio
import copy
import json
from pathlib import Path

from core.api import ModuleManifest, PluginHealthStatus

PLUGIN_ID = "lyndrix.card.energy"
HOST_PLUGIN_ID = "lyndrix.plugin.extended_dashboards"
CARDS_FILE = Path(__file__).resolve().parent / "app" / "cards.json"

TOPIC_DISCOVER = "dash:cards_discover"
TOPIC_CARDS = "dash:cards"
TOPIC_BYE = "dash:cards_bye"

manifest = ModuleManifest(
    # id and version stay string literals: the core's installer reads both statically from this file
    # (identity check, recorded version).
    id="lyndrix.card.energy",
    name="Energy Cards",
    version="0.1.0",
    description="Energy cards for Extended Dashboards: the energy-flow card shows where power flows right now.",
    author="Lyndrix",
    icon="bolt",
    type="PLUGIN",
    kind="card",
    tags=["energy", "dashboard"],
    min_core_version="1.13.0",
    # The host takes the announcement; without it this plugin loads and stays idle.
    dependencies=[{"id": HOST_PLUGIN_ID, "version_constraint": ">=0.3.0"}],
    auto_enable_on_install=False,
    repo_url="https://github.com/lyndrix-platform/lyndrix-card-energy",
    placement="any",
    # Texts of the cards (locales/card_energy.<lang>.json) go into the core's client catalog.
    i18n_namespace="card_energy",
    # react_ui says "this plugin ships a bundle" and keeps the plugin off the launchpad's headless list. There is
    # no react_routes entry on purpose: no page, no sidebar entry. The core mounts app/ui/static in any case.
    react_ui=True,
    permissions={
        "subscribe": [TOPIC_DISCOVER],
        "emit": [TOPIC_CARDS, TOPIC_BYE],
    },
)


class _State:
    """What one load of the plugin knows. Replaced by every ``setup()``."""

    def __init__(self) -> None:
        self.cards: dict | None = None
        self.error: str | None = None
        self.announced = 0

    def announce(self, ctx) -> None:
        """Send the announcement. A fresh copy each time: every subscriber of the bus gets the same object."""
        if self.cards is None:
            return  # still loading: the start-up announcement follows as soon as the file is read
        ctx.emit(TOPIC_CARDS, {"plugin": PLUGIN_ID, "version": manifest.version, "cards": copy.deepcopy(self.cards)})
        self.announced += 1


_state = _State()


def _read_cards() -> dict:
    data = json.loads(CARDS_FILE.read_text(encoding="utf-8"))
    return data["cards"]


async def _start(ctx, state: _State) -> None:
    try:
        state.cards = await asyncio.to_thread(_read_cards)
    except (OSError, ValueError, KeyError) as exc:
        state.error = f"cards.json: {type(exc).__name__}"
        ctx.log.error(f"Energy cards: cannot read {CARDS_FILE.name}: {exc}")
        return
    state.announce(ctx)  # the host usually runs already; if it asks later, the handler answers


async def health(ctx) -> PluginHealthStatus:
    """Cheap: no I/O. A package has nothing to talk to; it is healthy once its card file is read."""
    if _state.error:
        return PluginHealthStatus(status="error", details={"reason": _state.error})
    if _state.cards is None:
        return PluginHealthStatus(status="unknown", details={"reason": "not_started"})
    return PluginHealthStatus(status="ok", details={"cards": len(_state.cards), "announced": _state.announced})


def setup(ctx):
    global _state
    _state = state = _State()

    @ctx.subscribe(TOPIC_DISCOVER)
    def _on_discover(_payload):
        state.announce(ctx)

    ctx.create_task(_start(ctx, state), name="card_energy:announce")


async def teardown(ctx):
    ctx.emit(TOPIC_BYE, {"plugin": PLUGIN_ID})
