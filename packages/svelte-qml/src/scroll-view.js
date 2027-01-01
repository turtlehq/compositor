// The QML side of scrolling: a Flickable driven by scroll-physics.js, with
// overlay scrollbars drawn here (QML has none of its own in this renderer).
//
// Physics: the library UI's ElasticScroll, tuned from the same preferences
// file the library reads, ~/.local/state/turtle-scroll.json.
//
// Overflow:
//   overflow-auto / <scroll>    bars only while content overflows
//   overflow-scroll             the track always shows, as CSS does
//   overflow-x-* / overflow-y-* one axis; the other is clipped
//   scrollbar-none              scrolls, but draws no bars

import { createElasticScroller, resolveTuning } from './scroll-physics.js';

// Overflow modes on the Flickable's _sqOverflowX / _sqOverflowY.
export const OVERFLOW_NONE = 0;
export const OVERFLOW_AUTO = 1;
export const OVERFLOW_SCROLL = 2;

const SCROLL_VIEW_QML = `import QtQuick

Flickable {
    id: fl
    clip: true
    // The elastic scroller owns wheel input and edges. Mouse-drag flicking
    // stays off, as on the web, so drags inside reach sliders and text.
    boundsBehavior: Flickable.StopAtBounds
    interactive: false
    pixelAligned: true

    property bool _sqWheelBound: false
    property var _sqScroller: null
    // A finger is selecting text, so it must not scroll.
    property bool _sqHeld: false
    property real _sqStretchX: 0
    property real _sqStretchY: 0
    property int _sqOverflowX: 0
    property int _sqOverflowY: 0
    property bool _sqBars: true
    property var _sqOnDestroy: null
    Component.onDestruction: if (_sqOnDestroy) _sqOnDestroy()

    readonly property real _sqMaxX: Math.max(0, contentWidth - width)
    readonly property real _sqMaxY: Math.max(0, contentHeight - height)

    Translate { id: edgeOffset; x: fl._sqStretchX; y: fl._sqStretchY }
    Component.onCompleted: contentItem.transform.push(edgeOffset)
    onVisibleChanged: if (!visible && _sqScroller) _sqScroller.reset()

    FrameAnimation {
        id: frames
        objectName: "sqScrollFrames"
        onTriggered: {
            if (!fl._sqScroller || !fl._sqScroller.frame(frameTime, Date.now())) stop()
        }
    }
    function _sqStartFrames() { if (!frames.running) frames.start() }

    // On the Flickable itself, not an overlay item, so scrollers nested in the
    // content (painted above this one) see the wheel first.
    WheelHandler {
        parent: fl
        target: null
        acceptedDevices: PointerDevice.Mouse | PointerDevice.TouchPad
        acceptedModifiers: Qt.KeyboardModifierMask
        onWheel: (event) => {
            const s = fl._sqScroller
            event.accepted = !!s && s.wheel({
                phase: event.phase,
                pixelX: event.pixelDelta.x, pixelY: event.pixelDelta.y,
                angleX: event.angleDelta.x, angleY: event.angleDelta.y,
                modifiers: event.modifiers, now: Date.now()
            })
        }
    }

    // Fingers go through the same physics as a touchpad. Mouse drags don't, as
    // on the web. Past the drag threshold this takes the touch from whatever
    // was pressed, so a drag that starts on a button scrolls instead.
    DragHandler {
        parent: fl
        target: null
        enabled: !fl._sqHeld
        acceptedDevices: PointerDevice.TouchScreen
        xAxis.enabled: fl._sqOverflowX !== 0 && fl._sqMaxX > 0.5
        yAxis.enabled: fl._sqOverflowY !== 0 && fl._sqMaxY > 0.5
        property real lastX: 0
        property real lastY: 0
        function feed(phase, x, y) {
            // Content stays under the finger, whatever the touchpad speed is.
            const speed = fl._sqScroller ? fl._sqScroller.tuning.speedMultiplier || 1 : 1
            if (fl._sqScroller) fl._sqScroller.wheel({ phase: phase, pixelX: x / speed, pixelY: y / speed, now: Date.now() })
        }
        onActiveChanged: {
            lastX = activeTranslation.x
            lastY = activeTranslation.y
            feed(active ? 1 : 3, 0, 0)
        }
        onActiveTranslationChanged: {
            if (!active) return
            const dx = activeTranslation.x - lastX
            const dy = activeTranslation.y - lastY
            lastX = activeTranslation.x
            lastY = activeTranslation.y
            if (dx || dy) feed(2, dx, dy)
        }
    }
    // Touching a moving list stops it.
    PointHandler {
        parent: fl
        acceptedDevices: PointerDevice.TouchScreen
        onActiveChanged: if (active && fl._sqScroller && fl._sqScroller.busy()) fl._sqScroller.catch()
    }

    component Bar: Item {
        id: bar
        required property bool vertical
        readonly property int mode: vertical ? fl._sqOverflowY : fl._sqOverflowX
        readonly property real viewport: vertical ? fl.height : fl.width
        readonly property real content: vertical ? fl.contentHeight : fl.contentWidth
        readonly property real position: vertical ? fl.contentY : fl.contentX
        readonly property real maxPosition: vertical ? fl._sqMaxY : fl._sqMaxX
        readonly property real stretch: vertical ? fl._sqStretchY : fl._sqStretchX
        readonly property bool overflowing: maxPosition > 0.5
        readonly property bool dragging: drag.pressed
        readonly property real track: vertical ? height : width
        readonly property real baseLength: content > 0 ? track * Math.min(1, viewport / content) : track
        readonly property real minLength: Math.min(track, Math.max(24, track * 0.1))
        // The thumb shortens while the content is stretched past an edge.
        readonly property real thumbLength: Math.max(minLength,
            baseLength * (1 - Math.min(0.6, Math.abs(stretch) / Math.max(1, viewport))))
        readonly property real thumbOffset: overflowing
            ? (stretch > 0 ? 0 : (stretch < 0 ? track - thumbLength
                : (track - thumbLength) * Math.max(0, Math.min(1, position / maxPosition))))
            : 0

        // Overlay bars show while their view scrolls or the pointer is on
        // them, then fade (overflow-scroll keeps them up), so nested views'
        // bars don't pile up along a shared edge.
        readonly property bool awake: mode === 2 || dragging || barHover.hovered || idle.running
        onPositionChanged: if (overflowing) idle.restart()
        onStretchChanged: if (overflowing && stretch !== 0) idle.restart()
        Timer { id: idle; interval: 900 }
        HoverHandler { id: barHover }

        parent: fl
        z: 1000
        visible: fl._sqBars && (mode === 2 || (mode === 1 && overflowing))
        opacity: awake ? 1 : 0
        Behavior on opacity { NumberAnimation { duration: bar.awake ? 120 : 320; easing.type: Easing.OutCubic } }
        x: vertical ? fl.width - width - 2 : 2
        y: vertical ? 2 : fl.height - height - 2
        width: vertical ? 8 : fl.width - (fl._sqOverflowY && fl._sqMaxY > 0.5 ? 14 : 4)
        height: vertical ? fl.height - (fl._sqOverflowX && fl._sqMaxX > 0.5 ? 14 : 4) : 8

        Rectangle {
            id: thumb
            visible: bar.overflowing
            x: bar.vertical ? 1 : bar.thumbOffset
            y: bar.vertical ? bar.thumbOffset : 1
            width: bar.vertical ? 6 : bar.thumbLength
            height: bar.vertical ? bar.thumbLength : 6
            radius: 3
            color: bar.dragging ? "#a1a1aa" : (hover.hovered ? "#71717a" : "#3f3f46")
            Behavior on color { ColorAnimation { duration: 150 } }
            HoverHandler { id: hover }
        }

        // Press on the track to page toward the pointer; drag the thumb to scrub.
        MouseArea {
            id: drag
            anchors.fill: parent
            // Faded bars stay hoverable (to wake them) but never take a press.
            enabled: bar.overflowing && bar.awake
            hoverEnabled: false
            preventStealing: true
            property real grab: -1
            property real startPosition: 0
            function along(mouse) { return bar.vertical ? mouse.y : mouse.x }
            onPressed: (mouse) => {
                const p = along(mouse)
                if (p >= bar.thumbOffset && p <= bar.thumbOffset + bar.thumbLength) {
                    if (fl._sqScroller) fl._sqScroller.catch()
                    grab = p
                    startPosition = bar.position
                } else {
                    grab = -1
                    if (fl._sqScroller) fl._sqScroller.page(bar.vertical ? "y" : "x", p < bar.thumbOffset ? -1 : 1)
                }
            }
            onPositionChanged: (mouse) => {
                if (grab < 0) return
                const room = bar.track - bar.thumbLength
                if (room <= 0) return
                const next = Math.max(0, Math.min(bar.maxPosition,
                    startPosition + (along(mouse) - grab) * bar.maxPosition / room))
                if (bar.vertical) fl.contentY = next
                else fl.contentX = next
            }
            onReleased: grab = -1
        }
    }

    Bar { vertical: true }
    Bar { vertical: false }
}
`;

