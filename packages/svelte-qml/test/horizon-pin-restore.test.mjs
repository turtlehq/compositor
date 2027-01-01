import test from 'node:test';
import assert from 'node:assert/strict';
import { cloneConfig, findPaneById, findTabGroupForViewId } from '@turtle.tech/compositor';
import { locateView } from '../../../apps/compositor/src/layout/layout-ops.js';
import {
	capturePinRestoreSlot,
	restorePinnedViewAtSlot,
} from '../../../apps/compositor/src/layout/pin-restore.js';

const splitConfig = {
	root: {
		direction: 'horizontal',
		splitPoints: [0.5],
		views: [
			{ id: 'p-left', tabs: ['v-preview'], activeTabIndex: 0 },
			{ id: 'p-right', tabs: ['v-logs'], activeTabIndex: 0 },
		],
	},
};

test('capturePinRestoreSlot records split hint beside neighbor pane', () => {
	const slot = capturePinRestoreSlot('v-preview', splitConfig, {}, (id) =>
		locateView(id, splitConfig, {}),
	);
	assert.equal(slot.paneId, 'p-left');
	assert.equal(slot.tabIndex, 0);
	assert.deepEqual(slot.splitHint, { neighborPaneId: 'p-right', side: 'left' });
});

test('restorePinnedViewAtSlot recreates collapsed pane at original split edge', () => {
	const config = cloneConfig(splitConfig);
	config.root.views[0].tabs = [];
	config.root.views.splice(0, 1);
	config.root.splitPoints = [];
	assert.equal(findPaneById(config.root, 'p-left'), null);

	const slot = {
		paneId: 'p-left',
		groupId: null,
		tabIndex: 0,
		splitHint: { neighborPaneId: 'p-right', side: 'left' },
	};
	const groups = {};
	const result = restorePinnedViewAtSlot(slot, 'v-preview', config, groups, () => {});
	assert.ok(result?.config);
	assert.ok(findTabGroupForViewId(result.config.root, 'v-preview'));
	assert.equal(findPaneById(result.config.root, 'p-right')?.tabs[0], 'v-logs');
});