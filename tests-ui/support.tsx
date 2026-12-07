// A stand-in for the host: `window.__lyndrix_dashboard` with the slice of its API the card uses, and an i18next
// instance with the card's real locale files, as the shell would have after loading the core's catalogue.
import React from 'react'
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { renderToStaticMarkup } from 'react-dom/server'
import de from '../locales/card_energy.de.json'
import en from '../locales/card_energy.en.json'
import type { EntityState } from '../app/ui/react/energy/model'

export const GRID = 'ha/sensor.example_grid_power'
export const SOLAR = 'ha/sensor.example_solar_power'
export const BATTERY = 'ha/sensor.example_battery_power'
export const LEVEL = 'ha/sensor.example_battery_level'
export const HOME = 'ha/sensor.example_home_power'

export const power = (value: string | number, unit: string | null = 'W'): EntityState => ({
  s: String(value),
  a: { ...(unit === null ? {} : { unit_of_measurement: unit }), device_class: 'power' },
})
export const percent = (value: number): EntityState => ({ s: String(value), a: { unit_of_measurement: '%', device_class: 'battery' } })
export const gone = (s: 'unavailable' | 'unknown' = 'unavailable'): EntityState => ({ s, a: {} })

export const FULL = { grid: GRID, solar: SOLAR, battery: BATTERY, battery_level: LEVEL }

export async function initI18n(lng = 'en'): Promise<void> {
  if (!i18n.isInitialized) {
    await i18n.use(initReactI18next).init({
      lng,
      fallbackLng: 'en',
      resources: { en: { card_energy: en }, de: { card_energy: de } },
      ns: ['card_energy'],
      interpolation: { escapeValue: false },
    })
  }
  await i18n.changeLanguage(lng)
}

export interface Fake {
  opened: { entity: string; title?: string }[]
}

/** Install the fake host. `states` is read at render time, so a test can change it between renders. */
export function installHost(states: Record<string, EntityState | undefined>, options: { open?: boolean } = {}): Fake {
  const fake: Fake = { opened: [] }
  ;(globalThis as unknown as { window: unknown }).window = globalThis
  ;(globalThis as unknown as { __lyndrix_dashboard: unknown }).__lyndrix_dashboard = {
    useEntities: (ids: readonly string[]) => Object.fromEntries(ids.map((id) => [id, states[id]])),
    useLinkOpen: () => options.open ?? true,
    openMore: (entity: string, title?: string) => fake.opened.push({ entity, title }),
    Icon: ({ name }: { name: string }) => <span className="fake-icon" data-name={name} />,
  }
  return fake
}

export function render(component: React.ComponentType<never>, config: Record<string, unknown>): string {
  const Card = component as unknown as React.ComponentType<{ config: Record<string, unknown>; dashboard: unknown; readonly: boolean }>
  return renderToStaticMarkup(<Card config={config} dashboard={{}} readonly />)
}

/** The visible text of every node, in order: `[{label, value, caption}]`. */
export function nodes(html: string): { label: string; value: string; caption: string }[] {
  const out: { label: string; value: string; caption: string }[] = []
  for (const group of html.split('<g class="lxce-node ').slice(1)) {
    const text = (cls: string) => {
      const match = new RegExp(`<text class="lxce-${cls}"[^>]*>(.*?)</text>`).exec(group)
      return match ? match[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ') : ''
    }
    out.push({ label: text('label'), value: text('value'), caption: text('caption') })
  }
  return out
}
