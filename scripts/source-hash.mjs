// Fingerprint of everything the built bundle is made of. `npm run build` writes it next to the bundle
// (app/ui/static/ui_bundle.sources.sha256); the tests compare it with the sources as they are now, so a bundle that
// is older than its sources cannot be committed unnoticed.
//
//   node scripts/source-hash.mjs           print the current fingerprint
//   node scripts/source-hash.mjs --check   exit 1 unless the committed fingerprint matches
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
export const STAMP = join(ROOT, 'app', 'ui', 'static', 'ui_bundle.sources.sha256')

/** Files and folders (relative to the repository root) that go into the bundle. */
const INPUTS = ['app/ui/react', 'app/cards.json', 'locales', 'vite.ui.config.ts', 'tsconfig.json', 'package-lock.json']

function files(path) {
  const stat = statSync(path)
  if (!stat.isDirectory()) return [path]
  return readdirSync(path).sort().flatMap((name) => files(join(path, name)))
}

export function sourceHash() {
  const hash = createHash('sha256')
  const all = INPUTS.flatMap((input) => files(join(ROOT, input))).sort()
  for (const file of all) {
    hash.update(relative(ROOT, file).split(sep).join('/'))
    hash.update('\0')
    // Line endings must not change the fingerprint (a checkout on another system).
    hash.update(readFileSync(file, 'utf8').replace(/\r\n/g, '\n'))
    hash.update('\0')
  }
  return hash.digest('hex')
}

export function committedHash() {
  return existsSync(STAMP) ? readFileSync(STAMP, 'utf8').trim() : null
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const current = sourceHash()
  if (process.argv.includes('--check')) {
    const committed = committedHash()
    if (committed !== current) {
      console.error(`ui_bundle.js is out of date (sources ${current.slice(0, 12)}, bundle ${committed?.slice(0, 12) ?? 'unstamped'}): run npm run build`)
      process.exit(1)
    }
    console.log('ui_bundle.js matches its sources')
  } else {
    console.log(current)
  }
}