// ── Preferences: the library's turtle-scroll.json ──────────────────────────

const live = new Set();
let preferences = {};
let preferencesText = null;
let preferencesUrl = null;
let pollTimer = null;
let readable = true;

function tuningFor(fl) {
	return resolveTuning(preferences, fl._sqTuningOverrides ?? undefined);
}

function readPreferences() {
	if (!readable || !preferencesUrl || typeof XMLHttpRequest === 'undefined') return;
	const xhr = new XMLHttpRequest();
	xhr.onreadystatechange = () => {
		if (xhr.readyState !== XMLHttpRequest.DONE) return;
		const text = xhr.status === 200 || xhr.status === 0 ? xhr.responseText : '';
		if (!text) {
			// No file, or file reads are off (QML_XHR_ALLOW_FILE_READ unset):
			// keep the library defaults and stop asking.
			if (preferencesText === null) readable = false;
			return;
		}
		if (text === preferencesText) return;
		preferencesText = text;
		try {
			preferences = JSON.parse(text) || {};
		} catch {
			preferences = {};
		}
		for (const fl of live) fl._sqScroller?.setTuning(tuningFor(fl));
	};
	try {
		xhr.open('GET', preferencesUrl);
		xhr.send();
	} catch {
		readable = false;
	}
}

function watchPreferences(anchorItem) {
	if (pollTimer || !readable) return;
	// Only QML's engine can read the file (node tests, for one, cannot).
	if (typeof XMLHttpRequest === 'undefined') {
		readable = false;
		return;
	}
	if (!preferencesUrl) {
		try {
			const paths = Qt.createQmlObject(
				'import QtQuick\nimport QtCore\nQtObject { readonly property url dir: StandardPaths.writableLocation(StandardPaths.GenericStateLocation) }',
				anchorItem,
				'svelte-qml:scroll-prefs'
			);
			preferencesUrl = `${paths.dir}/turtle-scroll.json`;
			paths.destroy();
		} catch {
			readable = false;
			return;
		}
	}
	readPreferences();
	// The library reloads this file live; check it about once a second.
	pollTimer = setInterval(() => {
		if (live.size === 0) {
			clearInterval(pollTimer);
			pollTimer = null;
			return;
		}
		readPreferences();
	}, 1200);
}

