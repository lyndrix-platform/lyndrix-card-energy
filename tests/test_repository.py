"""Facts about the repository: the manifest as the installer reads it, files that belong together, hygiene."""

import ast
import json
import re
import shutil
import subprocess

import pytest

from tests.conftest import REPO_ROOT
from tests.support.loader import load_entrypoint

ENTRYPOINT = (REPO_ROOT / "entrypoint.py").read_text(encoding="utf-8")


def _manifest_call() -> ast.Call:
    for node in ast.walk(ast.parse(ENTRYPOINT)):
        if isinstance(node, ast.Call) and getattr(node.func, "id", None) == "ModuleManifest":
            return node
    raise AssertionError("no ModuleManifest(...) call in entrypoint.py")


def _keywords() -> dict[str, ast.expr]:
    return {kw.arg: kw.value for kw in _manifest_call().keywords if kw.arg}


def _get(obj, key):
    return obj[key] if isinstance(obj, dict) else getattr(obj, key)


def test_id_and_version_are_string_literals_in_the_call():
    """The core's installer reads both statically from the file."""
    keywords = _keywords()
    for key, expected in (("id", "lyndrix.card.energy"), ("version", "0.1.0")):
        node = keywords[key]
        assert isinstance(node, ast.Constant) and node.value == expected


def test_manifest_facts():
    manifest = load_entrypoint(fresh=True).manifest
    assert manifest.kind == "card" and manifest.type == "PLUGIN"
    assert list(manifest.tags) == ["energy", "dashboard"]
    assert manifest.min_core_version == "1.13.0"
    assert manifest.placement == "any"
    assert manifest.auto_enable_on_install is False
    assert manifest.repo_url == "https://github.com/lyndrix-platform/lyndrix-card-energy"
    assert [(_get(d, "id"), _get(d, "version_constraint")) for d in manifest.dependencies] == [
        ("lyndrix.plugin.extended_dashboards", ">=0.3.0")
    ]
    permissions = manifest.permissions
    assert _get(permissions, "subscribe") == ["dash:cards_discover"]
    assert _get(permissions, "emit") == ["dash:cards", "dash:cards_bye"]


def test_no_page_no_sidebar_entry_no_api():
    """What makes the core list a plugin in the sidebar or serve a page: react_routes, ui_route, routes, nav entries."""
    keywords = _keywords()
    for forbidden in ("react_routes", "ui_route", "settings_ui_route", "panels", "settings_schema", "roles"):
        assert forbidden not in keywords, forbidden
    manifest = load_entrypoint(fresh=True).manifest
    assert not getattr(manifest, "react_routes", None) and not getattr(manifest, "ui_route", None)
    assert "register_routes" not in ENTRYPOINT and "register_nav_entries" not in ENTRYPOINT
    assert not (REPO_ROOT / "app" / "api").exists()


def test_the_manifest_plugin_id_names_the_bundle_global():
    config = (REPO_ROOT / "vite.ui.config.ts").read_text(encoding="utf-8")
    name = re.search(r"const GLOBAL = '([^']+)'", config).group(1)
    assert name == "__lyndrix_plugin_" + re.sub(r"[^A-Za-z0-9]", "_", "lyndrix.card.energy")


def test_versions_agree():
    package = json.loads((REPO_ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    changelog = re.search(r"^## \[(\d[^\]]*)\]", (REPO_ROOT / "CHANGELOG.md").read_text(encoding="utf-8"), re.M)
    assert package == "0.1.0" == changelog.group(1)


def test_the_bundle_is_where_the_core_mounts_it():
    """The core mounts app/ui/static at /api/plugins/<id>/static; the host loads ui_bundle.js from there."""
    assert (REPO_ROOT / "app" / "ui" / "static" / "ui_bundle.js").is_file()


@pytest.mark.skipif(shutil.which("node") is None, reason="node is not installed")
def test_the_committed_bundle_is_not_older_than_its_sources():
    run = subprocess.run(
        ["node", str(REPO_ROOT / "scripts" / "source-hash.mjs"), "--check"], capture_output=True, text=True, check=False
    )
    assert run.returncode == 0, run.stderr


def test_the_bundle_is_committed_and_node_modules_are_not():
    if not (REPO_ROOT / ".git").exists():
        pytest.skip("not a git checkout")
    tracked = subprocess.run(
        ["git", "ls-files"], cwd=REPO_ROOT, capture_output=True, text=True, check=True
    ).stdout.splitlines()
    assert "app/ui/static/ui_bundle.js" in tracked
    assert "package-lock.json" in tracked
    assert not [f for f in tracked if f.startswith("node_modules/")]


def _text_files():
    tracked = subprocess.run(
        ["git", "ls-files"], cwd=REPO_ROOT, capture_output=True, text=True, check=False
    ).stdout.splitlines()
    skip = {
        "package-lock.json",
        "LICENSE",
        "app/ui/static/ui_bundle.js",
        "tests/test_repository.py",
    }  # the last holds the patterns
    return [REPO_ROOT / f for f in tracked if f not in skip and (REPO_ROOT / f).is_file()]


def test_nothing_internal_or_secret_is_in_the_repository():
    """The repository is public: no private addresses, internal hostnames or tokens."""
    private_ip = re.compile(r"\b(?:10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)\b")
    internal = re.compile(r"\.(?:int|local|lan|internal)\.[a-z]", re.I)
    token = re.compile(r"glpat-|ghp_|sk-ant-|eyJ[A-Za-z0-9_-]{20,}|-----BEGIN [A-Z ]*PRIVATE")
    problems = []
    for path in _text_files():
        text = path.read_text(encoding="utf-8", errors="replace")
        for pattern in (private_ip, internal, token):
            if pattern.search(text):
                problems.append(f"{path.relative_to(REPO_ROOT)}: {pattern.pattern[:30]}")
    assert problems == []
