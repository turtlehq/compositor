// Host for the Svelte bundle: a window with a stage for the app's items.
// SVELTE_QML_SELFTEST=1 clicks the increment button a few times, prints the
// item tree after each click, and quits.
import QtQuick
import QtQuick.Window
import "dist/app.mjs" as App

Window {
    id: win
    width: 420
    height: 320
    visible: true
    color: "#18181b"
    title: "svelte-qml"

    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }

    readonly property bool selftest: Qt.application.arguments.indexOf("--selftest") >= 0
    property int clicks: 0

    function find(item, name) {
        if (item.objectName === name) return item
        for (let i = 0; i < item.children.length; i++) {
            const hit = find(item.children[i], name)
            if (hit) return hit
        }
        return null
    }

    function dump(item, depth) {
        const type = String(item).replace(/_QML.*|\(.*/, "")
        let line = "  ".repeat(depth) + type
        if (item.text !== undefined) line += ' "' + item.text + '"'
        line += " @" + Math.round(item.x) + "," + Math.round(item.y) + " " + Math.round(item.width) + "x" + Math.round(item.height)
        console.log(line)
        for (let i = 0; i < item.children.length; i++) dump(item.children[i], depth + 1)
    }

    Component.onCompleted: {
        const t0 = Date.now()
        App.start(stage, parking)
        console.log("SELFTEST mounted in " + (Date.now() - t0) + " ms")
        if (selftest) step.start()
    }

    Timer {
        id: step
        interval: 100
        repeat: true
        onTriggered: {
            console.log("SELFTEST after " + win.clicks + " clicks:")
            win.dump(stage, 1)
            if (win.clicks === 4) { Qt.quit(); return }
            win.find(stage, "increment").clicked(null)
            win.clicks++
        }
    }
}
