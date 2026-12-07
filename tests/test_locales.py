"""locales/card_energy.<lang>.json: the namespace the manifest names, same keys and placeholders in both languages."""

import json
import re

from tests.conftest import REPO_ROOT
from tests.support.loader import load_entrypoint

LOCALES = REPO_ROOT / "locales"
PLACEHOLDER = re.compile(r"\{\{\s*(\w+)\s*\}\}")


def _flat(tree, prefix=""):
    out = {}
    for key, value in tree.items():
        path = f"{prefix}{key}"
        out.update(_flat(value, path + ".") if isinstance(value, dict) else {path: value})
    return out


def _load(lang):
    return _flat(json.loads((LOCALES / f"card_energy.{lang}.json").read_text(encoding="utf-8")))


def test_the_files_are_named_after_the_manifest_namespace():
    namespace = load_entrypoint(fresh=True).manifest.i18n_namespace
    assert namespace == "card_energy"
    assert sorted(p.name for p in LOCALES.iterdir()) == [f"{namespace}.de.json", f"{namespace}.en.json"]


def test_german_and_english_have_the_same_keys_and_placeholders():
    en, de = _load("en"), _load("de")
    assert set(en) == set(de)
    for key in en:
        assert set(PLACEHOLDER.findall(en[key])) == set(PLACEHOLDER.findall(de[key])), key
        assert en[key].strip() and de[key].strip(), key


def test_client_namespace_uses_the_i18next_dialect():
    """The core serves this namespace to i18next: {{name}} placeholders, never the NiceGUI %{name} dialect."""
    for lang in ("en", "de"):
        assert not [k for k, v in _load(lang).items() if "%{" in v]


def test_every_key_the_card_uses_exists():
    source = (REPO_ROOT / "app" / "ui" / "react" / "energy" / "EnergyFlow.tsx").read_text(encoding="utf-8")
    keys = set(_load("en"))
    used = set(re.findall(r"""\bt\('([a-z_.]+)'""", source))
    used |= {f"node.{n}" for n in ("grid", "solar", "battery", "home")}
    used |= {f"caption.{c}" for c in ("import", "export", "charging", "discharging")}
    used |= {f"gap.{g}" for g in ("unavailable", "missing", "unit")}
    assert used <= keys, sorted(used - keys)
    unused = keys - used - {"aria.node", "aria.open"}
    assert not unused, f"texts nobody uses: {sorted(unused)}"
