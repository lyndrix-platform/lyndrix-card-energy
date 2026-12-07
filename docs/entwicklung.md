# Entwicklung

## Aufbau

```
entrypoint.py                      Manifest und Anmeldung am Eventbus (kein Fachcode)
app/cards.json                     die Kartentypen mit ihren Schemas – die einzige Quelle
app/ui/react/index.tsx             Einstieg des Bundles: exportiert { cards }
app/ui/react/host.ts               Zugriff auf window.__lyndrix_dashboard (Host-API) und deren Typen
app/ui/react/i18n.ts               Namensraum der Texte, eingebaute Rückfall-Texte
app/ui/react/energy/               model.ts (reine Logik), EnergyFlow.tsx (Komponente), style.ts (Stylesheet)
app/ui/static/ui_bundle.js         Build-Ergebnis, eingecheckt
app/ui/static/ui_bundle.sources.sha256   Fingerabdruck der Quellen, aus denen das Bundle gebaut wurde
locales/                           card_energy.de.json, card_energy.en.json
scripts/                           run-tests.mjs, source-hash.mjs, stamp-bundle.mjs
tests/                             Python: Manifest, Anmeldung am Bus, Schema gegen den Host
tests-ui/                          Node: Modell, Komponente, das gebaute Bundle
dev/                               lokale Vorschau (ohne Host, ohne Core)
```

Das Paket hat keine API und keine Datenbank. Der Core liefert `app/ui/static/` unter
`/api/plugins/lyndrix.card.energy/static/` aus, sobald das Plugin aktiv ist; der Host lädt
`ui_bundle.js` von dort, aber nur, wenn das gerade gezeigte Dashboard eine Karte dieses Pakets enthält.

## Bauen

```bash
npm install
npm run build          # app/ui/static/ui_bundle.js + ui_bundle.sources.sha256
```

**Das Bundle gehört ins Repository.** Der Installer des Cores lädt das Archiv eines Tags und baut nichts. Nach jeder
Änderung an `app/ui/react/`, `app/cards.json`, `locales/`, `vite.ui.config.ts`, `tsconfig.json` oder
`package-lock.json` musst du neu bauen und das Ergebnis mit einchecken. Vergisst du es, schlägt ein Test fehl (siehe
unten).

Das Bundle bringt kein React mit. React, `react-i18next` und `i18next` kommen als Fenster-Variablen der Shell
(`__lyndrix_react`, `__lyndrix_react_i18next`, `__lyndrix_i18n`); `vite.ui.config.ts` ordnet sie zu. Der Name des
Globals, in das das Bundle seine Karten legt, ist `__lyndrix_plugin_lyndrix_card_energy`: die Plugin-ID, jedes Zeichen
außer Buchstaben und Ziffern wird `_` (so rechnet es der Host in `bundleGlobalName`).

## Tests

```bash
# Python (Manifest, Bus, Schema gegen den Host)
pip install -r requirements-dev.txt
EDASH_HOST_PATH=/pfad/zu/lyndrix-plugin-extended-dashboards pytest
ruff check . && black --check .

# Browser-Seite
npm run typecheck      # tsc --noEmit
npm test               # node --test über esbuild, ohne Netz
```

- **`EDASH_HOST_PATH`** zeigt auf einen Checkout des Host-Plugins mit Unterstützung für Karten-Pakete
  (`app/testing/card_pack.py`). Ohne die Variable überspringen sich die Tests, die den Host brauchen, mit einem
  Hinweis. Der Host heißt als Paket auch `app`; `tests/support/host.py` lädt ihn deshalb unter einem anderen Namen.
- Die Python-Tests prüfen: `check_cards_file` des Hosts nimmt `app/cards.json`; das `CardPackHarness` nimmt die
  Anmeldung an; ein Beispiel-Dashboard mit `energy-flow` validiert, seine Entities werden mit den zwei Attributen
  gesammelt und keine ist schaltbar; ungültige Konfigurationen werden abgelehnt; Anmeldung beim Start, Antwort auf
  `dash:cards_discover`, `dash:cards_bye` beim Stoppen, Ruhe ohne Host; die Manifest-Fakten (Literale, `kind`,
  Abhängigkeit, keine Seite, kein Menüpunkt).
