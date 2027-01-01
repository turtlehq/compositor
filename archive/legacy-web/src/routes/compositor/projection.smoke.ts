// Projection setup smoke: `bun src/routes/compositor/projection.smoke.ts`.

import { createGraphClient } from './graph.js';
import { confirmSpaceProjection, createSpace } from './ops.js';
import { projectLayout, projectSpaceTrack } from './project.js';

const g = createGraphClient();

await createSpace(g, { id: 'pending', title: 'Pending desktop' });
let track = projectSpaceTrack(g);
const pending = track.find((s) => s.id === 'space:pending');
if (!pending || pending.projectionSetupComplete) {
	throw new Error('expected new space to be pending (no root)');
}
if (projectLayout(g, 'pending')) {
	throw new Error('expected no layout while pending');
}

await confirmSpaceProjection(g, 'pending', 'tiling');
track = projectSpaceTrack(g);
const ready = track.find((s) => s.id === 'space:pending');
if (!ready?.projectionSetupComplete) {
	throw new Error('expected space to be ready after confirm');
}
if (!projectLayout(g, 'pending')?.root) {
	throw new Error('expected layout root after confirm');
}

console.log('projection.smoke: ok');
