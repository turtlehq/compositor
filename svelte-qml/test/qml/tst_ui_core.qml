// Dual-target test for Batch 2 src/ui components (Qt half).
// Built into dist/ui-core by test/ui-core.test.mjs.
import QtQuick
import QtTest

Item {
    id: root
    width: 720
    height: 760
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "UiCore"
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
        function findText(want, item) {
            item = item ?? stage
            if (item.text === want) return item
            for (let i = 0; i < item.children.length; i++) {
                const hit = findText(want, item.children[i])
                if (hit) return hit
            }
            return null
        }
        function field(name) {
            const box = find(name)
            for (let i = 0; i < box.children.length; i++) if (box.children[i].cursorPosition !== undefined) return box.children[i]
            return null
        }
        function says(what) {
            tryVerify(() => (" " + find("state").text + " ").includes(" " + what + " "), 2000, what + " in: " + find("state").text)
        }
        function click(name) {
            const item = find(name)
            verify(item, name)
            tryVerify(() => item.width > 0 && item.height > 0, 1000, name + " has a size")
            mouseClick(item, item.width / 2, item.height / 2)
            wait(20)
        }
        function clickItem(item) {
            verify(item, "target item")
            mouseClick(item, item.width / 2, item.height / 2)
            wait(20)
        }
        function focused(name) { tryVerify(() => find(name).activeFocus, 1000, name + " has the focus") }
        function start(name) { find(name).forceActiveFocus(); focused(name) }

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/ui-core/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("state") !== null, 1500, "the page is there")
            wait(50)
        }
        function cleanup() { host.source = "" }

        function test_staticAndInteractiveParts() {
            const names = ["badge-def", "badge-out", "ui-spinner", "ui-kbd", "ui-bg", "alert-def", "alert-dest", "ui-breadcrumb", "ui-card", "ui-table", "ui-empty", "ui-items"]
            for (let i = 0; i < names.length; i++) {
                const it = find(names[i])
                verify(it && it.width > 0 && it.height > 0, names[i] + " is visible")
            }
            compare(find("ui-spinner").Accessible.name, "Loading")
            fuzzyCompare(find("th-a").width, find("th-b").width, 2)

            click("bc-home"); says("crumbs=1")
            click("item-act"); says("items=1")

            click("ig-input"); keyClick("g"); keyClick("o"); says("query=go")
            click("ig-clear"); says("query=")

            click("fld-label"); tryVerify(() => field("fld-email").activeFocus || find("fld-email").activeFocus, 1000, "fld-email has the focus")
            verify(!find("fld-error"))
            click("err-btn"); says("err=true"); tryVerify(() => find("fld-error") !== null, 1000, "error appears")
            verify(findText("Invalid email") !== null)
        }

        function test_sonnerToastAndAction() {
            click("toast-btn")
            tryVerify(() => findText("Saved") !== null, 1500, "toast title shown")
            verify(findText("All good") !== null)
            const undo = findText("Undo")
            verify(undo !== null, "Undo action visible")
            clickItem(undo.parent)
            says("undone=1")
            tryVerify(() => findText("Saved") === null, 1500, "toast dismissed after action")
        }

        function test_resizableByKeyboard() {
            tryVerify(() => Math.abs(find("pane-a").width - 196) <= 2, 1500, "initial pane width ~196, got " + find("pane-a").width)
            start("pane-handle")
            keyClick(Qt.Key_Right); says("pane=55")
            tryVerify(() => Math.abs(find("pane-a").width - 216) <= 2, 1000, "resized pane width ~216, got " + find("pane-a").width)
            keyClick(Qt.Key_Left); says("pane=50")
            tryVerify(() => Math.abs(find("pane-a").width - 196) <= 2, 1000, "restored pane width ~196, got " + find("pane-a").width)
        }
    }
}
