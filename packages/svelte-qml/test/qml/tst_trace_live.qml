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
        name: "TraceLive"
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
        function mode() {
            const item = named("trace-live-mode")
            return item ? String(item.text) : ""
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
        function resetScenario(name) {
            click("live-" + name)
            tryVerify(() => mode() === "Live stream", 5000, "stream reconnected")
            tryVerify(() => named("trace-approve") !== null, 5000, "fresh approval arrives")
        }

        function initTestCase() {
            host.setSource(Qt.resolvedUrl("../../dist/trace-live/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => named("trace-live-root") !== null, 3000, "live trace fixture loads")
        }

        function cleanupTestCase() {
            host.source = ""
        }

        function test_passStream() {
            tryVerify(() => mode() === "Live stream", 5000, "stream connected")
            resetScenario("pass")
            click("trace-approve")
            tryVerify(() => says("Reading src/ui/trace/model.js"), 8000, "worker stdout streams")
            tryVerify(() => says("Ready for review"), 8000, "run finishes")
            verify(says("3 files, +142 -18"))
            verify(says("Verify: test"))
            verify(says("codex exec --full-auto"))
        }

        function test_declineStream() {
            resetScenario("pass")
            click("trace-decline")
            tryVerify(() => says("Rejected: approval declined"), 8000, "declined envelope arrives")
            verify(says("Approval declined."))
        }

        function test_verifyFailStream() {
            resetScenario("verify-fail")
            click("trace-approve")
            tryVerify(() => says("Blocked: verification failed"), 8000, "failure envelope arrives")
            verify(says("Verification failed (exit 1)."))
            verify(says("Verify: test"))
        }

        function test_timeoutStream() {
            resetScenario("timeout")
            click("trace-approve")
            tryVerify(() => says("Cancelled: timed out"), 8000, "timeout envelope arrives")
            verify(says("Run timed out"))
        }

        function test_cancelStream() {
            resetScenario("pass")
            click("trace-approve")
            tryVerify(() => says("Reading src/ui/trace/model.js"), 8000, "worker output before cancel")
            click("trace-cancel")
            tryVerify(() => says("Run cancelled"), 8000, "cancel card arrives")
            verify(says("Cancelled"))
        }
    }
}
