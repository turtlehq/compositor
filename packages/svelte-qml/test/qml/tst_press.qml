// A press goes to the innermost element first, then up. Runs from
// test/press.test.mjs, which builds PressApp.svelte into dist/press.
import QtQuick
import QtTest

Item {
    id: root
    width: 520
    height: 200
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "Press"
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

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/press/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("button") !== null && find("button").x > 0)
            wait(50)
        }
        function cleanup() { host.source = "" }

        function test_button_in_a_box_that_listens() {
            mouseClick(find("button"))
            tryCompare(find("log"), "text", "bar:down button bar ")
        }
        // As in a browser: a quick second click is a click too.
        function test_quick_clicks_all_count() {
            mouseDoubleClickSequence(find("button"))
            tryCompare(find("log"), "text", "bar:down button bar bar:down button bar twice ")
        }
        function test_field_in_a_box_that_listens() {
            mouseClick(find("field"))
            const field = find("field")
            let focused = false
            for (let i = 0; i < field.children.length; i++) if (field.children[i].activeFocus) focused = true
            verify(focused)
        }
        function test_the_box_itself() {
            mouseClick(find("label"))
            tryCompare(find("log"), "text", "bar:down bar ")
        }
    }
}
