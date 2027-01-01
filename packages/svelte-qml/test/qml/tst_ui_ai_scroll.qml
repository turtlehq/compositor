import QtQuick
import QtTest

Item {
    width: 400
    height: 300
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "UiAiScroller"
        when: windowShown

        function find(name, item) {
            item = item ?? stage
            if (item.objectName === name) return item
            for (let i = 0; i < item.children.length; i++) {
                const hit = find(name, item.children[i])
                if (hit) return hit
            }
            return null
        }

        function initTestCase() {
            host.setSource(Qt.resolvedUrl("../../dist/ui-ai-scroll/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("ai-scroll-root") !== null, 3000, "scroller app loads")
        }

        function test_viewport() {
            verify(find("ai-scroller-viewport"))
        }
    }
}