- Die Node-Tests rendern die Komponente mit `react-dom/server` gegen einen nachgebauten Host
  (`tests-ui/support.tsx`): Bezug, Einspeisung, Laden, Entladen, W und kW, errechneter Verbrauch, `unavailable`,
  fehlende Entity, geschlossene Verbindung, Deutsch und Englisch. Ein weiterer Test lädt das **gebaute** Bundle in einem
  Fenster mit den Shell-Globals, findet `cards['energy-flow']` unter dem richtigen Namen, vergleicht dessen `schema`
  mit `app/cards.json` und rendert die Karte damit.
- **Veraltetes Bundle:** `scripts/source-hash.mjs --check` vergleicht den eingecheckten Fingerabdruck mit den
  Quellen. Ändert sich eine Quelle ohne neuen Build, schlagen sowohl der Node- als auch der Python-Test fehl.

## Im Browser ansehen

```bash
npm run build
npm run preview:build
npm run preview        # http://127.0.0.1:8781/
```

Die Vorschau (`dev/`) spielt den Host nach: Sie setzt die Shell-Globals, `window.__lyndrix_dashboard` und die
Farbvariablen, lädt das **gebaute** Bundle und zeichnet die Karte in einen Rahmen in Größe „smaller“, „default“ oder
„larger“. Links stellst du Szenarien, Zustände, Einheiten, die Felder der Karte, Theme und „stream open“ ein.
Adressparameter: `?lang=de`, `?theme=light`, `?scenario=charging|exporting|importing|discharging|unavailable`, und
`?corei18n=0` (ohne die Texte des Cores; die Karte zeigt dann die eingebauten).

Mit dem echten Host: Der Browser-Teil des Hosts hat eine eigene Vorschau (`dev/` in seinem Repository). Dieses Paket
lädt er noch nicht selbst; du kannst das Bundle dort wie `loadCardBundle` (`registry.ts`) von Hand laden:

```js
const pack = window.__lyndrix_plugin_lyndrix_card_energy.cards
for (const [type, definition] of Object.entries(pack)) window.__lyndrix_dashboard.registerCard(type, definition)
```

Der Server des Hosts muss den Kartentyp außerdem kennen: Im echten Betrieb meldet ihn das Plugin über den Bus an,
in der Vorschau des Hosts trägst du `app/cards.json` in sein Karten-Register ein.

## Texte (i18n)

Die Texte stehen in `locales/card_energy.<sprache>.json` (Namensraum `card_energy`, Platzhalter `{{name}}`). Der
Core liest die Dateien beim Laden des Plugins, und weil das Manifest `i18n_namespace="card_energy"` nennt, liefert
er den Namensraum mit seinem Katalog an den Browser; die Shell lädt ihn in dieselbe i18next-Instanz, die der Host
benutzt (`window.__lyndrix_i18n`). Die Komponente liest ihn mit `useTranslation('card_energy')` aus dem
`react-i18next` der Shell.

Dieselben Dateien sind zusätzlich ins Bundle kompiliert und werden **ohne Überschreiben** registriert
(`addResourceBundle(…, deep = true, overwrite = false)`): Was der Core liefert, gewinnt; fehlt der Namensraum noch
(frisch installiertes Paket, ältere Shell, lokale Vorschau), zeigt die Karte trotzdem Texte statt Schlüssel.

## Bekannte Lücken im Host

Beim Bauen dieses Pakets gegen die Browser-Seite des Hosts (Stand `feat/dashboard-ui`) aufgefallen:

- Das Dimmen veralteter Werte (`.ed-root .ed-stale .ed-live`) trifft nicht: `ed-stale` und `ed-root` stehen am selben
  Element, der Selektor verlangt aber ein Nachfahren-Element. Die Karte markiert den Zustand deshalb selbst
  („Nicht live“) und dimmt nicht zusätzlich.
- `loadCardBundle` wird noch von niemandem aufgerufen; ein Paket-Bundle erreicht den Browser erst, wenn das verdrahtet
  ist.
- Ein Paket hat keinen Platz für eigenes CSS; die Karte hängt deshalb ein `<style>`-Element (`#lyndrix-card-energy-style`)
  an den Seitenkopf.
