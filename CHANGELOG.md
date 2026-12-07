# Changelog

Alle nennenswerten Änderungen an diesem Plugin. Das Format folgt
[Keep a Changelog](https://keepachangelog.com/de/1.1.0/); die Version entspricht der `version` im Manifest.

## [Unreleased]

## [0.1.0] - 2026-12-07

Erste Version. Braucht Extended Dashboards ab 0.3.0 (Unterstützung für Karten-Pakete) und Lyndrix-Core ab 1.13.0.

### Hinzugefügt
- Karten-Paket `lyndrix.card.energy` (`kind="card"`) mit dem Kartentyp `energy-flow`: Netz, Solar, Batterie und Haus
  als Bild des aktuellen Leistungsflusses, mit Richtung und Stärke der Flüsse. Nur Anzeige, kein Feld ist schaltbar.
- Felder `grid` (Pflicht), `solar`, `battery`, `battery_level`, `home`, `name`, `invert_grid`, `invert_battery`,
  `max_power`. Ohne `home` wird der Verbrauch aus Netz, Solar und Batterie errechnet.
- Einheiten `W`, `kW`, `MW`; Zustände für `unavailable`, `unknown`, fehlende Entity, falsche Einheit und geschlossene
  Live-Verbindung; Animation nur bei erlaubter Bewegung; Tipp auf einen Knoten öffnet den Detaildialog des Hosts.
- Anmeldung der Karten über `dash:cards` beim Start und als Antwort auf `dash:cards_discover`, `dash:cards_bye`
  beim Stoppen.
- Texte in Deutsch und Englisch (`card_energy`), über den Katalog des Cores und als eingebauter Rückfall.
- Eingechecktes Browser-Bundle mit Fingerabdruck der Quellen; lokale Vorschau in `dev/`.
