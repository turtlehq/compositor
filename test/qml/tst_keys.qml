// Real key events: where they go, and what they do by default. Runs from
// test/keys.test.mjs, which builds KeysApp.svelte into dist/keys.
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
        name: "Keys"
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
        function shown(name) { return find(name).text }
        // An <input> is a rectangle with the text field inside it.
        function field(name) {
            const box = find(name)
            for (let i = 0; i < box.children.length; i++) if (box.children[i].echoMode !== undefined) return box.children[i]
        }
        // Without moving the focus.
        function press(name) {
            const button = find(name)
            for (let i = 0; i < button.children.length; i++) {
                if (typeof button.children[i].clicked === "function") button.children[i].clicked(null)
            }
            wait(30)
        }
        function openLayer() {
            const before = Number(shown("layers"))
            press("open")
            tryCompare(find("layers"), "text", String(before + 1))
            tryVerify(() => find("first-" + before).activeFocus, 1000, "the new layer has the focus")
        }

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/keys/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("clicks") !== null)
        }
        function cleanup() { host.source = "" }

        function test_escapeClosesOneLayerAtATime() {
            openLayer()
            openLayer()
            keyClick(Qt.Key_Escape)
            tryCompare(find("layers"), "text", "1")
            wait(50)
            compare(shown("layers"), "1")
            keyClick(Qt.Key_Escape)
            tryCompare(find("layers"), "text", "0")
        }
        function test_tabStaysInTheLayer() {
            openLayer()
            keyClick(Qt.Key_Tab)
            verify(field("field-0").activeFocus)
            keyClick(Qt.Key_Tab)
            verify(find("last-0").activeFocus)
            keyClick(Qt.Key_Tab)
            verify(find("first-0").activeFocus)
            keyClick(Qt.Key_Backtab, Qt.ShiftModifier)
            verify(find("last-0").activeFocus)
        }
        function test_enterAndSpaceClickAButton_data() {
            return [{ tag: "plain", clicks: "1" }, { tag: "listening", clicks: "1" }, { tag: "cancels", clicks: "0" }]
        }
        function test_enterAndSpaceClickAButton(row) {
            find(row.tag).forceActiveFocus()
            keyClick(Qt.Key_Return)
            wait(30)
            compare(shown("clicks"), row.clicks)
            keyPress(Qt.Key_Space)
            wait(30)
            compare(shown("clicks"), row.clicks, "Space clicks when it is let go")
            keyRelease(Qt.Key_Space)
            wait(30)
            compare(shown("clicks"), String(2 * Number(row.clicks)))
        }
        function test_spaceNeedsTheFocusUntilItIsLetGo() {
            find("plain").forceActiveFocus()
            keyPress(Qt.Key_Space)
            find("listening").forceActiveFocus()
            keyRelease(Qt.Key_Space)
            wait(30)
            compare(shown("clicks"), "0")
        }
        function test_disabledButtonIsNotClicked() {
            find("off").forceActiveFocus()
            press("disable")
            keyClick(Qt.Key_Return)
            keyClick(Qt.Key_Space)
            wait(30)
            compare(shown("clicks"), "0")
        }
        function test_listenerAddedWhileFocused() {
            find("late").forceActiveFocus()
            press("listen")
            keyClick(Qt.Key_Return)
            wait(30)
            compare(shown("entered"), "?")
            compare(shown("clicks"), "1")
            compare(shown("around"), "1")
        }
        function test_everyKeyBubblesOnce_data() {
            return [{ tag: "plain" }, { tag: "listening" }]
        }
        function test_everyKeyBubblesOnce(row) {
            find(row.tag).forceActiveFocus()
            keyClick("a")
            wait(30)
            compare(shown("around"), "1")
        }
        function test_textFieldTypesUnlessCancelled() {
            field("field").forceActiveFocus()
            keyClick("a")
            keyClick("x")
            keyClick("b")
            keyClick(Qt.Key_Return)
            wait(30)
            compare(field("field").text, "ab")
            compare(shown("entered"), "!")
            compare(shown("around"), "4")
        }
        function test_keysGoToTheRootOnceTheFocusedElementIsGone() {
            openLayer()
            openLayer()
            // Takes the focus along; nothing had it before the layers did.
            keyClick(Qt.Key_Escape)
            keyClick(Qt.Key_Escape)
            tryCompare(find("layers"), "text", "0")
            tryVerify(() => {
                for (let at = root.Window.activeFocusItem; at; at = at.parent) if (at === stage) return true
                return false
            }, 1000, "something in the app has the focus")
        }
        function test_leavesTheFocusOfTheHostAlone() {
            find("plain").forceActiveFocus()
            other.forceActiveFocus()
            keyClick("a")
            wait(30)
            verify(other.activeFocus)
            compare(other.text, "a")
            compare(shown("around"), "0")
        }
    }

    TextInput { id: other }
}
