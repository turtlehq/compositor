// Window for the pocket agent. Arguments after `--`:
//   --play        tap through the conversation, then keep the window open
//   --bench       the same, then print frame times and quit
//   --shots DIR   the same, saving a picture every 100 ms, then quit
import QtQuick
import QtQuick.Window

Window {
    id: win
    readonly property bool mobile: Qt.application.arguments.indexOf("--mobile") >= 0
    width: mobile ? 360 : 980
    height: mobile ? 640 : 720
    visible: true
    color: palette.window
    title: "Turtle Agent"
    // Draw behind the notch and home bar instead of leaving black bars there.
    flags: Qt.platform.os === "ios" ? Qt.Window | Qt.ExpandedClientAreaHint : Qt.Window

    readonly property var args: Qt.application.arguments
    readonly property bool bench: args.indexOf("--bench") >= 0
    readonly property string shots: args.indexOf("--shots") >= 0 ? args[args.indexOf("--shots") + 1] : ""
    readonly property bool auto: bench || shots !== "" || args.indexOf("--play") >= 0
    property var frames: []
    property int shot: 0
    property int quiet: 0

    // The whole window. The app leaves room for the notch, the home bar and the
    // keyboard itself, with classes such as `pb-safe`. Without that room iOS would
    // slide the window up for the keyboard and hide the top of the chat.
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }
    Component.onCompleted: host.setSource(Qt.resolvedUrl("../../dist/agent/Host.qml"), { stage: stage, parking: parking })

    function find(item, name) {
        if (item.objectName === name) return item
        for (let i = 0; i < item.children.length; i++) {
            const hit = find(item.children[i], name)
            if (hit) return hit
        }
        return null
    }

    function tap(name) {
        const item = find(stage, name)
        if (!item) return false
        for (let i = 0; i < item.children.length; i++) {
            if (typeof item.children[i].clicked === "function") {
                item.children[i].clicked(null)
                return true
            }
        }
        return false
    }

    FrameAnimation {
        running: win.bench
        onTriggered: if (win.quiet < 0) win.frames.push(frameTime * 1000)
    }

    // Tap the opening, then approve, leaving time to read in between.
    SequentialAnimation {
        running: win.auto
        PauseAnimation { duration: 1200 }
        ScriptAction { script: { win.quiet = -1; win.tap("opening") } }
    }
    Timer {
        property int seen: 0
        interval: 100
        repeat: true
        running: win.auto && win.quiet < 0
        onTriggered: {
            if (seen === 0 && win.find(stage, "approve")) seen = 1
            else if (seen > 0 && seen < 18) seen++
            else if (seen === 18) { win.tap("approve"); seen = 19 }
            else if (seen > 18 && ++seen > 105) { running = false; win.finish() }
        }
    }

    function finish() {
        if (bench) {
            const f = frames.slice().sort((a, b) => a - b)
            const p = q => f[Math.min(f.length - 1, Math.floor(f.length * q))].toFixed(1)
            console.log("BENCH frames=" + f.length + " median=" + p(0.5) + "ms p95=" + p(0.95) + "ms p99=" + p(0.99)
                + "ms max=" + p(1) + "ms over33ms=" + f.filter(t => t > 33).length)
        }
        if (bench || shots !== "") Qt.quit()
    }

    Timer {
        interval: 100
        repeat: true
        running: win.shots !== ""
        onTriggered: {
            const name = win.shots + "/" + String(win.shot++).padStart(4, "0") + ".png"
            win.contentItem.grabToImage(r => r.saveToFile(name))
        }
    }
}