// ── Scroll views ───────────────────────────────────────────────────────────

// `qml6 main.qml -- --scroll-trace` logs every scroll frame, for tuning.
const TRACE = (() => {
	try {
		return Qt.application.arguments.includes('--scroll-trace');
	} catch {
		return false;
	}
})();
let traceIds = 0;

function traced(fl, scroller) {
	const id = ++traceIds;
	const log = (what) => console.log(`SCROLLTRACE ${id} ${Date.now()} ${what} y=${fl.contentY.toFixed(1)} pull=${scroller.state('y').pull.toFixed(1)} stretch=${fl._sqStretchY.toFixed(1)} x=${fl.contentX.toFixed(1)} gesture=${scroller.state('y').gesture}`);
	return {
		...scroller,
		wheel(event) {
			const used = scroller.wheel(event);
			log(`wheel phase=${event.phase} px=${event.pixelY} ang=${event.angleY} used=${used}`);
			return used;
		},
		frame(frameTime, now) {
			const more = scroller.frame(frameTime, now);
			log(`frame dt=${(frameTime * 1000).toFixed(1)}`);
			return more;
		}
	};
}

/** Wire the elastic scroller into a Flickable made from SCROLL_VIEW_QML. */
export function bindFlickableWheel(fl) {
	if (!fl || fl._sqWheelBound) return;
	fl._sqWheelBound = true;
	const host = {
		enabled: (axis) => (axis === 'y' ? fl._sqOverflowY : fl._sqOverflowX) !== OVERFLOW_NONE,
		bounds: (axis) => ({ min: 0, max: Math.max(0, axis === 'y' ? fl.contentHeight - fl.height : fl.contentWidth - fl.width) }),
		viewport: (axis) => (axis === 'y' ? fl.height : fl.width),
		position: (axis) => (axis === 'y' ? fl.contentY : fl.contentX),
		setPosition: (axis, value) => {
			if (axis === 'y') fl.contentY = value;
			else fl.contentX = value;
		},
		setStretch: (axis, px) => {
			if (axis === 'y') fl._sqStretchY = px;
			else fl._sqStretchX = px;
		},
		cancelFlick: () => fl.cancelFlick?.(),
		startFrames: () => fl._sqStartFrames?.()
	};
	const scroller = createElasticScroller(host, tuningFor(fl));
	fl._sqScroller = TRACE ? traced(fl, scroller) : scroller;
	live.add(fl);
	fl._sqOnDestroy = () => live.delete(fl);
	watchPreferences(fl);
}

