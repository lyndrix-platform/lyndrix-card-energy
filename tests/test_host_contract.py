"""What this package sends, read by the host's own code (from the checkout ``EDASH_HOST_PATH`` points at)."""

import json

import pytest

from tests.conftest import REPO_ROOT
from tests.support import host

pytestmark = pytest.mark.skipif(host.host_path() is None, reason=host.skip_reason())

CARDS_FILE = REPO_ROOT / "app" / "cards.json"
PLUGIN = "lyndrix.card.energy"

DASHBOARD = """\
id: strom
title: Strom
defaults: {connector: demo}
views:
  - id: main
    title: Übersicht
    cards:
      - type: energy-flow
        name: Haus
        grid: sensor.example_grid_power
        solar: sensor.example_solar_power
        battery: sensor.example_battery_power
        battery_level: sensor.example_battery_level
        home: sensor.example_home_power
        invert_grid: true
        max_power: 8000
        at: {column: 1, row: 1, columns: 6, rows: 4}
"""


def test_the_host_accepts_the_cards_file():
    assert host.card_pack().check_cards_file(CARDS_FILE) == []


def test_the_host_registers_the_card_and_it_cannot_switch_anything():
    harness = host.card_pack().CardPackHarness()
    pack = harness.announce_file(PLUGIN, CARDS_FILE, version="0.1.0")
    assert pack == {"plugin": PLUGIN, "version": "0.1.0", "types": ["energy-flow"], "state": "active", "problems": []}
    assert harness.cards()["energy-flow"] == {"plugin": PLUGIN, "control": False}


def test_a_dashboard_with_the_card_validates_and_collects_its_entities():
    harness = host.card_pack().CardPackHarness()
    harness.announce_file(PLUGIN, CARDS_FILE, version="0.1.0")
    result = harness.validate_dashboard(DASHBOARD)
    assert result.errors == [], result.errors
    model = result.model
    card = model.cards[0]
    expected = {
        f"demo/sensor.example_{name}"
        for name in ("grid_power", "solar_power", "battery_power", "battery_level", "home_power")
    }
    assert set(card.entities) == expected
    assert card.config["invert_grid"] is True and card.config["invert_battery"] is False, "defaults are applied"
    # state + the two attributes, for every entity
    attributes = model.entity_attributes()
    assert set(attributes) == expected
    assert all(names == ("device_class", "unit_of_measurement") for names in attributes.values())
    # display only: no entity of this card is controllable anywhere
    assert all(use.control is False for use in card.uses) and len(card.uses) == 5
    assert model.entity_rules() == {}


def test_only_grid_is_required_and_the_rest_defaults():
    harness = host.card_pack().CardPackHarness()
    harness.announce_file(PLUGIN, CARDS_FILE, version="0.1.0")
    result = harness.validate_dashboard(
        "id: t\ntitle: T\ndefaults: {connector: demo}\nviews:\n  - id: m\n    title: M\n"
        "    cards:\n      - {type: energy-flow, grid: sensor.example_grid_power}\n"
    )
    assert result.errors == []
    config = result.model.cards[0].config
    assert config["max_power"] == 5000 and config["invert_grid"] is False


@pytest.mark.parametrize(
    ("card", "why"),
    [
        ("{type: energy-flow}", "grid is required"),
        ("{type: energy-flow, grid: light.example_lamp}", "only sensors"),
        ("{type: energy-flow, grid: sensor.example_grid_power, solar: switch.example_plug}", "only sensors"),
        ("{type: energy-flow, grid: sensor.example_grid_power, max_power: 5}", "max_power has a floor"),
        ("{type: energy-flow, grid: sensor.example_grid_power, max_power: abc}", "max_power is a number"),
        ("{type: energy-flow, grid: sensor.example_grid_power, invert_grid: maybe}", "booleans are booleans"),
        ("{type: energy-flow, grid: sensor.example_grid_power, colour: red}", "unknown keys are refused"),
        ("{type: energy-flow, grid: sensor.example_grid_power, actions: [turn_on]}", "no actions on a display card"),
    ],
)
def test_invalid_configurations_are_refused(card, why):
    harness = host.card_pack().CardPackHarness()
    harness.announce_file(PLUGIN, CARDS_FILE, version="0.1.0")
    result = harness.validate_dashboard(
        f"id: t\ntitle: T\ndefaults: {{connector: demo}}\nviews:\n  - id: m\n    title: M\n    cards:\n      - {card}\n"
    )
    assert result.errors, why


def test_without_the_package_the_type_is_unknown():
    harness = host.card_pack().CardPackHarness()
    result = harness.validate_dashboard(DASHBOARD)
    assert any(issue.code == "unknown_type" for issue in result.errors)


def test_the_announcement_is_small():
    """Far below the protocol's 256 KiB: a package should stay in the low kilobytes."""
    cards = json.loads(CARDS_FILE.read_text(encoding="utf-8"))["cards"]
    size = len(json.dumps({"plugin": PLUGIN, "version": "0.1.0", "cards": cards}, separators=(",", ":")))
    assert size < 4096, size
