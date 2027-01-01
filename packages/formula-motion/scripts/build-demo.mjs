#!/usr/bin/env bun
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outdir = join(root, 'dist')
mkdirSync(outdir, { recursive: true })

const result = await Bun.build({
	entrypoints: [join(root, 'src/demo/main.ts')],
	outdir,
	target: 'browser',
	minify: true,
})
if (!result.success) {
	for (const log of result.logs) console.error(log)
	process.exit(1)
}

copyFileSync(join(root, 'src/demo/index.html'), join(outdir, 'index.html'))
copyFileSync(join(root, 'src/demo/styles.css'), join(outdir, 'styles.css'))
console.log(`built demo -> ${outdir}`)
