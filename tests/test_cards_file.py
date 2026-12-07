"""app/cards.json: the single source for the server (announcement) and the browser (bundle)."""

import json

import pytest

from tests.conftest import REPO_ROOT
from tests.support import host

CARDS_FILE = REPO_ROOT / "app" / "cards.json"


def test_the_file_has_one_key_and_one_card():
    data = json.loads(CARDS_FILE.read_text(encoding="utf-8"))
    assert list(data) == ["cards"] and list(data["cards"]) == ["energy-flow"]
    assert set(data["cards"]["energy-flow"]) == {"title", "description", "attributes", "schema"}


def test_no_field_of_the_card_can_switch_anything():
    """x-entity without `control` everywhere: the card is display only."""
    schema = json.loads(CARDS_FILE.read_text(encoding="utf-8"))["cards"]["energy-flow"]["schema"]
    markers = {name: prop["x-entity"] for name, prop in schema["properties"].items() if "x-entity" in prop}
    assert set(markers) == {"grid", "solar", "battery", "battery_level", "home"}
    assert all(marker == {"domains": ["sensor"]} for marker in markers.values())


def test_attributes_are_the_two_the_card_reads():
    entry = json.loads(CARDS_FILE.read_text(encoding="utf-8"))["cards"]["energy-flow"]
    assert entry["attributes"] == ["unit_of_measurement", "device_class"]


@pytest.mark.skipif(host.host_path() is None, reason=host.skip_reason())
def test_the_hosts_own_vetting_accepts_it():
    assert host.card_pack().check_cards_file(CARDS_FILE) == []
