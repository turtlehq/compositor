// Standalone preview for the Ladybird tab strip chrome (no browser needed).
// Run: APP=examples/ladybird/App.svelte OUT_DIR=dist/ladybird node build.mjs
// then: qml examples/ladybird/main.qml
import QtQuick
import QtQuick.Window
import "../../dist/ladybird/app.mjs" as App

Window {
    id: win
    width: 720
    height: 460
    visible: true
    color: "#16161a"
    title: "Ladybird tab strip (svelte-qml)"

    QtObject {
        id: mockStrip
        property var titles: ["Ladybird — a truly independent browser", "Wikipedia", "GitHub — turtlehq/compositor", "News"]
        property int current: 0
        function select(index) {
            current = index
        }
    }

    Row {
        anchors.fill: parent

        Item {
            id: stripHost
            width: 200
            height: parent.height

            Item {
                id: stage
                anchors.fill: parent
            }
            Item {
                id: parking
                visible: false
            }

            Component.onCompleted: App.start(stage, parking, { bridge: mockStrip })
            Component.onDestruction: App.stop()
        }

        Rectangle {
            width: parent.width - stripHost.width
            height: parent.height
            color: "#0d0d10"

            Text {
                anchors.centerIn: parent
                color: "#5b5b66"
                font.pixelSize: 13
                text: "page area — current tab: " + mockStrip.titles[mockStrip.current]
            }
        }
    }
}