/** Make a scroll view Flickable under `parent`. */
export function createScrollView(parent, { fill = false } = {}) {
	const source = fill ? SCROLL_VIEW_QML.replace('    clip: true\n', '    clip: true\n    anchors.fill: parent\n') : SCROLL_VIEW_QML;
	const fl = Qt.createQmlObject(source, parent, 'svelte-qml:scroll');
	bindFlickableWheel(fl);
	return fl;
}

/**
 * Match a scroll view to an element's overflow classes. `layout` carries
 * scrollX / scrollY (which axes scroll), overflowX / overflowY ('auto' or
 * 'scroll') and scrollbars (false for scrollbar-none).
 */
export function configureScrollView(fl, layout = {}) {
	if (!fl) return;
	const mode = (scrolls, kind) => (!scrolls ? OVERFLOW_NONE : kind === 'scroll' ? OVERFLOW_SCROLL : OVERFLOW_AUTO);
	const x = mode(layout.scrollX, layout.overflowX);
	const y = mode(layout.scrollY, layout.overflowY);
	if (fl._sqOverflowX !== x) fl._sqOverflowX = x;
	if (fl._sqOverflowY !== y) fl._sqOverflowY = y;
	const bars = layout.scrollbars !== false;
	if (fl._sqBars !== bars) fl._sqBars = bars;
	// Flickable.HorizontalFlick = 1, VerticalFlick = 2, HorizontalAndVerticalFlick = 3
	fl.flickableDirection = x && y ? 3 : (x ? 1 : 2);
	if (x === OVERFLOW_NONE && fl.contentX !== 0) fl.contentX = 0;
	if (y === OVERFLOW_NONE && fl.contentY !== 0) fl.contentY = 0;
}

/** Drop a view from preference updates (unmount). */
export function releaseScrollView(fl) {
	if (!fl) return;
	live.delete(fl);
	fl._sqScroller?.reset();
}
