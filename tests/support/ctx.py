"""A stand-in for the core's ``ModuleContext`` as far as a card package uses it.

It sits on a bus context of the host's ``MemoryBus`` (same semantics as the core's bus) and, like the core, refuses
topics the manifest does not declare.
"""

from __future__ import annotations

import asyncio
import logging
from typing import Any


def declared(manifest: Any, kind: str) -> list[str]:
    permissions = manifest.permissions
    return list(permissions[kind] if isinstance(permissions, dict) else getattr(permissions, kind))


class FakeCtx:
    def __init__(self, manifest: Any, bus_context: Any) -> None:
        self.manifest = manifest
        self.bus_context = bus_context
        self.log = logging.getLogger("test.card_energy")
        self.emitted: list[tuple[str, dict[str, Any], bool]] = []
        self.tasks: list[asyncio.Task[Any]] = []

    def subscribe(self, topic: str):
        assert topic in declared(self.manifest, "subscribe"), f"undeclared subscribe: {topic}"
        return self.bus_context.subscribe(topic)

    def emit(self, topic: str, payload: dict[str, Any] | None = None, *, cluster: bool = False) -> None:
        assert topic in declared(self.manifest, "emit"), f"undeclared emit: {topic}"
        self.emitted.append((topic, payload or {}, cluster))
        self.bus_context.emit(topic, payload, cluster=cluster)

    def create_task(self, coro: Any, *, name: str | None = None) -> asyncio.Task[Any]:
        task = asyncio.get_running_loop().create_task(coro, name=name)
        self.tasks.append(task)
        return task

    async def settle(self) -> None:
        """Let the plugin's background tasks finish."""
        if self.tasks:
            await asyncio.gather(*self.tasks)
        await asyncio.sleep(0)
