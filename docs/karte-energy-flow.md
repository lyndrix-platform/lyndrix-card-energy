# Die Karte `energy-flow`

Ein Bild davon, wohin der Strom gerade fließt: Netz, Solar, Batterie und Haus als vier Knoten um einen Mittelpunkt,
dazu Richtung und Stärke jedes Flusses. Die Karte zeigt nur an. Sie schaltet nichts: Kein Feld des Schemas trägt
`control`, und der Host leitet daraus ab, dass über diese Karte keine Entity geschaltet werden darf.

```
          [ Solar ]
              │
 [ Netz ] ────●──── [ Haus ]       jede Linie läuft zwischen einem Knoten und dem Mittelpunkt
              │
        [ Batterie ]
```

## Felder

| Feld | Pflicht | Bedeutung |
|---|---|---|
| `grid` | ja | Leistungssensor am Netzanschluss. **Positiv = Bezug aus dem Netz, negativ = Einspeisung.** |
| `solar` | nein | Leistung der Erzeugung (null oder positiv). Ohne das Feld gibt es keinen Solar-Knoten. |
| `battery` | nein | Leistung der Batterie. **Positiv = Entladen, negativ = Laden.** |
| `battery_level` | nein | Ladestand in Prozent. Steht im Batterie-Knoten unter der Leistung; ohne `battery` zeigt der Knoten nur den Ladestand. |
| `home` | nein | Leistung des Verbrauchs. Fehlt das Feld, errechnet die Karte ihn (siehe unten). |
| `name` | nein | Titel der Karte (höchstens 100 Zeichen; der Host zeichnet ihn über der Karte). |
| `invert_grid` | nein | `true`, wenn dein Zähler andersherum zählt (positiv = Einspeisung). Standard `false`. |
| `invert_battery` | nein | `true`, wenn die Batterie andersherum zählt (positiv = Laden). Standard `false`. |
| `max_power` | nein | Leistung in Watt, bei der eine Linie am dicksten ist (100 bis 1 000 000). Standard `5000`. |

Alle Entity-Felder nehmen Sensoren (Domain `sensor`), mit Anschluss-Präfix (`ha/sensor.…`) oder ohne (dann gilt
`defaults.connector`). Die Karte braucht von jedem Sensor den Zustand und die Attribute `unit_of_measurement` und
`device_class`; beides fordert der Host über `attributes` in `app/cards.json` an.

## Beispiel

```yaml
id: strom
title: Strom
defaults: {connector: ha}
views:
  - id: main
    title: Übersicht
    cards:
      - type: energy-flow
        name: Energiefluss
        grid: sensor.example_grid_power
        solar: sensor.example_solar_power
        battery: sensor.example_battery_power
        battery_level: sensor.example_battery_level
        max_power: 8000
        at: {column: 1, row: 1, columns: 6, rows: 4}
```

Nur Netz und Haus (kleinste Form, Standardgröße 4 × 3):

```yaml
      - {type: energy-flow, grid: sensor.example_grid_power}
```

Ein Zähler, der Einspeisung positiv zählt, und ein eigener Verbrauchssensor:

```yaml
      - type: energy-flow
        grid: sensor.example_grid_power
        invert_grid: true
        home: sensor.example_home_power
```

## Vorzeichen und Einheiten

- **Netz:** nach `invert_grid` gilt positiv = Bezug. Bezug fließt zum Mittelpunkt, Einspeisung vom Mittelpunkt zum
  Netz.
- **Batterie:** nach `invert_battery` gilt positiv = Entladen. Entladen fließt zum Mittelpunkt, Laden vom
  Mittelpunkt zur Batterie.
- **Solar:** fließt immer zum Mittelpunkt. Ein negativer Wert (manche Wechselrichter melden nachts Eigenverbrauch)
  zeigt keinen Fluss.
- **Haus:** fließt immer vom Mittelpunkt zum Haus.
- **Einheiten:** `W`, `kW` und `MW` werden verstanden; ein Sensor ohne Einheit zählt als Watt. Jede andere Einheit
  (zum Beispiel `kWh`) zeigt der Knoten als „Falsche Einheit“, statt einen Zähler als Leistung zu zeichnen.
  Angezeigt wird unter 1000 W in Watt, darüber in Kilowatt (zwei Nachkommastellen, ab 10 kW eine).
- **Ruhe:** unter 5 W gilt ein Fluss als null. Messwerte schwanken um null, die Linie soll nicht flackern.

### Verbrauch ohne `home`

Ohne `home` rechnet die Karte: **Haus = Netz + Solar + Batterie** (Netz positiv = Bezug, Batterie positiv =
Entladen, Solar ab null, Ergebnis nicht unter null). Das stimmt nur, wenn alle genannten Teile da sind: Fehlt oder
fällt eines der **eingerichteten** Teile aus, zeigt das Haus „–“ statt einer zu kleinen Zahl. Ein Teil, das du gar
nicht eingerichtet hast (zum Beispiel keine Batterie), zählt als null.

## Zustände

| Situation | Anzeige |
|---|---|
| Sensor `unavailable` oder `unknown`, oder der Zustand ist keine Zahl | Wert „–“, darunter „Nicht erreichbar“; Knoten gestrichelt |
| Sensor ist dem Host unbekannt (falsche ID, keine Berechtigung) | Wert „–“, darunter „Nicht gefunden“ |
| Einheit weder W, kW noch MW | Wert „–“, darunter „Falsche Einheit“ |
| Live-Verbindung geschlossen | Marke „Nicht live“ oben rechts; die Flüsse stehen still (die letzten bekannten Werte bleiben sichtbar) |
| Nutzer hat „Bewegung reduzieren“ eingestellt | Die Punkte auf den Linien stehen still; Richtung und Stärke bleiben erkennbar |

Der Host sieht vor, bei fehlender Verbindung alle Karten zu dimmen; das greift im Stand `feat/dashboard-ui` noch nicht
(siehe [Entwicklung](entwicklung.md), „Bekannte Lücken im Host“). Die Marke „Nicht live“ der Karte gilt unabhängig
davon.

## Bedienung

Ein Tipp (oder Enter beziehungsweise Leertaste auf einem fokussierten Knoten) öffnet den Detaildialog des Hosts für
die Entity des Knotens. Der Verbrauchsknoten hat bei errechnetem Wert keine Entity und reagiert nicht.

## Größe

Das Raster hat 12 Spalten, eine Zeile ist 56 px hoch. Die Karte skaliert als Ganzes mit ihrer Fläche.

| Fall | Standardgröße (`size`) | Hinweis |
|---|---|---|
| mit `solar`, `battery` oder `battery_level` | 6 × 4 | |
| nur Netz und Haus | 4 × 3 | |

Mit `at` stellst du eine andere Größe ein. Alle vier Knoten sind ab etwa 5 × 3 gut lesbar; bei 4 × 3 ist die Schrift
mit rund 9 px klein, aber noch lesbar. Größer als 8 × 5 gewinnst du nur größere Schrift.

## Farben und Texte

Die Karte benutzt die Farbvariablen der Shell (`--lx-accent`, `--lx-warning`, `--lx-state-success`,
`--lx-accent-3`, `--lx-text`, `--lx-text-muted`, `--lx-border-soft`, `--lx-focus-ring`) und stellt keine eigenen
Farben ein; sie funktioniert in hellem und dunklem Theme. Sie lädt nichts nach: keine Schrift, keine Bilder, keine
Anfragen. Die Texte kommen in Deutsch und Englisch aus `locales/card_energy.<sprache>.json`.
