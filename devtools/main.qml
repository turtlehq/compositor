// Window for a devtools build. Like the project's main.qml, but it loads
// dist/devtools and has no selftest.
import QtQuick
import QtQuick.Window

Window {
    id: win
    width: 560
    height: 460
    visible: true
    color: "#18181b"
    title: "svelte-qml devtools"

    property string current: ""

    Item { id: stage; anchors.fill: parent }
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
                host.setSource(Qt.resolvedUrl("../dist/devtools/" + next), { stage: stage, parking: parking })
            }
            xhr.open("GET", Qt.resolvedUrl("../dist/devtools/rev.txt"))
            xhr.send()
        }
    }
}
