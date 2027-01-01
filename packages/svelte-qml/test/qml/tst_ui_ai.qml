import QtQuick
import QtTest

Item {
    id: root
    width: 720
    height: 640
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "UiAiKit"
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

        function initTestCase() {
            host.setSource(Qt.resolvedUrl("../../dist/ui-ai/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => named("ai-kit-root") !== null, 3000, "AI kit app loads")
            wait(50)
        }

        function cleanupTestCase() {
            host.source = ""
        }

        function test_mounts() {
            verify(named("ai-kit-root"))
            verify(named("ai-trace"))
            verify(named("ai-code-content"))
            verify(named("ai-scroller-viewport"))
        }

        function test_traceToggle() {
            click("ai-trace-trigger")
            wait(50)
            verify(named("ai-trace"))
        }

        function test_addLine() {
            click("ai-add-line")
            wait(50)
            verify(named("ai-scroller-viewport"))
        }
    }
}