# Lyndrix Card: Energy

Karten-Paket für [Extended Dashboards](https://github.com/lyndrix-platform/lyndrix-plugin-extended-dashboards) mit der
Karte **`energy-flow`**: ein Bild davon, wohin der Strom gerade fließt (Netz, Solar, Batterie, Haus). Das Paket ist
zugleich die **Vorlage**, aus der weitere Karten-Pakete entstehen (siehe [Als Vorlage verwenden](#als-vorlage-verwenden)).

| | |
|---|---|
| Plugin-ID | `lyndrix.card.energy` (`kind="card"`) |
| Version | 0.1.0 |
| Karten | `energy-flow` |
| Core | ab 1.13.0, Platzierung `any` |
| Abhängigkeit | Extended Dashboards `>=0.3.0` (der Core lädt das Paket erst, wenn der Host aktiv ist) |
| API / Seite / Menüpunkt | keine |

## Was ein Karten-Paket ist

Ein Karten-Paket ist ein Lyndrix-Plugin ohne eigene API. Es bringt zwei Dinge mit:

- **`app/cards.json`**: die Kartentypen mit ihren Schemas. Der Host prüft Dashboards dagegen und leitet daraus ab,
  welche Entities eine Karte braucht und ob sie geschaltet werden darf.
- **`app/ui/static/ui_bundle.js`**: die Komponenten für den Browser (React, ein IIFE-Bundle). Der Browser lädt es nur,
  wenn das gerade gezeigte Dashboard eine Karte dieses Pakets enthält.

Das Paket meldet seine Typen selbst über den Eventbus an (`dash:cards`, siehe `docs/card-contract.md` im Host); der
Host liest keine fremden Dateien. Installierst du das Paket, brauchst du nur den Host.

## Die Karte

```yaml
- type: energy-flow
  name: Energiefluss
  grid: sensor.example_grid_power            # positiv = Bezug, negativ = Einspeisung
  solar: sensor.example_solar_power
  battery: sensor.example_battery_power      # positiv = Entladen, negativ = Laden
  battery_level: sensor.example_battery_level
```

Felder, Vorzeichen, Zustände und Größen stehen in [docs/karte-energy-flow.md](docs/karte-energy-flow.md).

## Dokumentation

- [Die Karte `energy-flow`](docs/karte-energy-flow.md): Felder, Beispiele, Vorzeichen, Zustände
- [Entwicklung](docs/entwicklung.md): Bauen, Tests, im Browser ansehen, Texte, bekannte Lücken im Host

## Als Vorlage verwenden

Kopiere das Repository und ändere diese sechs Dinge:

1. **Identität** in `entrypoint.py`: `PLUGIN_ID`, die Literale `id=` und `version=` im `ModuleManifest(...)` (der
   Installer liest sie statisch; es müssen Textliterale bleiben), `name`, `description`, `tags`, `repo_url` und
   `i18n_namespace`. Die ID hat die Form `lyndrix.card.<name>`.
2. **Global-Name** in `vite.ui.config.ts` (`GLOBAL`): die neue ID, jedes Zeichen außer Buchstaben und Ziffern wird
   `_`, mit Präfix `__lyndrix_plugin_` (`lyndrix.card.thermo` wird `__lyndrix_plugin_lyndrix_card_thermo`).
3. **Karten** in `app/cards.json`: deine Typen mit `schema`, `attributes`, `title`, `description`. Eine
   `x-entity`-Markierung mit `control` erlaubt das Schalten; ohne `control` zeigt die Karte nur an. Prüfen kannst du
   die Datei mit `check_cards_file` des Hosts (siehe Tests).
4. **Komponenten** in `app/ui/react/`: ersetze `energy/` durch deine Karte(n) und trage sie in der Exportliste
   von `app/ui/react/index.tsx` ein (`cards: { '<typ>': { component, schema, attributes, size } }`). Schema und
   Attribute kommen aus `app/cards.json`, nicht aus einer zweiten Kopie. Nimm Hooks und Hilfen aus
   `window.__lyndrix_dashboard` (`app/ui/react/host.ts`), nie aus dem Quelltext des Hosts.
5. **Texte** in `locales/<namespace>.<sprache>.json` (Dateiname = `i18n_namespace`); passe `NS` und die beiden
   Importe in `app/ui/react/i18n.ts` an.
6. **Tests, Versionen, Doku**: die Konstanten in `tests/` (`PLUGIN`, Version, Typname), `package.json`-Name,
   `CHANGELOG.md`, `docs/`. Danach `npm run build` und das neue Bundle mit einchecken.

Die Vorschau in `dev/` kennt den Kartentyp `energy-flow` und den Global-Namen (beides in `dev/preview.tsx`); passe
das an oder lösche `dev/`.

## Sicherheit in Kürze

- **Ein Karten-Paket zu installieren ist eine Vertrauensentscheidung:** Sein JavaScript läuft in der Dashboard-Seite
  mit den Rechten des angemeldeten Benutzers. Dieses Paket schaltet nichts, öffnet nur den Detaildialog des Hosts und
  macht keine Netzanfragen; das Bundle enthält weder Fremdadressen noch ein eigenes React.
- Die Karte kann nichts schalten: kein Feld ihres Schemas trägt `control`.
- Das Repository enthält keine Zugangsdaten und keine internen Adressen; Beispiel-Entities heißen `sensor.example_…`.

## Stand und Grenzen

- **Geprüft:** Tests gegen die Hilfen des Hosts (`EDASH_HOST_PATH`) auf einem nachgebauten Eventbus, Tests der
  Komponente und des gebauten Bundles in Node, ein Blick im echten Chromium auf der Vorschau des Hosts – und der Lauf
  in einem echten Lyndrix-Core 1.13 mit Extended Dashboards 0.3.0, mit einer und mit zwei Instanzen: Anmeldung beim
  Host, Dashboard mit der Karte, Stream nur mit den Entities der Karte, Abschalten und Wiederkommen, Neustart des
  Cores, Auslieferung von Bundle und Texten.
- **Nicht geprüft:** die Anzeige in der veröffentlichten Oberfläche. Extended Dashboards 0.3.0 zeigt noch die
  Wandansicht und lädt keine Paket-Bundles; **sichtbar wird die Karte erst mit der neuen Dashboard-Oberfläche des
  Hosts.** Bis dahin kann das Paket installiert sein, Dashboards mit der Karte sind gültig, zu sehen ist sie nicht.

## Lizenz

Apache-2.0, siehe [LICENSE](LICENSE).
