// Real touch events against a <scroll>. Run with `just test-touch`.
import QtQuick
import QtTest

Item {
    id: root
    width: 300
    height: 400
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "TouchScroll"
        when: windowShown

        function find(item, test) {
            if (test(item)) return item
            for (let i = 0; i < item.children.length; i++) {
                const hit = find(item.children[i], test)
                if (hit) return hit
            }
            return null
        }
        function view() { return find(stage, i => i._sqMaxY !== undefined) }
        function taps() { return Number(find(stage, i => i.objectName === "taps").text) }

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/touch/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => view() && view()._sqMaxY > 800)
        }
        function cleanup() { host.source = "" }

        function drag(from, to, hold) {
            const touch = touchEvent(stage)
            touch.press(0, stage, 150, from).commit()
            for (let i = 1; i <= 10; i++) {
                wait(10)
                touch.move(0, stage, 150, from + (to - from) * i / 10).commit()
            }
            if (hold) wait(200)
            touch.release(0, stage, 150, to).commit()
        }

        function test_dragScrollsWithoutPressing() {
            drag(300, 100, true)
            verify(view().contentY > 150 && view().contentY <= 200, "contentY " + view().contentY)
            compare(taps(), 0)
        }
        function test_tapStillPresses() {
            touchEvent(stage).press(0, stage, 150, 30).commit().release(0, stage, 150, 30).commit()
            tryVerify(() => taps() === 1)
            compare(view().contentY, 0)
        }
        function test_flickCoasts() {
            drag(300, 200, false)
            const released = view().contentY
            wait(300)
            verify(view().contentY > released + 20, released + " then " + view().contentY)
        }
        function test_edgeSpringsBack() {
            drag(100, 300, true)
            compare(view().contentY, 0)
            tryCompare(view(), "_sqStretchY", 0, 2000)
        }
    }
}
