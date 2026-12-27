// Smoke: `bun src/lib/fibonacci-split.smoke.ts`
import type { LayoutConfig, NodeConfig, SplitConfig, TabGroupConfig } from './types.ts';
import { nodeConfigType } from './utils.ts';
import {
	fibonacciSplitPointForDirection,
	splitFibonacciNewPaneInLayout
} from './operations.ts';

function tabGroupId(node: NodeConfig): string | null {
	if (nodeConfigType(node) !== 'tabGroup') return null;
	return (node as TabGroupConfig).tabs[0] ?? null;
}

let config: LayoutConfig = {
	root: { tabs: ['a'], activeTabIndex: 0 }
};

const first = splitFibonacciNewPaneInLayout(config, 'a', 'b');
if (!first.config.root || nodeConfigType(first.config.root) !== 'split') {
	throw new Error('first split: expected root split');
}
const rootSplit = first.config.root as SplitConfig;
if (rootSplit.direction !== 'horizontal') {
	throw new Error(`first split: expected horizontal, got ${rootSplit.direction}`);
}
const ratio = rootSplit.splitPoints[0]!;
const expectedRatio = fibonacciSplitPointForDirection('right');
if (Math.abs(ratio - expectedRatio) > 0.0001) {
	throw new Error(`first split: expected ${expectedRatio}, got ${ratio}`);
}
if (tabGroupId(rootSplit.views[0]!) !== 'a' || tabGroupId(rootSplit.views[1]!) !== 'b') {
	throw new Error('first split: expected [a, b] left-to-right');
}

const second = splitFibonacciNewPaneInLayout(first.config, 'b', 'c');
const root2 = second.config.root as SplitConfig;
const rightPane = root2.views[1];
if (!rightPane || nodeConfigType(rightPane) !== 'split') {
	throw new Error('second split: expected nested split in right pane');
}
const nestedV = rightPane as SplitConfig;
if (nestedV.direction !== 'vertical') {
	throw new Error(`second split: expected vertical nested split, got ${nestedV.direction}`);
}
if (tabGroupId(nestedV.views[0]!) !== 'c') {
	throw new Error('second split: expected new pane c on top of right column');
}

const third = splitFibonacciNewPaneInLayout(second.config, 'c', 'd');
const root3 = third.config.root as SplitConfig;
const right2 = root3.views[1] as SplitConfig;
const topRight = right2.views[0] as SplitConfig;
if (topRight.direction !== 'horizontal') {
	throw new Error(`third split: expected horizontal split, got ${topRight.direction}`);
}
if (tabGroupId(topRight.views[0]!) !== 'd') {
	throw new Error('third split: expected new pane d on left of top-right cell');
}

console.log('fibonacci-split smoke: ok');
