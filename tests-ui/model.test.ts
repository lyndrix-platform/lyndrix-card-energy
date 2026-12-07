import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  directionOf,
  formatPower,
  lineWidth,
  picture,
  readPercent,
  readPower,
} from '../app/ui/react/energy/model'

const state = (s: string, unit?: string) => ({ s, a: unit === undefined ? {} : { unit_of_measurement: unit } })

test('readPower understands W, kW and MW and no unit as W', () => {
  assert.deepEqual(readPower('x', state('1500', 'W')), { ok: true, value: 1500 })
  assert.deepEqual(readPower('x', state('1.5', 'kW')), { ok: true, value: 1500 })
  assert.deepEqual(readPower('x', state('0.002', 'MW')), { ok: true, value: 2000 })
  assert.deepEqual(readPower('x', state('-300')), { ok: true, value: -300 })
})

test('readPower names the reason when there is no number', () => {
  assert.deepEqual(readPower(undefined, undefined), { ok: false, gap: 'not_configured' })
  assert.deepEqual(readPower('x', undefined), { ok: false, gap: 'missing' })
  assert.deepEqual(readPower('x', state('unavailable')), { ok: false, gap: 'unavailable' })
  assert.deepEqual(readPower('x', state('unknown')), { ok: false, gap: 'unavailable' })
  assert.deepEqual(readPower('x', state('abc', 'W')), { ok: false, gap: 'unavailable' })
  assert.deepEqual(readPower('x', state('', 'W')), { ok: false, gap: 'unavailable' })
  assert.deepEqual(readPower('x', state('12', 'kWh')), { ok: false, gap: 'unit' })
})

test('readPercent clamps and refuses other units', () => {
  assert.deepEqual(readPercent('x', state('64', '%')), { ok: true, value: 64 })
  assert.deepEqual(readPercent('x', state('120', '%')), { ok: true, value: 100 })
  assert.deepEqual(readPercent('x', state('-3')), { ok: true, value: 0 })
  assert.deepEqual(readPercent('x', state('64', 'W')), { ok: false, gap: 'unit' })
})

test('home is grid + solar + battery when no home sensor is configured', () => {
  const states = { g: state('500', 'W'), s: state('2', 'kW'), b: state('-700', 'W') }
  const pic = picture({ grid: 'g', solar: 's', battery: 'b' }, states)
  assert.deepEqual(pic.home, { ok: true, value: 1800 })
  assert.equal(pic.homeComputed, true)
})

test('home from grid alone, never below zero', () => {
  assert.deepEqual(picture({ grid: 'g' }, { g: state('-400', 'W') }).home, { ok: true, value: 0 })
  assert.deepEqual(picture({ grid: 'g' }, { g: state('400', 'W') }).home, { ok: true, value: 400 })
})

test('home is unknown while any configured part is unknown', () => {
  const states = { g: state('500', 'W'), s: state('unavailable') }
  assert.deepEqual(picture({ grid: 'g', solar: 's' }, states).home, { ok: false, gap: 'unavailable' })
  assert.deepEqual(picture({ grid: 'g', solar: 'nope' }, { g: states.g }).home, { ok: false, gap: 'missing' })
})

test('a configured home sensor is used as it is', () => {
  const pic = picture({ grid: 'g', home: 'h' }, { g: state('1', 'W'), h: state('900', 'W') })
  assert.deepEqual(pic.home, { ok: true, value: 900 })
  assert.equal(pic.homeComputed, false)
})

test('invert flips grid and battery, not solar or home', () => {
  const states = { g: state('500', 'W'), b: state('200', 'W'), s: state('100', 'W') }
  const pic = picture({ grid: 'g', battery: 'b', solar: 's', invert_grid: true, invert_battery: true }, states)
  assert.deepEqual(pic.grid, { ok: true, value: -500 })
  assert.deepEqual(pic.battery, { ok: true, value: -200 })
  assert.deepEqual(pic.solar, { ok: true, value: 100 })
})

test('max_power falls back to 5000', () => {
  assert.equal(picture({ grid: 'g' }, {}).maxPower, 5000)
  assert.equal(picture({ grid: 'g', max_power: 8000 }, {}).maxPower, 8000)
  assert.equal(picture({ grid: 'g', max_power: -1 }, {}).maxPower, 5000)
})

test('direction relative to the hub', () => {
  const ok = (value: number) => ({ ok: true as const, value })
  assert.equal(directionOf('grid', ok(100)), 'in')
  assert.equal(directionOf('grid', ok(-100)), 'out')
  assert.equal(directionOf('grid', ok(3)), 'idle')
  assert.equal(directionOf('solar', ok(100)), 'in')
  assert.equal(directionOf('solar', ok(-100)), 'idle')
  assert.equal(directionOf('battery', ok(100)), 'in')
  assert.equal(directionOf('battery', ok(-100)), 'out')
  assert.equal(directionOf('home', ok(100)), 'out')
  assert.equal(directionOf('home', { ok: false, gap: 'missing' }), 'idle')
})

test('line width grows with power and stops at max_power', () => {
  const ok = (value: number) => ({ ok: true as const, value })
  assert.equal(lineWidth(ok(0), 5000), 1.5)
  assert.equal(lineWidth(ok(2500), 5000), 3.75)
  assert.equal(lineWidth(ok(-5000), 5000), 6)
  assert.equal(lineWidth(ok(50000), 5000), 6)
})

test('formatPower: W below 1000, then kW', () => {
  assert.deepEqual(formatPower(-640.4, 'en'), { text: '640', unit: 'W' })
  assert.deepEqual(formatPower(1234, 'en'), { text: '1.23', unit: 'kW' })
  assert.deepEqual(formatPower(1234, 'de'), { text: '1,23', unit: 'kW' })
  assert.deepEqual(formatPower(12340, 'en'), { text: '12.3', unit: 'kW' })
})
