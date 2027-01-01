// Layout preset smoke: `bun src/routes/compositor/layoutPresets.smoke.ts`.

import { createGraphClient } from './graph.js';
import { confirmSpaceProjection, createSpace } from './ops.js';
import { collectPaneIds, projectLayout } from './project.js';

const g = createGraphClient();

await createSpace(g, { id: 'zed', title: 'Zed sketch' });
await confirmSpaceProjection(g, 'zed', 'tiling', 'zed-like');

const layout = projectLayout(g, 'zed');
if (!layout?.root || !('views' in layout.root)) {
	throw new Error('expected split root for zed-like preset');
}
const panes = collectPaneIds(g, 'zed');
if (panes.length !== 3) {
	throw new Error(`expected 3 panes (2 editors + dock), got ${panes.length}`);
}

await createSpace(g, { id: 'empty', title: 'Empty sketch' });
await confirmSpaceProjection(g, 'empty', 'tiling', 'empty');
const emptyPanes = collectPaneIds(g, 'empty');
if (emptyPanes.length !== 1) {
	throw new Error(`expected 1 pane for empty preset, got ${emptyPanes.length}`);
}

console.log('layoutPresets.smoke: ok');
