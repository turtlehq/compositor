import QtQuick
import QtTest

Item {
    id: root
    width: 760
    height: 1000
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "UiTrace"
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
        function click(name) {
            const it = named(name)
            verify(it, name)
            tryVerify(() => it.width > 0 && it.height > 0, 2000, name + " has size")
            mouseClick(it, it.width / 2, it.height / 2)
            wait(25)
        }
        function says(what) {
            return find((it) => it.visible && typeof it.text === "string" && it.text.indexOf(what) >= 0) !== null
        }

        function initTestCase() {
            host.setSource(Qt.resolvedUrl("../../dist/ui-trace/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => named("trace-fixture-root") !== null, 3000, "Trace fixture loads")
            wait(50)
        }

        function cleanupTestCase() {
            host.source = ""
        }

        function test_runsFoldIn() {
            verify(named("trace-pass-tree"))
            verify(named("trace-timeout-tree"))
            verify(named("trace-envelope-result"))
            verify(named("trace-result"))
            verify(named("trace-status"))
            verify(named("trace-meta"))
            verify(named("trace-output"))
            verify(named("trace-failure"))
            verify(named("trace-cancelled"))
        }

        function test_approvalActions() {
            verify(named("trace-approval"))
            click("trace-approve")
            wait(50)
            verify(named("trace-approval"))
            click("trace-approve-alt")
            wait(50)
            verify(named("trace-approval"))
        }

        function test_toolToggles() {
            const tool = named("trace-tool")
            verify(tool)
            click("trace-tool")
            wait(50)
            verify(named("trace-tool"))
        }

        function test_sessionRunTree() {
            verify(named("trace-session-a0"))
            verify(named("trace-session-a1"))
            verify(!says("history done"), "completed run starts collapsed")
            verify(says("read file"), "active run starts open")
            verify(says("Waiting for approval"), "pending approval keeps its summary")
            verify(!says("Approve read file?"), "host-rendered pending approval is not duplicated in the tree")
            verify(find((it) => it.Accessible && String(it.Accessible.name).indexOf("read file running") >= 0),
                   "running row uses the Turtle loader label")
            click("trace-session-a0")
            tryVerify(() => says("history done"), 1500, "clicking the collapsed history expands it")
        }
    }
}
