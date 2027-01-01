// Real Qt window for the Horizon flat-layout stage (ADR-0012).
// Arguments after `--`:
//   --seven          open with 7 panes
//   --bench          7 panes, continuously drive root resizer and print median/p95 frame times
//   --shot PATH      capture window screenshot to PATH and quit (unless --keep-open)
//   --devtools DIR   connect to svelte-qml devtools hub & poll DIR/rev.txt for 150ms hot-reload
import QtQuick
import QtQuick.Window

Window {
    id: win
    width: 1440
    height: 900
    visible: true
    color: "#0a0909"
    // On macOS draw the workspace bar in the title bar, under the traffic lights.
    readonly property bool expandedTitlebar: Qt.platform.os === "osx"
        && Qt.platform.pluginName === "cocoa"
        && Qt.application.arguments.indexOf("--no-titlebar") < 0
    flags: expandedTitlebar ? Qt.Window | Qt.ExpandedClientAreaHint | Qt.NoTitleBarBackgroundHint : Qt.Window
    title: expandedTitlebar ? "" : "Horizon Stage (svelte-qml)"

    readonly property var args: Qt.application.arguments
    readonly property bool bench: args.indexOf("--bench") >= 0
    readonly property bool keepOpen: args.indexOf("--keep-open") >= 0
    readonly property string shotPath: args.indexOf("--shot") >= 0 ? args[args.indexOf("--shot") + 1] : ""
    readonly property int devtoolsIdx: args.indexOf("--devtools")
    readonly property bool isDevtools: devtoolsIdx >= 0
    readonly property string bundleDir: isDevtools && devtoolsIdx + 1 < args.length
        ? "../../packages/svelte-qml/" + args[devtoolsIdx + 1] + "/"
        : "../../packages/svelte-qml/dist/horizon/"
    readonly property bool hotReload: !bench && shotPath === "" && args.indexOf("--no-hot-reload") < 0

    property string currentRev: ""
    property var frames: []
    property int benchStep: 0
    property bool benchActive: false
    property var benchMa: null

    Item {
        anchors.fill: parent
        Item {
            id: stage
            anchors.fill: parent
            function requestHostReload() { win.refreshHost() }
        }
        Item { id: pickOverlay; anchors.fill: parent; z: 10000001; enabled: false; visible: false }
    }
    Item { id: parking; visible: false }
    Loader { id: host }

    function loadHost(revFile) {
        const target = revFile || "Host.qml"
        if (target === win.currentRev) return
        win.currentRev = target
        host.source = ""
        const props = win.isDevtools
            ? { stage: stage, parking: parking, pickOverlay: pickOverlay, devtoolsWindow: win }
            : { stage: stage, parking: parking }
        host.setSource(Qt.resolvedUrl(win.bundleDir + target), props)
    }

    function readRev(callback) {
        const xhr = new XMLHttpRequest()
        xhr.onreadystatechange = function() {
            if (xhr.readyState !== XMLHttpRequest.DONE) return
            const next = (xhr.status === 200 || xhr.status === 0) ? xhr.responseText.trim() : ""
            callback(next)
        }
        xhr.open("GET", Qt.resolvedUrl(win.bundleDir + "rev.txt"))
        xhr.send()
    }

    function refreshHost() {
        readRev(function(next) {
            win.currentRev = ""
            win.loadHost(next || "Host.qml")
        })
    }

    Shortcut {
        sequence: "Alt+R"
        enabled: !win.bench && win.shotPath === ""
        onActivated: win.refreshHost()
    }

    Component.onCompleted: {
        if (!win.hotReload) win.loadHost("Host.qml")
    }

    // Live 150ms hot-reload watcher (swaps Svelte bundle in-place without closing window).
    Timer {
        interval: 150
        repeat: true
        running: win.hotReload
        triggeredOnStart: true
        onTriggered: {
            win.readRev(function(next) {
                win.loadHost(next || "Host.qml")
            })
        }
    }

    function find(item, name) {
        if (item.objectName === name) return item
        for (let i = 0; i < item.children.length; i++) {
            const hit = find(item.children[i], name)
            if (hit) return hit
        }
        return null
    }

    function findClickArea(item) {
        if (!item) return null
        for (let i = 0; i < item.children.length; i++) {
            if (typeof item.children[i].clicked === "function") return item.children[i]
        }
        return null
    }

    FrameAnimation {
        running: win.benchActive
        onTriggered: {
            win.frames.push(frameTime * 1000)
            if (win.benchMa) win.benchMa.clicked(null)
            win.benchStep++
            if (win.benchStep >= 120) {
                win.benchActive = false
                const f = win.frames.slice().sort((a, b) => a - b)
                const pct = q => f[Math.min(f.length - 1, Math.floor(f.length * q))].toFixed(2)
                const statsNode = win.find(stage, "bench-stats")
                const statsText = statsNode ? statsNode.text : "stats=missing"
                console.log("BENCH_HORIZON frames=" + f.length + " " + statsText
                    + " median=" + pct(0.5) + "ms p95=" + pct(0.95)
                    + "ms p99=" + pct(0.99) + "ms max=" + pct(1) + "ms over16ms=" + f.filter(t => t > 16.67).length)
                Qt.quit()
            }
        }
    }

    Timer {
        interval: 600
        running: win.bench
        repeat: false
        onTriggered: {
            const btn = win.find(stage, "bench-step")
            const ma = win.findClickArea(btn)
            if (!ma) {
                console.log("BENCH_HORIZON ERROR: bench-step click area not found")
                Qt.quit()
                return
            }
            win.benchMa = ma
            win.benchActive = true
        }
    }

    Timer {
        interval: 1500
        running: win.shotPath !== "" && !win.bench
        repeat: false
        onTriggered: {
            win.contentItem.grabToImage(result => {
                result.saveToFile(win.shotPath)
                console.log("SHOT_SAVED " + win.shotPath)
                if (!win.keepOpen) Qt.quit()
            })
        }
    }
}
