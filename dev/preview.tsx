// Local preview: stands in for the host. It provides what the shell and Extended Dashboards give a card at run time
// (React, react-i18next and i18next as window globals, `window.__lyndrix_dashboard`, the --lx-* tokens), then loads the
// BUILT bundle (app/ui/static/ui_bundle.js) and mounts its card. Inputs change the sensors live.
//
//   npm run build && npm run preview       then open http://127.0.0.1:8781/
import React from 'react'
import * as ReactDOMClient from 'react-dom/client'
import i18n from 'i18next'
import * as ReactI18next from 'react-i18next'
import de from '../locales/card_energy.de.json'
import en from '../locales/card_energy.en.json'

type EntityState = { s: string; a: Record<string, unknown> }
type Listener = () => void

const w = window as unknown as Record<string, unknown>
const params = new URLSearchParams(location.search)

// --- the shell's globals ---------------------------------------------------------------------------------------
await i18n.use(ReactI18next.initReactI18next).init({
  lng: params.get('lang') === 'de' ? 'de' : 'en',
  fallbackLng: 'en',
  // `?corei18n=0` leaves the core's catalogue out: the card then shows the texts compiled into its bundle.
  resources: params.get('corei18n') === '0' ? {} : { en: { card_energy: en }, de: { card_energy: de } },
  interpolation: { escapeValue: false },
})
w.__lyndrix_react = React
w.__lyndrix_react_dom_client = ReactDOMClient
w.__lyndrix_react_i18next = ReactI18next
w.__lyndrix_i18n = i18n

// --- the host's entity store ------------------------------------------------------------------------------------
const ENTITIES = {
  grid: 'demo/sensor.example_grid_power',
  solar: 'demo/sensor.example_solar_power',
  battery: 'demo/sensor.example_battery_power',
  battery_level: 'demo/sensor.example_battery_level',
  home: 'demo/sensor.example_home_power',
} as const
type Field = keyof typeof ENTITIES

const states = new Map<string, EntityState>()
const listeners = new Set<Listener>()
let version = 0
let linkOpen = true
const notify = () => {
  version++
  listeners.forEach((l) => l())
}
const subscribe = (l: Listener) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
const snapshot = () => version

const power = (value: string, unit: string): EntityState => ({ s: value, a: { unit_of_measurement: unit, device_class: 'power' } })
const SCENARIOS: Record<string, Record<Field, [string, string]>> = {
  importing: { grid: ['1500', 'W'], solar: ['0', 'W'], battery: ['0', 'W'], battery_level: ['64', '%'], home: ['', ''] },
  exporting: { grid: ['-2.4', 'kW'], solar: ['3.0', 'kW'], battery: ['0', 'W'], battery_level: ['100', '%'], home: ['', ''] },
  charging: { grid: ['0', 'W'], solar: ['2400', 'W'], battery: ['-1500', 'W'], battery_level: ['42', '%'], home: ['', ''] },
  discharging: { grid: ['0', 'W'], solar: ['0', 'W'], battery: ['900', 'W'], battery_level: ['17', '%'], home: ['', ''] },
  unavailable: { grid: ['unavailable', 'W'], solar: ['1100', 'W'], battery: ['unknown', 'W'], battery_level: ['81', '%'], home: ['', ''] },
}
function apply(name: string) {
  for (const field of Object.keys(ENTITIES) as Field[]) {
    const [value, unit] = SCENARIOS[name][field]
    if (value === '') states.delete(ENTITIES[field])
    else states.set(ENTITIES[field], unit === '%' ? { s: value, a: { unit_of_measurement: '%', device_class: 'battery' } } : power(value, unit))
  }
  notify()
}

let lastOpened = ''
w.__lyndrix_dashboard = {
  useEntities: (ids: readonly string[]) => {
    React.useSyncExternalStore(subscribe, snapshot)
    return Object.fromEntries(ids.map((id) => [id, states.get(id)]))
  },
  useLinkOpen: () => {
    React.useSyncExternalStore(subscribe, snapshot)
    return linkOpen
  },
  openMore: (entity: string) => {
    lastOpened = entity
    notify()
  },
  Icon: ({ name }: { name: string }) => <span aria-hidden="true">{name === 'cloud_off' ? '\u2301' : '\u2022'}</span>,
}

// --- the card -----------------------------------------------------------------------------------------------------
await new Promise<void>((resolve, reject) => {
  const script = document.createElement('script')
  script.src = '/ui_bundle.js'
  script.onload = () => resolve()
  script.onerror = () => reject(new Error('ui_bundle.js not found - run `npm run build`'))
  document.head.appendChild(script)
})
type Definition = { component: React.ComponentType<{ config: Record<string, unknown>; dashboard: unknown; readonly: boolean }> }
const pack = (w.__lyndrix_plugin_lyndrix_card_energy as { cards: Record<string, Definition> }).cards
const Card = pack['energy-flow'].component

