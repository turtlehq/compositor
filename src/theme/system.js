// Follows the system's light or dark mode and colors, in Qt.
import { parseOmarchy } from './colors.js';
import { setReducedMotion } from './motion.js';
import { setSystemTheme } from './theme.js';

// The theme file is read through a text item. XMLHttpRequest refuses local files
// unless an environment variable is set, and Settings misses a change when the
// new file has the same size and time. Settings only checks that the file is
// there, because a missing one makes the text item log a warning.
//
// A host can give `stage` a `systemTheme` property to stand in for the system:
// `{ scheme: 'light', accent: '#ff0000', omarchy: 'file:///…/colors.toml', reducedMotion: true }`.
const PROBE = `import QtQuick
import QtCore
Item {
	id: probe
	visible: false
	readonly property var pretend: parent ? parent.systemTheme : undefined
	readonly property int scheme: Application.styleHints.colorScheme
	readonly property color accent: palette.accent
	// Qt has this since 6.12. 1 is Qt.ReducedMotion.
	readonly property bool reducedMotion: pretend ? Boolean(pretend.reducedMotion) : Application.styleHints.accessibility?.motionPreference === 1
	readonly property string omarchy: pretend ? (pretend.omarchy ?? "") : Qt.platform.os === "linux"
		? StandardPaths.writableLocation(StandardPaths.HomeLocation) + "/.local/state/omarchy/current/theme/colors.toml" : ""
	readonly property string background: pretend ? (pretend.background ?? "") : Qt.platform.os === "linux"
		? "file://" + StandardPaths.writableLocation(StandardPaths.HomeLocation) + "/.local/state/omarchy/current/background" : ""
	property alias watching: timer.running
	signal tick()
	function has(file) {
		const settings = check.createObject(probe, { location: file })
		const found = settings.value("background") !== undefined && settings.value("background") !== null
		settings.destroy()
		return found
	}
	function read(file) {
		// A new item each time: one that already has the file doesn't read it again.
		const item = reader.createObject(probe)
		item.textDocument.source = file
		const text = item.textDocument.status === TextDocument.Loaded ? item.text : ""
		item.destroy()
		return text
	}
	SystemPalette { id: palette }
	Component { id: reader; TextEdit { visible: false; textFormat: TextEdit.PlainText } }
	Component { id: check; Settings {} }
	Timer { id: timer; interval: 1000; repeat: true; onTriggered: probe.tick() }
}`;

const SCHEMES = [null, 'light', 'dark'];

/** Follow the system for as long as the app runs. */
export function watchSystem(stage) {
	const probe = Qt.createQmlObject(PROBE, stage, 'svelte-qml:theme');
	let lastText = null;

	const readOmarchy = () => {
		const text = probe.read(probe.omarchy);
		// Nothing there for a moment while Omarchy swaps themes: keep the last.
		if (!text || text === lastText) return;
		const found = parseOmarchy(text);
		if (!found) return;
		lastText = text;
		setSystemTheme({ ...found, background: probe.background || null });
	};
	const readQt = () => {
		const { pretend } = probe;
		const scheme = pretend ? pretend.scheme ?? null : SCHEMES[probe.scheme] ?? null;
		// Where Qt doesn't know the scheme, its accent is a stand-in too.
		const accent = pretend ? pretend.accent ?? null : scheme && `#${String(probe.accent).slice(-6)}`;
		setSystemTheme({ scheme, accent });
	};
	const read = () => {
		lastText = null;
		probe.watching = Boolean(probe.omarchy) && probe.has(probe.omarchy);
		if (probe.watching) readOmarchy();
		if (lastText === null) readQt();
	};
	const onSystem = () => {
		if (lastText === null) readQt();
	};
	const readMotion = () => setReducedMotion(probe.reducedMotion);
	read();
	readMotion();
	probe.reducedMotionChanged.connect(readMotion);
	probe.tick.connect(readOmarchy);
	// The scheme's signal comes before the new accent, so listen to both.
	probe.schemeChanged.connect(onSystem);
	probe.accentChanged.connect(onSystem);
	probe.pretendChanged.connect(read);
	return () => probe.destroy();
}
