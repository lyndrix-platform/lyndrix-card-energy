// The BUILT bundle (app/ui/static/ui_bundle.js), run the way the host runs it: as a classic script in a window that
// has the shell's globals. React is supplied from outside - if the bundle had bundled its own, the hooks below
// would fail with "invalid hook call".
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import vm from 'node:vm'
import React from 'react'
import * as ReactDOMClient from 'react-dom/client'
import * as ReactI18next from 'react-i18next'
import { GRID, SOLAR, initI18n, installHost, power, render } from './support'

const ROOT = process.cwd()
const bundlePath = join(ROOT, 'app', 'ui', 'static', 'ui_bundle.js')
const cardsFile = JSON.parse(readFileSync(join(ROOT, 'app', 'cards.json'), 'utf8'))

/** What the host computes in registry.ts (`bundleGlobalName`). */
const bundleGlobalName = (pluginId: string): string => `__lyndrix_plugin_${pluginId.replace(/[^A-Za-z0-9]/g, '_')}`

const manifestId = /^\s*id="(lyndrix\.card\.[a-z0-9_]+)",$/m.exec(readFileSync(join(ROOT, 'entrypoint.py'), 'utf8'))?.[1] as string

interface Recorded { added: [string, string, unknown, boolean, boolean][] }

function loadBundle(): { exposed: Record<string, unknown>; recorded: Recorded; context: Record<string, unknown> } {
  const recorded: Recorded = { added: [] }
  const context: Record<string, unknown> = {
    __lyndrix_react: React,
    __lyndrix_react_dom_client: ReactDOMClient,
    __lyndrix_react_i18next: ReactI18next,
    __lyndrix_i18n: {
      isInitialized: true,
      addResourceBundle: (...args: [string, string, unknown, boolean, boolean]) => recorded.added.push(args),
      on: () => undefined,
    },
    console,
  }
  context.window = context
  // the host global of the test's own realm, if a test installed one
  context.__lyndrix_dashboard = (globalThis as unknown as Record<string, unknown>).__lyndrix_dashboard
  vm.createContext(context)
  vm.runInContext(readFileSync(bundlePath, 'utf8'), context, { filename: 'ui_bundle.js' })
  return { exposed: context[bundleGlobalName(manifestId)] as Record<string, unknown>, recorded, context }
}

test('the manifest id yields the global name the bundle is built for', () => {
  assert.equal(manifestId, 'lyndrix.card.energy')
  assert.equal(bundleGlobalName(manifestId), '__lyndrix_plugin_lyndrix_card_energy')
})

test('the bundle sets exactly one global and exposes cards["energy-flow"]', () => {
  const { exposed, context } = loadBundle()
  const globals = Object.keys(context).filter((k) => k.startsWith('__lyndrix_plugin_'))
  assert.deepEqual(globals, [bundleGlobalName(manifestId)])
  const cards = exposed.cards as Record<string, Record<string, unknown>>
  assert.deepEqual(Object.keys(cards), ['energy-flow'])
  const card = cards['energy-flow']
  assert.equal(typeof card.component, 'function')
  assert.equal(typeof card.size, 'function')
  assert.deepEqual(JSON.parse(JSON.stringify((card.size as (c: unknown) => unknown)({ grid: 'x' }))), { columns: 4, rows: 3 })
})

test('the bundled schema and attributes equal app/cards.json', () => {
  const card = (loadBundle().exposed.cards as Record<string, Record<string, unknown>>)['energy-flow']
  const source = cardsFile.cards['energy-flow']
  // JSON round trip: the VM's objects belong to another realm
  assert.deepEqual(JSON.parse(JSON.stringify(card.schema)), source.schema)
  assert.deepEqual(JSON.parse(JSON.stringify(card.attributes)), source.attributes)
})

test('the bundle registers its texts without overwriting the core catalogue', () => {
  const { recorded } = loadBundle()
  assert.deepEqual(recorded.added.map((a) => [a[0], a[1], a[3], a[4]]).sort(), [
    ['de', 'card_energy', true, false],
    ['en', 'card_energy', true, false],
  ])
})

test('the built component renders with the shell\'s React', async () => {
  await initI18n('en')
  installHost({ [GRID]: power(1500), [SOLAR]: power(3000) })
  const { exposed } = loadBundle()
  const component = (exposed.cards as Record<string, { component: React.ComponentType<never> }>)['energy-flow'].component
  const html = render(component, { grid: GRID, solar: SOLAR })
  assert.match(html, /lxce-node--solar/)
  assert.match(html, /3\.00<!-- -->|3\.00/)
  assert.match(html, /1\.50/)
})

test('the bundle does not contain a copy of React', () => {
  const code = readFileSync(bundlePath, 'utf8')
  assert.ok(!code.includes('react.element') && !code.includes('__SECRET_INTERNALS'), 'React internals found in the bundle')
  assert.ok(!/https?:\/\//.test(code.replace(/http:\/\/www\.w3\.org\/\d+\/\w+/g, '')), 'no external address in the bundle')
})

test('the committed bundle is built from the committed sources', () => {
  const run = spawnSync(process.execPath, [join(ROOT, 'scripts', 'source-hash.mjs'), '--check'], { encoding: 'utf8' })
  assert.equal(run.status, 0, run.stderr)
})
