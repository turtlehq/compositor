// Turns build.mjs's QML bundle into one with the agent in it (DEVTOOLS=1).
import { fileURLToPath } from 'node:url';
import { hubPort } from './hub.mjs';

const at = (file) => fileURLToPath(new URL(file, import.meta.url));

export const devtools = {
	name: 'devtools',
	setup(b) {
		b.initialOptions.entryPoints = [at('./agent/main.js')];
		b.initialOptions.define = {
			...b.initialOptions.define,
			DEVTOOLS_URL: JSON.stringify(`http://127.0.0.1:${hubPort()}`)
		};
		const wrapper = at('./agent/create-renderer.js');
		b.onResolve({ filter: /^svelte\/renderer$/ }, ({ importer }) => (importer === wrapper ? null : { path: wrapper }));
	}
};
