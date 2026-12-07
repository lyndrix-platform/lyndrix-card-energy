"""entrypoint.py on an in-memory bus: announcement, answer to discover, bye on stop, idle without a host."""

import asyncio
import json
import threading

import pytest

from tests.conftest import REPO_ROOT
from tests.support import host
from tests.support.ctx import FakeCtx
from tests.support.loader import load_entrypoint

PLUGIN = "lyndrix.card.energy"
CARDS = json.loads((REPO_ROOT / "app" / "cards.json").read_text(encoding="utf-8"))["cards"]
needs_host = pytest.mark.skipif(host.host_path() is None, reason=host.skip_reason())


@pytest.fixture()
def entry():
    return load_entrypoint(fresh=True)


def _bus():
    """The host's MemoryBus when there is a host checkout, else a bare one with the same semantics."""
    if host.host_path() is not None:
        return host.card_pack().CardPackHarness({PLUGIN: "card"})
    return None


class Bare:
    """A tiny bus for the tests that need no host: records emits, delivers to subscribers."""

    def __init__(self):
        self.subscribers: dict[str, list] = {}
        self.history: list[tuple[str, dict]] = []

    def subscribe(self, topic):
        def decorator(handler):
            self.subscribers.setdefault(topic, []).append(handler)
            return handler

        return decorator

    def emit(self, topic, payload=None, *, cluster=False):
        self.history.append((topic, payload))
        for handler in self.subscribers.get(topic, []):
            handler(payload)

    def topics(self, topic):
        return [p for t, p in self.history if t == topic]


async def test_announces_on_start_without_a_host(entry):
    bus = Bare()
    ctx = FakeCtx(entry.manifest, bus)
    entry.setup(ctx)
    assert ctx.emitted == [], "setup does not block: the file is read in a task"
    await ctx.settle()
    (payload,) = bus.topics("dash:cards")
    assert set(payload) == {"plugin", "version", "cards"}
    assert payload["plugin"] == PLUGIN and payload["version"] == "0.1.0" == entry.manifest.version
    assert payload["cards"] == CARDS
    assert [cluster for _t, _p, cluster in ctx.emitted] == [False], "never relayed to other instances"


async def test_loads_and_stays_idle_when_the_host_is_absent(entry):
    bus = Bare()
    ctx = FakeCtx(entry.manifest, bus)
    entry.setup(ctx)
    await ctx.settle()
    health = await entry.health(ctx)
    assert health.status == "ok" and health.details == {"cards": 1, "announced": 1}
    await entry.teardown(ctx)
    assert bus.topics("dash:cards_bye") == [{"plugin": PLUGIN}]


async def test_answers_every_discover_with_a_fresh_copy(entry):
    bus = Bare()
    ctx = FakeCtx(entry.manifest, bus)
    entry.setup(ctx)
    await ctx.settle()
    bus.emit("dash:cards_discover", {})
    bus.emit("dash:cards_discover", {})
    first, second, third = bus.topics("dash:cards")
    assert first == second == third
    assert first is not second and first["cards"] is not second["cards"], "a subscriber may keep or change what it got"
    first["cards"]["energy-flow"]["title"] = "changed"
    assert entry._state.cards["energy-flow"]["title"] != "changed"


async def test_a_discover_before_the_file_is_read_is_answered_by_the_start_announcement(entry):
    bus = Bare()
    ctx = FakeCtx(entry.manifest, bus)
    entry.setup(ctx)
    bus.emit("dash:cards_discover", {})  # the task has not run yet
    assert bus.topics("dash:cards") == []
    await ctx.settle()
    assert len(bus.topics("dash:cards")) == 1


async def test_the_card_file_is_read_off_the_event_loop(entry, monkeypatch):
    seen = []
    real = entry._read_cards

    def spy():
        seen.append(threading.current_thread() is threading.main_thread())
        return real()

    monkeypatch.setattr(entry, "_read_cards", spy)
    ctx = FakeCtx(entry.manifest, Bare())
    entry.setup(ctx)
    await ctx.settle()
    assert seen == [False]


async def test_an_unreadable_card_file_is_an_error_not_a_crash(entry, monkeypatch, tmp_path):
    monkeypatch.setattr(entry, "CARDS_FILE", tmp_path / "missing.json")
    bus = Bare()
    ctx = FakeCtx(entry.manifest, bus)
    entry.setup(ctx)
    await ctx.settle()
    assert bus.topics("dash:cards") == []
    health = await entry.health(ctx)
    assert health.status == "error" and health.details == {"reason": "cards.json: FileNotFoundError"}


async def test_health_before_setup_is_unknown(entry):
    assert (await entry.health(None)).status == "unknown"


async def test_a_second_load_starts_from_scratch(entry):
    for _ in range(2):
        bus = Bare()
        ctx = FakeCtx(entry.manifest, bus)
        entry.setup(ctx)
        await ctx.settle()
        assert len(bus.topics("dash:cards")) == 1


@needs_host
async def test_the_host_takes_the_announcement_when_the_package_starts_after_it(entry):
    harness = _bus()
    harness.start()
    ctx = FakeCtx(entry.manifest, harness.bus.context("energy"))
    entry.setup(ctx)
    await ctx.settle()
    assert harness.pack(PLUGIN) == {
        "plugin": PLUGIN,
        "version": "0.1.0",
        "types": ["energy-flow"],
        "state": "active",
        "problems": [],
    }
    assert harness.bus.errors == []


@needs_host
async def test_the_host_asking_later_gets_the_answer(entry):
    harness = _bus()
    ctx = FakeCtx(entry.manifest, harness.bus.context("energy"))
    entry.setup(ctx)
    await ctx.settle()
    assert harness.packs == [], "the host was not there yet"
    harness.start()  # the host starts and sends dash:cards_discover
    assert harness.pack(PLUGIN)["state"] == "active"
    assert harness.discovered == 1 and harness.bus.errors == []


@needs_host
async def test_bye_on_stop_puts_the_pack_into_its_grace_period(entry):
    harness = _bus()
    harness.start()
    ctx = FakeCtx(entry.manifest, harness.bus.context("energy"))
    entry.setup(ctx)
    await ctx.settle()
    await entry.teardown(ctx)
    assert harness.pack(PLUGIN)["state"] == "leaving"
    # a reload inside the grace period replaces the announcement without a gap
    entry.setup(ctx)
    await ctx.settle()
    assert harness.pack(PLUGIN)["state"] == "active"
    assert harness.bus.errors == []


async def test_only_declared_topics_are_used(entry):
    """FakeCtx refuses an undeclared subscribe or emit, like the core; a full cycle must pass."""
    ctx = FakeCtx(entry.manifest, Bare())
    entry.setup(ctx)
    await ctx.settle()
    await entry.teardown(ctx)
    assert {t for t, _p, _c in ctx.emitted} == {"dash:cards", "dash:cards_bye"}


def test_event_loop_is_not_blocked_by_setup(entry):
    async def run():
        ctx = FakeCtx(entry.manifest, Bare())
        before = asyncio.get_running_loop().time()
        entry.setup(ctx)
        assert asyncio.get_running_loop().time() - before < 0.05
        await ctx.settle()

    asyncio.run(run())
