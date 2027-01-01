// Floating projection smoke: `bun src/routes/compositor/floating.smoke.ts`.

import { createGraphClient } from './graph.js';
import { confirmSpaceProjection, createSpace } from './ops.js';
import { projectFloatingDesktop } from './floatingProject.js';
import { projectSpaceTrack } from './project.js';

const g = createGraphClient();

await createSpace(g, { id: 'float-empty', title: 'Float empty' });
await confirmSpaceProjection(g, 'float-empty', 'floating', 'empty');
let track = projectSpaceTrack(g);
const empty = track.find((s) => s.id === 'space:float-empty');
if (!empty?.projectionSetupComplete || empty.windowCount !== 0) {
	throw new Error('expected seeded empty floating desktop');
}
const emptyDesk = projectFloatingDesktop(g, 'float-empty');
if (!emptyDesk || emptyDesk.frames.length !== 0) {
	throw new Error('expected zero frames for empty preset');
}

await createSpace(g, { id: 'float-ed', title: 'Float editor' });
await confirmSpaceProjection(g, 'float-ed', 'floating', 'editor');
track = projectSpaceTrack(g);
const ed = track.find((s) => s.id === 'space:float-ed');
if (!ed?.projectionSetupComplete || ed.windowCount !== 1) {
	throw new Error('expected one frame for editor preset');
}
const edDesk = projectFloatingDesktop(g, 'float-ed');
if (!edDesk || edDesk.frames.length !== 1 || edDesk.frames[0]?.projection !== 'projection:editor') {
	throw new Error('expected editor surface on frame');
}

console.log('floating.smoke: ok');
