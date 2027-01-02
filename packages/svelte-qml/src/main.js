import { mount, unmount } from 'svelte';
import renderer from './renderer.js';
import { setHolder, clearAllTimers, cancelAllRequests } from './qt.js';
import { isQmlTestRunner, resetMemoryStorage } from './platform.js';
import { registerRoot, unregisterRoot } from './layout.js';
import { refreshAllHovers } from './tw.js';
import { setOverlay, clearOverlay } from './overlay.js';
import { clearEventState, dispatchEvent, setEventStage } from './events.js';
import { followFocus } from './keys.js';
import { watchGlass } from './glass.js';
import { watchHaptics } from './haptics.js';
import { watchForceTouch } from './force-touch.js';
import { resetA11yBridge } from './a11y.js';
import { watchSafeArea } from './safe-area.js';
import { watchTitlebar } from './titlebar.js';
import { watchSystem } from './theme/system.js';
import { watchSelection } from './selection.js';
import App from '../examples/App.svelte';

let active = null;

// Called from QML: `stage` is where the app's items go, `parking` an invisible
// item for items that are not in the scene, `props` optional props for the root
// component (e.g. a QML context property wrapping a host model).
export function start(stage, parking, props) {
	stop();
	setHolder(parking);
	setEventStage(stage);

	// Create a root-level overlay item for <portal> children (z: 10000).
	const overlayItem = Qt.createQmlObject(
		'import QtQuick\nItem { anchors.fill: parent; z: 10000 }',
		stage,
		'svelte-qml:overlay'
	);
	setOverlay(overlayItem);

	// Before the app is drawn, so that it starts with the right space and colors.
	const stopSafeArea = watchSafeArea(stage);
	const stopTitlebar = watchTitlebar(stage);
	const stopTheme = watchSystem(stage);

	const root = renderer.createFragment();
	root.item = stage;

	// Passive stage pointer fallback so window-level listeners
	// (DismissableLayer outside-click) fire even on bare stage.
	const stageCatcher = Qt.createQmlObject(
		`import QtQuick
		Item {
			anchors.fill: parent
			z: -1000
			HoverHandler {
				onHoveredChanged: if (!hovered) stagePointerExited()
			}
			TapHandler {
				gesturePolicy: TapHandler.ReleaseWithinBounds
				onPressedChanged: if (pressed) stagePointerDown(point.position.x, point.position.y)
			}
			signal stagePointerDown(real px, real py)
			signal stagePointerExited()
		}`,
		stage,
		'svelte-qml:stage-events'
	);
	stageCatcher.stagePointerDown.connect((px, py) => {
		refreshAllHovers(root);
		dispatchEvent(root, 'pointerdown', { clientX: px, clientY: py, x: px, y: py, button: 0 });
	});
	stageCatcher.stagePointerExited.connect(() => refreshAllHovers(root));
	const stopGlass = watchGlass(stage, () => refreshAllHovers(root));
	const stopHaptics = watchHaptics(stage);
	const stopForceTouch = watchForceTouch(stage);
	const stopKeys = followFocus(root, stage);

	const stopSelection = watchSelection(root, stage);

	const app = mount(App, { target: root, renderer, props: props ?? {} });
	registerRoot(root);
	active = { app, root, stage, parking, overlayItem, stageCatcher, stopKeys, stopGlass, stopHaptics, stopForceTouch, stopSafeArea, stopTitlebar, stopTheme, stopSelection };
	return app;
}

export function stop() {
	if (!active) return;
	const { app, root, stage, parking, overlayItem, stageCatcher, stopKeys, stopGlass, stopHaptics, stopForceTouch, stopSafeArea, stopTitlebar, stopTheme, stopSelection } = active;
	active = null;
	stopKeys();
	clearOverlay();
	clearEventState();
	resetA11yBridge();
	unregisterRoot(root);
	clearAllTimers();
	cancelAllRequests();
	unmount(app);
	stopGlass();
	stopHaptics();
	stopForceTouch();
	stopSafeArea();
	stopTitlebar();
	stopTheme();
	stopSelection();
	if (stageCatcher) stageCatcher.destroy();
	for (const container of [stage, parking]) {
		if (!container) continue;
		const children = [];
		for (let i = 0; i < container.children.length; i++) children.push(container.children[i]);
		for (const child of children) child.destroy();
	}
	if (overlayItem) overlayItem.destroy();
	if (isQmlTestRunner()) resetMemoryStorage();
}
