// Standalone window for the dashboard-01 example.
// Build first: APP=examples/dashboard-01/App.svelte OUT_DIR=dist/dashboard-01 node build.mjs
// Run --selftest offscreen to check that V4 mounts the main landmarks.
import QtQuick
import QtQuick.Window

Window {
    id: win
    width: 1200
    height: 820
    visible: true
    color: palette.window
    title: "svelte-qml · dashboard-01"

    property var args: Qt.application.arguments
    readonly property bool selftest: args.indexOf("--selftest") >= 0
    readonly property string shot: {
        const i = args.indexOf("--shot");
        return i >= 0 && i + 1 < args.length ? args[i + 1] : "";
    }

    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    Component.onCompleted: {
        host.setSource(Qt.resolvedUrl("../../dist/dashboard-01/Host.qml"), { stage: stage, parking: parking })
        if (win.selftest) verify.start()
    }

    function find(item, name) {
        if (!item) return null
        if (item.objectName === name) return item
        for (let i = 0; i < item.children.length; i++) {
            const hit = find(item.children[i], name)
            if (hit) return hit
        }
        return null
    }

    Timer {
        id: verify
        interval: 1500
        onTriggered: {
            const names = ["dash-sidebar", "dash-header", "dash-cards", "dash-area-chart", "dash-table"]
            let ok = true
            for (let i = 0; i < names.length; i++) {
                const hit = win.find(stage, names[i])
                const sized = hit && hit.width > 0 && hit.height > 0
                console.log("SELFTEST " + names[i] + ": " + (sized
                    ? "OK " + Math.round(hit.width) + "x" + Math.round(hit.height)
                    : (hit ? "ZERO SIZE" : "MISSING")))
                if (!sized) ok = false
            }
            console.log("SELFTEST " + (ok ? "PASS" : "FAIL"))
            if (win.shot !== "") {
                win.contentItem.grabToImage(function (result) {
                    result.saveToFile(win.shot);
                    host.setSource("");
                    console.log("SELFTEST unmount OK");
                    Qt.quit();
                });
            } else {
                host.setSource("");
                console.log("SELFTEST unmount OK");
                Qt.quit();
            }
        }
    }
}
