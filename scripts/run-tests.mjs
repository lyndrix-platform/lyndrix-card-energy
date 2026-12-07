// Runs tests-ui/*.test.tsx with Node's built-in test runner. The repository ships no test framework: the tests are
// bundled with esbuild (a Vite dependency) so they can import the TypeScript sources, then handed to `node --test`.
import { build } from 'esbuild'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = 'tests-ui'
const entries = readdirSync(dir).filter((f) => /\.test\.tsx?$/.test(f)).map((f) => join(dir, f))
const out = mkdtempSync(join(tmpdir(), 'card-energy-ui-tests-'))
try {
  await build({
    entryPoints: entries,
    outdir: out,
    bundle: true,
    platform: 'node',
    format: 'esm',
    outExtension: { '.js': '.mjs' },
    logLevel: 'warning',
    jsx: 'transform',
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  })
  const files = entries.map((e) => join(out, e.slice(dir.length + 1).replace(/\.tsx?$/, '.mjs')))
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=spec', ...files], { stdio: 'inherit' })
  process.exitCode = r.status ?? 1
} finally {
  rmSync(out, { recursive: true, force: true })
}
