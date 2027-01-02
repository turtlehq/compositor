import QtQuick
import QtTest

Item {
    id: root
    width: 760
    height: 900
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "TraceFallback"
        when: windowShown

        function find(pred, item) {
            item = item ?? stage
            if (pred(item)) return item
            for (let i = 0; i < item.children.length; i++) {
                const hit = find(pred, item.children[i])
                if (hit) return hit
            }
            return null
        }
        function named(name) {
            return find((it) => it.objectName === name && it.visible) ?? find((it) => it.objectName === name)
        }
        function says(what) {
            return find((it) => it.visible && typeof it.text === "string" && it.text.indexOf(what) >= 0) !== null
        }
        function click(name) {
            const item = named(name)
            verify(item, name)
            tryVerify(() => item.width > 0 && item.height > 0, 3000, name + " has size")
            mouseClick(item, item.width / 2, item.height / 2)
            wait(50)
        }

        function initTestCase() {
            host.setSource(Qt.resolvedUrl("../../dist/trace-fallback/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => named("trace-fallback-root") !== null, 3000, "fallback trace fixture loads")
        }

        function cleanupTestCase() {
            host.source = ""
        }

        function test_scriptedFallback() {
            tryVerify(() => says("Scripted playback"), 6000, "falls back when the server is down")
            verify(says("Replay server unavailable, using scripted playback."))
            tryVerify(() => named("trace-approve") !== null, 3000, "scripted approval appears")
            click("trace-approve")
            tryVerify(() => says("Reading src/ui/trace/model.js"), 8000, "scripted worker output plays")
            tryVerify(() => says("Ready for review"), 8000, "scripted run finishes")
            verify(says("3 files, +142 -18"))
        }
    }
}
