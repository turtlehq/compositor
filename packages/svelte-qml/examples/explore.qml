// Window for `just example <name>`. Loads dist/explore so it can sit next to
// a `just local-dev` showcase, which uses dist/.
import QtQuick
import QtQuick.Window

Window {
    id: win
    width: 800
    height: 600
    visible: true
    color: "#18181b"
    title: "svelte-qml example"

    readonly property string distDir: "../dist/explore/"

    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }

    Loader { id: hostLoader }
    property string currentHost: ""

    function loadHost(file) {
        if (!file || file === currentHost) return
        currentHost = file
        hostLoader.source = ""
        hostLoader.setSource(Qt.resolvedUrl(distDir + file), { stage: stage, parking: parking })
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
        xhr.open("GET", Qt.resolvedUrl(distDir + "rev.txt"))
        xhr.send()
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
        onActivated: win.refreshHost()
    }

    Component.onCompleted: {
        readRev(function(next) {
            loadHost(next || "Host.qml")
        })
    }

    Timer {
        id: watcher
        interval: 150
        repeat: true
        running: true
        onTriggered: {
            win.readRev(function(next) {
                if (next && next !== win.currentHost) {
                    console.log("HOTRELOAD -> " + next)
                    win.loadHost(next)
                }
            })
        }
    }
}
