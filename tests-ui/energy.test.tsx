import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import { CSS } from '../app/ui/react/energy/style'
import { EnergyFlow, sizeOf } from '../app/ui/react/energy/EnergyFlow'
import { BATTERY, FULL, GRID, HOME, LEVEL, SOLAR, gone, initI18n, installHost, nodes, percent, power, render } from './support'

before(() => initI18n('en'))

const byLabel = (html: string, label: string) => {
  const found = nodes(html).find((n) => n.label.toLowerCase() === label.toLowerCase())
  assert.ok(found, `no ${label} node in ${html.slice(0, 200)}`)
  return found
}

test('importing: grid pulls, solar idle, home is what the grid delivers', () => {
  installHost({ [GRID]: power(1500), [SOLAR]: power(0), [BATTERY]: power(0), [LEVEL]: percent(64) })
  const html = render(EnergyFlow as never, FULL)
  assert.deepEqual(byLabel(html, 'Grid'), { label: 'Grid', value: '1.50kW', caption: 'Drawing' })
  assert.equal(byLabel(html, 'Home').value, '1.50kW')
  assert.equal(byLabel(html, 'Solar').caption, '')
  assert.equal(byLabel(html, 'Battery').caption, '64 %')
  // grid flows towards the hub; solar, battery are idle: exactly one animated line plus the home line
  assert.equal(html.match(/lxce-line--in/g)?.length, 1)
})

test('exporting: negative grid is feeding in, home is solar minus export', () => {
  installHost({ [GRID]: power(-2400), [SOLAR]: power(3000), [BATTERY]: power(0), [LEVEL]: percent(100) })
  const html = render(EnergyFlow as never, FULL)
  assert.deepEqual(byLabel(html, 'Grid'), { label: 'Grid', value: '2.40kW', caption: 'Feeding in' })
  assert.equal(byLabel(html, 'Solar').value, '3.00kW')
  assert.equal(byLabel(html, 'Home').value, '600W')
  assert.match(html, /lxce-line--out lxce-line--anim lxce-line--rev/) // grid line runs away from the hub
})

test('battery charging and discharging', () => {
  installHost({ [GRID]: power(0), [SOLAR]: power(2000), [BATTERY]: power(-800), [LEVEL]: percent(40) })
  const charging = byLabel(render(EnergyFlow as never, FULL), 'Battery')
  assert.deepEqual(charging, { label: 'Battery', value: '800W', caption: 'Charging · 40 %' })
  installHost({ [GRID]: power(0), [SOLAR]: power(0), [BATTERY]: power(800), [LEVEL]: percent(39.6) })
  const html = render(EnergyFlow as never, FULL)
  assert.deepEqual(byLabel(html, 'Battery'), { label: 'Battery', value: '800W', caption: 'Discharging · 40 %' })
  assert.equal(byLabel(html, 'Home').value, '800W', 'battery discharge feeds the home')
})

test('kW and W sensors side by side', () => {
  installHost({ [GRID]: power('0.45', 'kW'), [SOLAR]: power('4.2', 'kW'), [BATTERY]: power(-1200, 'W'), [LEVEL]: percent(50) })
  const html = render(EnergyFlow as never, FULL)
  assert.equal(byLabel(html, 'Grid').value, '450W')
  assert.equal(byLabel(html, 'Solar').value, '4.20kW')
  assert.equal(byLabel(html, 'Battery').value, '1.20kW')
  assert.equal(byLabel(html, 'Home').value, '3.45kW') // 450 + 4200 - 1200
})

test('the invert flags flip the meters', () => {
  installHost({ [GRID]: power(700), [BATTERY]: power(300) })
  const html = render(EnergyFlow as never, { grid: GRID, battery: BATTERY, invert_grid: true, invert_battery: true })
  assert.equal(byLabel(html, 'Grid').caption, 'Feeding in')
  assert.equal(byLabel(html, 'Battery').caption, 'Charging')
  assert.equal(byLabel(html, 'Home').value, '0W')
})

test('a configured home sensor wins over the computed value and is tappable', () => {
  installHost({ [GRID]: power(100), [HOME]: power(900) })
  const html = render(EnergyFlow as never, { grid: GRID, home: HOME })
  assert.equal(byLabel(html, 'Home').value, '900W')
  assert.match(html, /aria-label="Home: 900 W\. Home: show details"/)
})

test('a computed home is not tappable, entity nodes are', () => {
  installHost({ [GRID]: power(100) })
  const html = render(EnergyFlow as never, { grid: GRID })
  const home = html.split('<g class="lxce-node ').find((g) => g.startsWith('lxce-node--home'))
  assert.ok(home && !home.includes('role="button"') && home.includes('role="img"'))
  const grid = html.split('<g class="lxce-node ').find((g) => g.startsWith('lxce-node--grid'))
  assert.ok(grid?.includes('role="button"') && grid.includes('tabindex="0"'))
})

