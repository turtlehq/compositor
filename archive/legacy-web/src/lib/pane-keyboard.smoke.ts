// ADR-0003 smoke: `bun src/lib/pane-keyboard.smoke.ts`
import type { LayoutConfig, SplitConfig, TabGroupConfig } from './types.ts';
import { mirrorActiveTabIndices, nodeConfigType } from './utils.ts';
import {
	focusAdjacentPaneInLayout,
	nudgeActivePaneSizeInLayout,
	PANE_KEYBOARD_NUDGE_STEP
} from './operations.ts';

const config: LayoutConfig = {
	root: {
		direction: 'horizontal',
		splitPoints: [0.5],
		views: [
			{ tabs: ['a'], activeTabIndex: 0 },
			{ tabs: ['b'], activeTabIndex: 0 }
		]
	}
};

const right = focusAdjacentPaneInLayout(config, 'a', 'right');
if (right !== 'b') throw new Error(`focus right: expected b, got ${right}`);

const left = focusAdjacentPaneInLayout(config, 'b', 'left');
if (left !== 'a') throw new Error(`focus left: expected a, got ${left}`);

const nudged = nudgeActivePaneSizeInLayout(config, 'a', 'horizontal', PANE_KEYBOARD_NUDGE_STEP);
if (!nudged?.root || nodeConfigType(nudged.root) !== 'split') {
	throw new Error('nudge: expected horizontal split');
}
const point = (nudged.root as SplitConfig).splitPoints[0];
if (point === undefined || point <= 0.5) {
	throw new Error(`nudge grow: expected split > 0.5, got ${point}`);
}

const external: LayoutConfig = {
	root: {
		direction: 'horizontal',
		splitPoints: [0.5],
		views: [
			{ tabs: ['a'], activeTabIndex: 0 },
			{ tabs: ['b', 'c'], activeTabIndex: 0 }
		]
	}
};
const internal: LayoutConfig = {
	root: {
		direction: 'horizontal',
		splitPoints: [0.5],
		views: [
			{ tabs: ['a'], activeTabIndex: 0 },
			{ tabs: ['b', 'c'], activeTabIndex: 1 }
		]
	}
};
if (!mirrorActiveTabIndices(external, internal)) throw new Error('mirrorActiveTabIndices failed');
const mirrored = (external.root as SplitConfig).views[1] as TabGroupConfig;
if (mirrored.activeTabIndex !== 1) throw new Error('mirror did not copy activeTabIndex');

const maximizedSrc: LayoutConfig = {
	root: {
		direction: 'horizontal',
		splitPoints: [0.5],
		views: [
			{ tabs: ['a'], activeTabIndex: 0 },
			{ tabs: ['b', 'c'], activeTabIndex: 1 }
		]
	},
	maximizedView: 'c',
	maximizeMode: 'tab'
};
const maximizedDst: LayoutConfig = {
	root: {
		direction: 'horizontal',
		splitPoints: [0.5],
		views: [
			{ tabs: ['a'], activeTabIndex: 0 },
			{ tabs: ['b', 'c'], activeTabIndex: 0 }
		]
	}
};
const keptGroup = (maximizedDst.root as SplitConfig).views[1];
if (!mirrorActiveTabIndices(maximizedDst, maximizedSrc)) {
	throw new Error('mirror should copy maximize activation');
}
if ((maximizedDst.root as SplitConfig).views[1] !== keptGroup) {
	throw new Error('mirror must keep node identity');
}
if (maximizedDst.maximizedView !== 'c' || maximizedDst.maximizeMode !== 'tab') {
	throw new Error('mirror did not copy maximizedView/maximizeMode');
}

const reorderSrc: LayoutConfig = {
	root: {
		direction: 'horizontal',
		splitPoints: [0.5],
		views: [
			{ tabs: ['a'], activeTabIndex: 0 },
			{ tabs: ['c', 'b'], activeTabIndex: 0 }
		]
	}
};
const reorderDst: LayoutConfig = {
	root: {
		direction: 'horizontal',
		splitPoints: [0.5],
		views: [
			{ tabs: ['a'], activeTabIndex: 0 },
			{ tabs: ['b', 'c'], activeTabIndex: 1 }
		]
	}
};
const reorderGroup = (reorderDst.root as SplitConfig).views[1] as TabGroupConfig;
const reorderTabs = reorderGroup.tabs;
if (!mirrorActiveTabIndices(reorderDst, reorderSrc)) {
	throw new Error('mirror should copy in-group tab order');
}
if ((reorderDst.root as SplitConfig).views[1] !== reorderGroup) {
	throw new Error('reorder mirror must keep node identity');
}
if (reorderGroup.tabs !== reorderTabs) {
	throw new Error('reorder mirror must keep the live tabs array');
}
if (reorderGroup.tabs[0] !== 'c' || reorderGroup.tabs[1] !== 'b' || reorderGroup.activeTabIndex !== 0) {
	throw new Error('mirror did not copy reordered tabs');
}

console.log('pane-keyboard smoke: ok');