const SIZES: Record<string, [number, number]> = { smaller: [290, 131], default: [458, 199], larger: [626, 267] }
const UNITS = ['W', 'kW', '%', 'kWh']

const Check = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) => (
  <label style={{ display: 'inline-flex', gap: 4 }}>
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    {label}
  </label>
)

function Preview() {
  React.useSyncExternalStore(subscribe, snapshot)
  const [size, setSize] = React.useState('default')
  const [theme, setTheme] = React.useState(params.get('theme') === 'light' ? 'light' : 'dark')
  const [config, setConfig] = React.useState<Record<string, unknown>>({
    grid: ENTITIES.grid,
    solar: ENTITIES.solar,
    battery: ENTITIES.battery,
    battery_level: ENTITIES.battery_level,
    invert_grid: false,
    invert_battery: false,
    max_power: 5000,
  })
  React.useEffect(() => void (document.documentElement.dataset.theme = theme), [theme])
  const change = (field: Field, patch: Partial<EntityState> & { remove?: boolean }) => {
    const id = ENTITIES[field]
    const current = states.get(id) ?? { s: '', a: { unit_of_measurement: field === 'battery_level' ? '%' : 'W' } }
    if (patch.remove) states.delete(id)
    else states.set(id, { s: patch.s ?? current.s, a: { ...current.a, ...patch.a } })
    notify()
  }
  const [width, height] = SIZES[size]
  return (
    <main>
      <section id="controls" aria-label="Preview controls">
        <div className="row">
          {Object.keys(SCENARIOS).map((name) => (
            <button key={name} onClick={() => apply(name)}>{name}</button>
          ))}
        </div>
        {(Object.keys(ENTITIES) as Field[]).map((field) => {
          const state = states.get(ENTITIES[field])
          return (
            <label key={field}>
              {field}
              <input
                value={state?.s ?? ''}
                placeholder={field === 'home' ? '(computed)' : '(missing)'}
                onChange={(e) => change(field, e.target.value === '' ? { remove: true } : { s: e.target.value })}
              />
              <select
                value={(state?.a.unit_of_measurement as string) ?? 'W'}
                disabled={!state}
                onChange={(e) => change(field, { a: { unit_of_measurement: e.target.value } })}
              >
                {UNITS.map((unit) => <option key={unit}>{unit}</option>)}
              </select>
            </label>
          )
        })}
        <div className="row">
          <Check label="invert_grid" checked={Boolean(config.invert_grid)} onChange={(on) => setConfig({ ...config, invert_grid: on })} />
          <Check label="invert_battery" checked={Boolean(config.invert_battery)} onChange={(on) => setConfig({ ...config, invert_battery: on })} />
        </div>
        <div className="row">
          {['solar', 'battery', 'battery_level', 'home'].map((field) => (
            <Check
              key={field}
              label={field}
              checked={field in config}
              onChange={(on) => {
                const next = { ...config }
                if (on) next[field] = ENTITIES[field as Field]
                else delete next[field]
                setConfig(next)
              }}
            />
          ))}
        </div>
        <div className="row">
          {Object.keys(SIZES).map((name) => (
            <label key={name} style={{ display: 'inline-flex', gap: 4 }}>
              <input type="radio" name="size" checked={size === name} onChange={() => setSize(name)} />
              {name}
            </label>
          ))}
        </div>
        <div className="row">
          <Check label="stream open" checked={linkOpen} onChange={(on) => { linkOpen = on; notify() }} />
          <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>theme: {theme}</button>
          <label style={{ display: 'inline-flex', gap: 4 }}>
            max_power
            <input
              type="number"
              value={Number(config.max_power)}
              step={500}
              style={{ width: '6rem' }}
              onChange={(e) => setConfig({ ...config, max_power: Number(e.target.value) })}
            />
          </label>
        </div>
        <div id="log">{lastOpened ? `openMore('${lastOpened}')` : 'tap a node'}</div>
      </section>
      <section id="stage">
        <div id="frame" style={{ width, height }}>
          <Card config={config} dashboard={{}} readonly />
        </div>
      </section>
    </main>
  )
}

apply(params.get('scenario') && params.get('scenario')! in SCENARIOS ? params.get('scenario')! : 'importing')
ReactDOMClient.createRoot(document.getElementById('app') as HTMLElement).render(<Preview />)
