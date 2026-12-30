#!/usr/bin/env bun
import { join, resolve, dirname, extname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const port = Number(process.env.PORT ?? 4173)
const types = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
}

const server = Bun.serve({
	port,
	async fetch(req) {
		const url = new URL(req.url)
		const rel = url.pathname === '/' ? '/index.html' : url.pathname
		const file = Bun.file(join(dist, rel))
		if (!(await file.exists())) return new Response('not found', { status: 404 })
		return new Response(file, {
			headers: { 'content-type': types[extname(rel)] ?? 'application/octet-stream' },
		})
	},
})
console.log(`formula-motion demo: http://localhost:${server.port}`)
