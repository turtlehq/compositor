// Stops the agent demo's scripted reply with real mouse clicks. Runs from
// test/agent-stop.test.mjs, which builds dist/agent-stop.
import QtQuick
import QtTest

Item {
    id: root
    width: 360
    height: 640
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "AgentStop"
        when: windowShown

        function find(test, item) {
            item = item ?? stage
            if (!item.visible) return null
            if (test(item)) return item
            for (let i = 0; i < item.children.length; i++) {
                const hit = find(test, item.children[i])
                if (hit) return hit
            }
            return null
        }
        function text(what) { return find((item) => item.text === what) }
        function named(what) { return find((item) => item.objectName === what) }
        function click(name) {
            tryVerify(() => named(name)?.width > 0 && named(name).mapToItem(root, 0, 0).y > 0)
            wait(100)
            const button = named(name)
            mouseClick(button, button.width / 2, button.height / 2)
        }
        function says(what) { return find((item) => item.Accessible.name === what) !== null }

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/agent-stop/Host.qml"), { stage: stage, parking: parking })
        }
        function cleanup() { host.source = "" }

        function test_stopWhileThinking() {
            click("opening")
            tryVerify(() => text("Thinking"))
            verify(says("Stop"))
            click("send")
            tryVerify(() => text("Thought it through"))
            verify(says("Send"))
            wait(1500)
            verify(!text("calendar"), "nothing more arrives")
        }
        function test_stopDuringATool() {
            click("opening")
            tryVerify(() => text("Working…"), 8000)
            click("send")
            tryVerify(() => text("Stopped"))
            wait(1200)
            verify(text("Stopped") && !text("Working…"), "the tool's result doesn't arrive later")

            // The next reply must not bring the stopped tool back to life.
            const input = find((item) => item.cursorPosition !== undefined && item.readOnly === false)
            mouseClick(input)
            tryVerify(() => input.activeFocus)
            keyClick("a")
            keyClick(Qt.Key_Return)
            tryVerify(() => says("Stop"))
            wait(300)
            verify(text("Stopped") && !text("Working…"))
            tryVerify(() => says("Send"), 8000, "the reply ends by itself")
        }
    }
}
