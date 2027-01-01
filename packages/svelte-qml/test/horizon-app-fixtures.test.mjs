import test from 'node:test';
import assert from 'node:assert/strict';
import {
	DESK_COUNT,
	generatedDeskIcons,
	generatedDeskTitles,
	makeDeskConfig,
	parseStartupFlags
} from '../../../apps/compositor/src/model/app-fixtures.js';

test('parseStartupFlags recognizes all CLI flags and pin modes', () => {
	assert.deepEqual(parseStartupFlags([]), {
		startSeven: false,
		startOverflow: false,
		startPinMode: null,
		startSidebars: false,
		startGroup: false,
		startSettings: false
	});
	assert.equal(parseStartupFlags(['--bench']).startSeven, true);
	assert.equal(parseStartupFlags(['--seven']).startSeven, true);
	assert.equal(parseStartupFlags(['--overflow']).startOverflow, true);
	assert.equal(parseStartupFlags(['--pin']).startPinMode, 'modal');
	assert.equal(parseStartupFlags(['--pin-dock', '--pin']).startPinMode, 'dock');
	assert.equal(parseStartupFlags(['--sidebars']).startSidebars, true);
	assert.equal(parseStartupFlags(['--group']).startGroup, true);
	assert.equal(parseStartupFlags(['--settings']).startSettings, true);
});

test('makeDeskConfig builds desks 0..5 and honors seven/overflow flags on desk 0', () => {
	assert.equal(DESK_COUNT, 5);
	const def0 = makeDeskConfig(0);
	assert.equal(def0.root.views[0].id, 'p-main');
	assert.equal(def0.root.views[1].views[0].id, 'p-top');

	const seven0 = makeDeskConfig(0, { startSeven: true });
	assert.equal(seven0.root.views.length, 3);
	assert.equal(seven0.root.views[0].views[0].id, 'p0');

	const overflow0 = makeDeskConfig(0, { startOverflow: true });
	assert.equal(overflow0.root.views[0].tabs.length, 10);
	assert.equal(overflow0.root.views[0].activeTabIndex, 7);

	assert.equal(makeDeskConfig(1).root.views[0].id, 'd2-p1');
	assert.equal(makeDeskConfig(2).root.id, 'd3-p1');
	assert.equal(makeDeskConfig(3).root.views[0].id, 'd4-p1');
	assert.equal(makeDeskConfig(4).root.views[0].id, 'd5-p1');
	assert.equal(makeDeskConfig(5).root.views[0].id, 'w6-p1');
});

test('generatedDeskTitles and generatedDeskIcons use 1-indexed workspace ids', () => {
	assert.deepEqual(generatedDeskTitles(5), { 'w6-editor': 'Editor', 'w6-preview': 'Preview' });
	assert.deepEqual(generatedDeskIcons(5), { 'w6-editor': 'code', 'w6-preview': 'circle' });
});
