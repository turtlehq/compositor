// Host for the Svelte bundle: a window with a stage for the app's items.
// Loads the Svelte bundle through a Loader so hot-reloading swaps the module
// inside the same live window without restarting qml6.
import QtQuick
import QtQuick.Window
import QtQuick.Controls.Basic
import Qt.labs.platform as Platform

Window {
    id: win
    width: 560
    height: 460
    visible: true
    color: "#18181b"
    title: "svelte-qml"

    Platform.MenuBar {
        Platform.Menu {
            title: "View"
            Platform.MenuItem {
                text: "Reload"
                shortcut: "Ctrl+R"
                enabled: !win.selftest
                onTriggered: win.refreshHost()
            }
        }
    }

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

    function findByText(item, text) {
        if (item.text !== undefined && item.text === text) return item
        for (let i = 0; i < item.children.length; i++) {
            const hit = findByText(item.children[i], text)
            if (hit) return hit
        }
        return null
    }

    function clickTab(label) {
        const textItem = findByText(stage, label)
        if (!textItem || !textItem.parent) return false
        const row = textItem.parent
        for (let i = 0; i < row.children.length; i++) {
            const c = row.children[i]
            if (typeof c.clicked === "function") {
                c.clicked({ button: 1, x: 8, y: 8, modifiers: 0 })
                return true
            }
        }
        return false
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
        readRev(function(next) {
            loadHost(next || "Host.qml")
        })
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
        const mouse = { button: 1, x: 8, y: 8, modifiers: 0 }
        if (typeof item.clicked === "function") { item.clicked(mouse); return }
        for (let i = 0; i < item.children.length; i++) {
            if (typeof item.children[i].clicked === "function") {
                item.children[i].clicked(mouse)
                return
            }
        }
    }

    Timer {
        id: step
        interval: 100
        repeat: true
        onTriggered: {
            console.log("SELFTEST step " + win.clicks + ":")
            if (win.clicks < 4) {
                win.dump(stage, 1)
                win.clickTarget(win.find(stage, "increment"))
                win.clicks++
                return
            }
            if (win.clicks === 4) {
                if (!win.clickTab("Bits")) {
                    step.running = false
                    console.error("SELFTEST: could not click Bits tab")
                    Qt.exit(2)
                    return
                }
                win.clicks++
                return
            }
            if (win.clicks === 5) {
                step.running = false
                const bitsOk = win.findByText(stage, "Notifications") !== null
                console.log(bitsOk ? "SELFTEST: Bits tab OK" : "SELFTEST: Bits tab missing content")
                win.dump(stage, 1)
                if (bitsOk)
                    Qt.quit()
                else
                    Qt.exit(2)
            }
        }
    }
}