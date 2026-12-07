// Texts. The card's own namespace `card_energy` lives in locales/card_energy.<lang>.json.
//
// The core serves that file to the browser (manifest `i18n_namespace`) and the shell loads it into the same
// i18next instance the host uses (`window.__lyndrix_i18n`); the card reads it with `useTranslation('card_energy')`.
// The same files are also compiled into the bundle and registered *without overwriting*: texts from the core win,
// but the card never shows raw keys when the catalogue has not (yet) delivered the namespace - a freshly installed
// package, an older core, the local preview.
import i18n from 'i18next'
import de from '../../../locales/card_energy.de.json'
import en from '../../../locales/card_energy.en.json'

export const NS = 'card_energy'

export const EMBEDDED: Record<string, Record<string, unknown>> = { en, de }

export function registerEmbeddedTexts(): void {
  const add = () => {
    for (const [lng, texts] of Object.entries(EMBEDDED)) i18n.addResourceBundle(lng, NS, texts, true, false)
  }
  if (i18n.isInitialized) add()
  else i18n.on('initialized', add)
}
