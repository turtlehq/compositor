#!/usr/bin/env bun
// Copy the frozen formula-core module from trellis-node into src/formula-core.
// Deliberately excludes adapters/ and never edits the copied files.
import { cpSync, rmSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const srcRepo = process.env.TRELLIS_NODE ?? join(process.env.HOME ?? '', 'turtle/os/trellis-node')
const srcDir = join(srcRepo, 'src/formula')
const outDir = join(root, 'src/formula-core')

const commit = execFileSync('git', ['-C', srcRepo, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
const dirty = execFileSync('git', ['-C', srcRepo, 'status', '--short', '--', 'src/formula'], {
  encoding: 'utf8',
}).trim()
if (dirty) {
  console.error(`sync-formula-core: refusing to vendor dirty formula-core:\n${dirty}`)
  process.exit(1)
}

rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })
cpSync(srcDir, outDir, {
  recursive: true,
  filter: (src) => !src.includes(`${join('formula', 'adapters')}`),
})
writeFileSync(
  join(outDir, 'VENDOR.md'),
  [
    '# Vendored formula-core v1',
    '',
    'This directory is a verbatim copy of the frozen formula core from:',
    '',
    `- repo: \`~/turtle/os/trellis-node\``,
    `- commit: \`${commit}\``,
    '- source: `src/formula/` (minus `adapters/`, which this prototype does not use)',
    '- decision: ADR 0059 — frozen formula-core dialect + dialect adapters',
    '- license: AGPL-3.0-or-later (inherits `trellis`)',
    '',
    'Do not edit files here. The prototype treats the frozen core as immutable and adds',
    'motion builtins in `src/motion/` through a separate versioned registry.',
    '',
    'Refresh with:',
    '',
    '```bash',
    'bun scripts/sync-formula-core.mjs',
    '```',
    '',
  ].join('\n'),
)
console.log(`synced formula-core @ ${commit} -> ${outDir} (${readFileSync(join(outDir, 'SPEC.md'), 'utf8').length} B SPEC)`)
