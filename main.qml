// Host for the Svelte bundle: a window with a stage for the app's items.
// Loads the Svelte bundle through a Loader so hot-reloading swaps the module
// inside the same live window without restarting qml6.
import QtQuick
import QtQuick.Window
import QtQuick.Controls.Basic

Window {
    id: win
    width: 560
    height: 460
    visible: true
    color: "#18181b"
    title: "svelte-qml"

    readonly property bool selftest: Qt.application.arguments.indexOf("--selftest") >= 0
    readonly property bool hotReload: !selftest
            && Qt.application.arguments.indexOf("--no-hot-reload") < 0

    property int clicks: 0
    property string currentHost: ""

    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }

    Loader { id: hostLoader }

    function loadHost(file) {
        if (!file || file === currentHost) return
        currentHost = file
        hostLoader.source = ""
        hostLoader.setSource(Qt.resolvedUrl("dist/" + file), { stage: stage, parking: parking })
        if (hostLoader.status === Loader.Error) {
            console.error("HOTRELOAD failed to load " + file)
        }
    }

    function showToast(message) {
        toastLabel.text = message
        toast.opacity = 1
        toastHide.restart()
    }

    function refreshHost() {
        readRev(function(next) {
            const file = next || "Host.qml"
            currentHost = ""
            loadHost(file)
            showToast("Reloaded " + file)
        })
    }

    function readRev(callback) {
        const xhr = new XMLHttpRequest()
        xhr.onreadystatechange = function() {
            if (xhr.readyState === XMLHttpRequest.DONE && (xhr.status === 200 || xhr.status === 0)) {
                callback(xhr.responseText.trim())
            }
        }
        xhr.open("GET", Qt.resolvedUrl("dist/rev.txt"))
        xhr.send()
    }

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

    Rectangle {
        id: toast
        z: 1_000_000
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.bottom: parent.bottom
        anchors.bottomMargin: 20
        opacity: 0
        visible: opacity > 0
        radius: 8
        color: "#27272a"
        border.color: "#3f3f46"
        border.width: 1
        implicitWidth: toastLabel.implicitWidth + 28
        implicitHeight: toastLabel.implicitHeight + 16

        Text {
            id: toastLabel
            anchors.centerIn: parent
            color: "#e4e4e7"
            font.pixelSize: 12
        }

        Behavior on opacity { NumberAnimation { duration: 160 } }
    }

    Timer {
        id: toastHide
        interval: 2200
        onTriggered: toast.opacity = 0
    }

    Shortcut {
        sequence: "Alt+R"
        enabled: !win.selftest
        onActivated: win.refreshHost()
    }

    Component.onCompleted: {
        loadHost("Host.qml")
        if (selftest) step.start()
    }

    Timer {
        id: watcher
        interval: 150
        repeat: true
        running: win.hotReload
        onTriggered: {
            win.readRev(function(next) {
                if (next && next !== win.currentHost) {
                    console.log("HOTRELOAD -> " + next)
                    win.loadHost(next)
                }
            })
        }
    }

    function clickTarget(item) {
        if (!item) return
        if (typeof item.clicked === "function") { item.clicked(null); return }
        for (let i = 0; i < item.children.length; i++) {
            if (typeof item.children[i].clicked === "function") {
                item.children[i].clicked(null)
                return
            }
        }
    }

    Timer {
        id: step
        interval: 100
        repeat: true
        onTriggered: {
            console.log("SELFTEST after " + win.clicks + " clicks:")
            win.dump(stage, 1)
            if (win.clicks === 4) { Qt.quit(); return }
            win.clickTarget(win.find(stage, "increment"))
            win.clicks++
        }
    }
}