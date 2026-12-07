// Runs after the Vite build: records which sources the bundle was built from.
import { writeFileSync } from 'node:fs'
import { STAMP, sourceHash } from './source-hash.mjs'

writeFileSync(STAMP, `${sourceHash()}\n`)
console.log(`stamped ${STAMP}`)
