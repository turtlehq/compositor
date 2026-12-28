// Window for a devtools build. Like the project's main.qml, but it loads the
// folder named by the last argument and has no selftest.
import QtQuick
import QtQuick.Window
import Qt.labs.platform as Platform

Window {
    id: win
    width: 560
    height: 460
    visible: true
    color: "#18181b"
    title: "svelte-qml devtools"

    Platform.MenuBar {
        Platform.Menu {
            title: "View"
            Platform.MenuItem {
                text: "Reload"
                shortcut: "Ctrl+R"
                onTriggered: win.current = ""
            }
        }
    }

    readonly property string folder: "../" + Qt.application.arguments[Qt.application.arguments.length - 1] + "/"
    property string current: ""

    Item {
        anchors.fill: parent
        Item { id: stage; anchors.fill: parent }
        Item { id: pickOverlay; anchors.fill: parent; z: 10000001; enabled: false; visible: false }
    }
    Item { id: parking; visible: false }
    Loader { id: host }

    // The build names its newest revision in rev.txt.
    Timer {
        interval: 150
        repeat: true
        running: true
        triggeredOnStart: true
        onTriggered: {
            const xhr = new XMLHttpRequest()
            xhr.onreadystatechange = function() {
                if (xhr.readyState !== XMLHttpRequest.DONE) return
                const next = xhr.responseText.trim()
                if (!next || next === win.current) return
                win.current = next
                host.source = ""
                host.setSource(Qt.resolvedUrl(win.folder + next), {
                    stage: stage,
                    parking: parking,
                    pickOverlay: pickOverlay,
                    devtoolsWindow: win
                })
            }
            xhr.open("GET", Qt.resolvedUrl(win.folder + "rev.txt"))
            xhr.send()
        }
    }
}
