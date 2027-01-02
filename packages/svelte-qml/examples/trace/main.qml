// Window for the dual-target trace demo. Arguments after `--`:
//   --server URL  replay server to stream from (`off` forces scripted playback)
//   --scenario ID pass, verify-fail, or timeout
//   --play        approve the run, then keep the window open
//   --shots DIR   save a picture every 100 ms, then quit
import QtQuick
import QtQuick.Window

Window {
    id: win
    readonly property bool mobile: Qt.application.arguments.indexOf("--mobile") >= 0
    width: mobile ? 360 : 760
    height: mobile ? 720 : 900
    visible: true
    color: palette.window
    title: "Subagent trace"

    readonly property var args: Qt.application.arguments
    readonly property string shots: args.indexOf("--shots") >= 0 ? args[args.indexOf("--shots") + 1] : ""
    readonly property string scenario: args.indexOf("--scenario") >= 0 ? args[args.indexOf("--scenario") + 1] : ""
    readonly property bool auto: shots !== "" || args.indexOf("--play") >= 0 || scenario !== ""
    property bool scenarioTapped: false
    property bool approved: false
    property int shot: 0

    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }
    Component.onCompleted: host.setSource(Qt.resolvedUrl("../../dist/trace/Host.qml"), { stage: stage, parking: parking })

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

    // Wait for the approval gate before tapping, so streaming and scripted
    // playback both work even if the server takes a moment to connect.
    Timer {
        interval: 50
        repeat: true
        running: win.auto
        onTriggered: {
            if (win.scenario !== "" && !win.scenarioTapped) {
                if (win.tap("scenario-" + win.scenario)) win.scenarioTapped = true
                return
            }
            if (win.approved) {
                running = false
                return
            }
            if (win.tap("trace-approve")) win.approved = true
        }
    }

    Timer {
        interval: 100
        repeat: true
        running: win.shots !== ""
        onTriggered: {
            const name = win.shots + "/" + String(win.shot++).padStart(4, "0") + ".png"
            win.contentItem.grabToImage(r => r.saveToFile(name))
            if (win.shot > 40) Qt.quit()
        }
    }
}
