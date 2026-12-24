// Bundle src/ into dist/app.mjs, one ES module QML can import.
import { build } from 'esbuild';
import { compile } from 'svelte/compiler';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const renderer = fileURLToPath(new URL('./src/renderer.js', import.meta.url));

const svelte = {
	name: 'svelte',
	setup(b) {
		b.onLoad({ filter: /\.svelte$/ }, async ({ path }) => {
			const source = await readFile(path, 'utf8');
			const { js, warnings } = compile(source, {
				filename: path,
				generate: 'client',
				dev: false,
				css: 'external',
				experimental: { customRenderer: renderer }
			});
			return {
				contents: js.code,
				warnings: warnings.map((w) => ({ text: w.message }))
			};
		});
	}
};

await build({
	entryPoints: ['src/main.js'],
	outfile: 'dist/app.mjs',
	bundle: true,
	format: 'esm',
	platform: 'neutral',
	mainFields: ['module', 'main'],
	conditions: ['svelte-custom-renderer', 'production'],
	// QML's JS engine (V4) is not a current browser: it has no async
	// functions and no class private fields, so lower both. es2016 turns
	// async functions into generators, which V4 does run.
	target: 'es2016',
	inject: ['src/globals.js'],
	plugins: [svelte],
	logLevel: 'info'
});
