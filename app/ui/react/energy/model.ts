// Pure model of the energy-flow card: reading sensors, signs, the computed home consumption, number formatting.
// No React, no window access - everything here is unit-testable on its own.

/** The slice of the host's entity state this card uses. */
export interface EntityState {
  /** the state, e.g. `1234.5`, `unavailable` */
  s: string
  /** the attributes the host forwards (`unit_of_measurement`, `device_class` are asked for in cards.json) */
  a: Record<string, unknown>
}

/** Why a node shows no value. */
export type Gap = 'not_configured' | 'missing' | 'unavailable' | 'unit'

/** A sensor read as a number. `watts` is always in W, whatever unit the sensor reports. */
export type Reading = { ok: true; value: number } | { ok: false; gap: Gap }

const FACTORS: Record<string, number> = { w: 1, kw: 1000, mw: 1_000_000 }

/** Below this absolute power (W) a line counts as idle: meters flicker around zero. */
export const IDLE_WATTS = 5

const gap = (reason: Gap): Reading => ({ ok: false, gap: reason })

function numberOf(state: EntityState): number | null {
  if (state.s.trim() === '') return null
  const value = Number(state.s)
  return Number.isFinite(value) ? value : null
}

/**
 * A power sensor in watts. `W`, `kW` and `MW` are understood; a sensor without a unit counts as W. Any other
 * unit (kWh, %, ...) is a gap of its own: showing a kWh counter as power would be a wrong picture.
 */
export function readPower(id: string | undefined, state: EntityState | undefined): Reading {
  if (!id) return gap('not_configured')
  if (!state) return gap('missing')
  if (state.s === 'unavailable' || state.s === 'unknown') return gap('unavailable')
  const value = numberOf(state)
  if (value === null) return gap('unavailable')
  const unit = state.a.unit_of_measurement
  if (unit === undefined || unit === null || unit === '') return { ok: true, value }
  const factor = typeof unit === 'string' ? FACTORS[unit.trim().toLowerCase()] : undefined
  return factor === undefined ? gap('unit') : { ok: true, value: value * factor }
}

/** A percentage (battery level), clamped to 0..100. */
export function readPercent(id: string | undefined, state: EntityState | undefined): Reading {
  if (!id) return gap('not_configured')
  if (!state) return gap('missing')
  if (state.s === 'unavailable' || state.s === 'unknown') return gap('unavailable')
  const value = numberOf(state)
  if (value === null) return gap('unavailable')
  const unit = state.a.unit_of_measurement
  if (unit !== undefined && unit !== null && unit !== '' && unit !== '%') return gap('unit')
  return { ok: true, value: Math.min(100, Math.max(0, value)) }
}

export interface EnergyConfig {
  grid: string
  solar?: string
  battery?: string
  battery_level?: string
  home?: string
  name?: string
  invert_grid?: boolean
  invert_battery?: boolean
  max_power?: number
}

export const DEFAULT_MAX_POWER = 5000

export type States = Record<string, EntityState | undefined>

/** What the card draws. Powers are signed the way the card describes them, after `invert_*`. */
export interface Picture {
  /** + drawing from the grid, - feeding in */
  grid: Reading
  solar: Reading
  /** + discharging, - charging */
  battery: Reading
  level: Reading
  home: Reading
  /** `home` was not configured, so it is the sum of the others */
  homeComputed: boolean
  maxPower: number
}

const flip = (reading: Reading, invert: boolean | undefined): Reading =>
  invert && reading.ok ? { ok: true, value: -reading.value } : reading

/**
 * Read everything the card shows. When no `home` sensor is configured the consumption is
 * grid + solar + battery (grid positive = import, battery positive = discharge, solar counted from 0); it is
 * only known when every configured part is - a missing part would make the number wrong, not just smaller.
 */
export function picture(config: EnergyConfig, states: States): Picture {
  const at = (id: string | undefined) => (id ? states[id] : undefined)
  const grid = flip(readPower(config.grid, at(config.grid)), config.invert_grid)
  const solar = readPower(config.solar, at(config.solar))
  const battery = flip(readPower(config.battery, at(config.battery)), config.invert_battery)
  const level = readPercent(config.battery_level, at(config.battery_level))
  let home: Reading
  const homeComputed = !config.home
  if (!homeComputed) {
    home = readPower(config.home, at(config.home))
  } else {
    const parts = [grid, solar, battery].filter((part) => !(!part.ok && part.gap === 'not_configured'))
    const broken = parts.find((part) => !part.ok)
    if (broken && !broken.ok) home = gap(broken.gap === 'missing' ? 'missing' : 'unavailable')
    else {
      const sum = (grid.ok ? grid.value : 0) + (solar.ok ? Math.max(0, solar.value) : 0) + (battery.ok ? battery.value : 0)
      home = { ok: true, value: Math.max(0, sum) }
    }
  }
  const max = Number(config.max_power)
  return { grid, solar, battery, level, home, homeComputed, maxPower: Number.isFinite(max) && max > 0 ? max : DEFAULT_MAX_POWER }
}

export type Direction = 'idle' | 'in' | 'out'

/** Which way a signed power moves relative to the hub in the middle: `in` towards it, `out` away from it. */
export function directionOf(node: 'grid' | 'solar' | 'battery' | 'home', reading: Reading): Direction {
  if (!reading.ok || Math.abs(reading.value) < IDLE_WATTS) return 'idle'
  if (node === 'home') return 'out'
  if (node === 'solar') return reading.value > 0 ? 'in' : 'idle'
  return reading.value > 0 ? 'in' : 'out' // grid: import flows in; battery: discharge flows in
}

/** Line width in viewBox units: 1.5 for a trickle up to 6 at `max` watts and beyond. */
export function lineWidth(reading: Reading, max: number): number {
  if (!reading.ok) return 1.5
  return Math.round((1.5 + 4.5 * Math.min(1, Math.abs(reading.value) / max)) * 100) / 100
}

export interface Shown {
  text: string
  unit: 'W' | 'kW'
}

/** Absolute power for display: W below 1000, otherwise kW with two decimals (one from 10 kW). */
export function formatPower(watts: number, lang: string): Shown {
  const abs = Math.abs(watts)
  if (abs < 1000) {
    return { text: new Intl.NumberFormat(lang, { maximumFractionDigits: 0 }).format(Math.round(abs)), unit: 'W' }
  }
  const kw = abs / 1000
  const digits = kw >= 10 ? 1 : 2
  return { text: new Intl.NumberFormat(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(kw), unit: 'kW' }
}

export const formatPercent = (value: number, lang: string): string =>
  new Intl.NumberFormat(lang, { maximumFractionDigits: 0 }).format(Math.round(value))