test('only configured nodes are drawn', () => {
  installHost({ [GRID]: power(100) })
  assert.deepEqual(nodes(render(EnergyFlow as never, { grid: GRID })).map((n) => n.label), ['Grid', 'Home'])
  assert.deepEqual(nodes(render(EnergyFlow as never, { grid: GRID, solar: SOLAR })).map((n) => n.label), ['Grid', 'Solar', 'Home'])
})

test('unavailable sensor: value dash, reason as caption, home unknown', () => {
  installHost({ [GRID]: gone('unavailable'), [SOLAR]: power(1000) })
  const html = render(EnergyFlow as never, { grid: GRID, solar: SOLAR })
  assert.deepEqual(byLabel(html, 'Grid'), { label: 'Grid', value: '–', caption: 'Unavailable' })
  assert.deepEqual(byLabel(html, 'Home'), { label: 'Home', value: '–', caption: 'Unavailable' })
  assert.equal(byLabel(html, 'Solar').value, '1.00kW', 'the others keep showing')
  assert.match(html, /lxce-node--grid lxce-node--gap/)
})

test('unknown state reads like unavailable', () => {
  installHost({ [GRID]: gone('unknown') })
  assert.equal(byLabel(render(EnergyFlow as never, { grid: GRID }), 'Grid').caption, 'Unavailable')
})

test('entity the host does not know: "Not found"', () => {
  installHost({ [SOLAR]: power(1000) })
  const html = render(EnergyFlow as never, { grid: GRID, solar: SOLAR })
  assert.deepEqual(byLabel(html, 'Grid'), { label: 'Grid', value: '–', caption: 'Not found' })
  assert.equal(byLabel(html, 'Home').caption, 'Not found')
})

test('a sensor in the wrong unit is not drawn as power', () => {
  installHost({ [GRID]: power(12, 'kWh') })
  assert.deepEqual(byLabel(render(EnergyFlow as never, { grid: GRID }), 'Grid'), { label: 'Grid', value: '–', caption: 'Wrong unit' })
})

test('closed stream: marked as stale, no animation; open stream animates', () => {
  const states = { [GRID]: power(1500), [SOLAR]: power(2000) }
  installHost(states, { open: false })
  const stale = render(EnergyFlow as never, { grid: GRID, solar: SOLAR })
  assert.match(stale, /role="status"[^>]*>.*Not live/)
  assert.match(stale, /data-name="cloud_off"/)
  assert.ok(!stale.includes('lxce-line--anim'), 'nothing moves while the values are stale')
  assert.match(stale, /lxce-line--flow/, 'the last known flow stays visible')
  installHost(states, { open: true })
  const live = render(EnergyFlow as never, { grid: GRID, solar: SOLAR })
  assert.ok(!live.includes('role="status"'))
  assert.match(live, /lxce-line--anim/)
})

test('German texts and number format', async () => {
  await initI18n('de')
  installHost({ [GRID]: power(-1234.5), [SOLAR]: power(2000), [BATTERY]: power(-100), [LEVEL]: percent(80) })
  const html = render(EnergyFlow as never, FULL)
  assert.deepEqual(byLabel(html, 'Netz'), { label: 'Netz', value: '1,23kW', caption: 'Einspeisung' })
  assert.equal(byLabel(html, 'Batterie').caption, 'Lädt · 80 %')
  assert.equal(byLabel(html, 'Haus').label, 'Haus')
  await initI18n('en')
})

test('the card name labels the picture', () => {
  installHost({ [GRID]: power(1) })
  assert.match(render(EnergyFlow as never, { grid: GRID, name: 'Main house' }), /role="group" aria-label="Main house"/)
  assert.match(render(EnergyFlow as never, { grid: GRID }), /role="group" aria-label="Energy flow"/)
})

test('animation exists only where the user allows motion', () => {
  const outsideMotionQuery = CSS.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}\n/, '')
  assert.ok(CSS.includes('animation:'), 'there is an animation')
  assert.ok(!outsideMotionQuery.includes('animation:'), 'every animation sits inside the no-preference media query')
})

test('no colour literal outside a var() fallback', () => {
  const stripped = CSS.replace(/var\([^()]*(\([^()]*\)[^()]*)*\)/g, '')
  assert.deepEqual(stripped.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? [], [])
})

test('default footprint: larger with solar or battery, smaller without', () => {
  assert.deepEqual(sizeOf({ grid: GRID }), { columns: 4, rows: 3 })
  assert.deepEqual(sizeOf({ grid: GRID, solar: SOLAR }), { columns: 6, rows: 4 })
  assert.deepEqual(sizeOf({ grid: GRID, battery_level: LEVEL }), { columns: 6, rows: 4 })
})
