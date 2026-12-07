// Bundle entry. The build (IIFE) assigns this module's exports to
// `window.__lyndrix_plugin_lyndrix_card_energy`; the host reads `cards` from there and registers every entry.
// React, react-i18next and i18next are the shell's (window globals), never bundled.
import cardsFile from '../../cards.json'
import { EnergyFlow, sizeOf } from './energy/EnergyFlow'
import type { CardDefinition } from './host'
import { registerEmbeddedTexts } from './i18n'

registerEmbeddedTexts()

const entry = cardsFile.cards['energy-flow']

// The schema and the attributes come from app/cards.json - the file the server validates against - and nowhere else.
export const cards: Record<string, CardDefinition> = {
  'energy-flow': {
    component: EnergyFlow,
    schema: entry.schema,
    attributes: entry.attributes,
    size: sizeOf,
  },
}
