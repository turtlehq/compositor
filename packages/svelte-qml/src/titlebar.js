// A window whose title bar the app draws in (macOS expanded client area):
// where the system controls sit, and the drag / zoom actions a title bar owes.
// On other platforms, and in the browser without Window Controls Overlay, none of
// this exists and the app keeps its own in-page bar.

let probe = null;

const PROBE = `import QtQuick
import QtQuick.Window
Item {
	anchors.fill: parent
	z: -1000
	readonly property bool expanded: Qt.platform.os === "osx"
		&& Window.window !== null
		&& (Window.window.flags & Qt.ExpandedClientAreaHint) !== 0
		&& Window.window.visibility !== Window.FullScreen
	readonly property var overlay: expanded && SafeArea.margins.top > 0
		? ({ left: 72, height: SafeArea.margins.top }) : null
	function drag() {
		if (!expanded) return false
		return Window.window.startSystemMove()
	}
	function zoom() {
		if (!expanded) return false
		const w = Window.window
		w.visibility = w.visibility === Window.Maximized ? Window.Windowed : Window.Maximized
		return true
	}
}`;

/** Create the probe in the window the app is drawn in. Call before mounting the app. */
export function watchTitlebar(stage) {
	stopTitlebar();
	probe = Qt.createQmlObject(PROBE, stage, 'svelte-qml:titlebar');
	const stop = () => {
		if (probe) probe.destroy();
		probe = null;
	};
	return stop;
}

export function stopTitlebar() {
	if (!probe) return;
	probe.destroy();
	probe = null;
}

/** The system title bar over the app, or null when the app draws its own bar. */
export function getTitlebarOverlay() {
	if (!probe || !probe.overlay) return null;
	return { left: probe.overlay.left, height: probe.overlay.height };
}

/** Start a native window drag from the title bar. */
export function startWindowDrag() {
	return probe ? Boolean(probe.drag()) : false;
}

/** Zoom / unzoom the window, as a double-click on the title bar does. */
export function toggleWindowZoom() {
	return probe ? Boolean(probe.zoom()) : false;
}
