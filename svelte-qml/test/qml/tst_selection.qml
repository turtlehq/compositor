// Selecting and copying text in Qt, with real mouse and key events. Runs from
// test/selection.test.mjs, which builds dist/selection.
import QtQuick
import QtTest

Item {
    id: root
    width: 340
    height: 540
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }
    TextEdit { id: clip; visible: false }

    TestCase {
        name: "Selection"
        when: windowShown
        readonly property string reply: "A coach leaves Central at 4:42 and reaches Millbrook at 6:31.\n\nThe seat is $19.50."

        function find(name, item) {
            item = item ?? stage
            if (item.objectName === name) return item
            for (let i = 0; i < item.children.length; i++) {
                const hit = find(name, item.children[i])
                if (hit) return hit
            }
            return null
        }
        function view(item) {
            item = item ?? stage
            if (item._sqMaxY !== undefined) return item
            for (let i = 0; i < item.children.length; i++) {
                const hit = view(item.children[i])
                if (hit) return hit
            }
            return null
        }
        function at(name, x, y) { return find(name).mapToItem(root, x, y) }
        function drag(from, to, modifiers) {
            mousePress(root, from.x, from.y, Qt.LeftButton, modifiers ?? Qt.NoModifier)
            for (let i = 1; i <= 6; i++) mouseMove(root, from.x + (to.x - from.x) * i / 6, from.y + (to.y - from.y) * i / 6)
            mouseRelease(root, to.x, to.y)
        }
        // What the copy shortcut puts on the clipboard; "-" if nothing.
        function copied() {
            clip.text = "-"; clip.selectAll(); clip.copy()
            keyClick(Qt.Key_C, Qt.ControlModifier)
            clip.text = ""; clip.paste()
            return clip.text
        }
        function marks(name) {
            const list = []
            const item = find(name)
            for (let i = 0; i < item.children.length; i++) if (item.children[i].z === -1) list.push(item.children[i])
            return list
        }
        function click(name) { const p = at(name, 5, 5); mouseClick(root, p.x, p.y) }

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/selection/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("reply") && find("reply").height > 60 && view()._sqMaxY > 100)
            wait(20)
        }
        function cleanup() { host.source = ""; wait(450) }

        function test_acrossTexts() {
            const input = find("input").children[0]
            input.forceActiveFocus()
            drag(at("title", 0, 5), at("last", 400, 200))
            compare(copied(), "What’s going on with my train today?\n" + reply + "\nnpm install\nYour cancelled train is refundable, so you’d end up $4.50 ahead.")
            verify(input.activeFocus, "the input lost the focus")
            compare(marks("time").length, 0)
            compare(marks("title").length, find("title").lineCount)
            compare(marks("reply").length, find("reply").lineCount)
            compare(marks("last").length, find("last").lineCount)
            // Each highlight covers its line, from the top of the text to the bottom.
            const title = find("title"), m = marks("title")
            verify(Math.abs(m[0].y) <= 2 && Math.abs(m[1].y - m[0].y - title.lineHeight) < 0.5, m[0].y + " " + m[1].y)
            keyClick(Qt.Key_Escape)
            compare(copied(), "-")
            compare(marks("title").length, 0)
        }
        function test_backwardsAndShift() {
            drag(at("reply", 280, 8), at("reply", 0, 8))
            const first = copied()
            verify(reply.startsWith(first) && first.length > 20, first)
            wait(450)
            const p = at("title", 0, 4)
            mouseClick(root, p.x, p.y, Qt.LeftButton, Qt.ShiftModifier)
            verify(copied().startsWith("What’s going on with my train today?\nA coach"), copied())
        }
        function test_wordAndParagraph() {
            const p = at("reply", 20, 8)
            mouseDoubleClickSequence(root, p.x, p.y)
            compare(copied(), "coach")
            mouseClick(root, p.x, p.y)
            compare(copied(), "A coach leaves Central at 4:42 and reaches Millbrook at 6:31.")
        }
        function test_whatCantBeSelected() {
            for (const name of ["time", "outside"]) {
                drag(at(name, 0, 5), at(name, 60, 6))
                compare(copied(), "-", name)
            }
            drag(at("label", 0, 5), at("label", 60, 6))
            compare(copied(), "-", "button")
            click("label")
            verify(Number(find("clicks").text) >= 1)
            click("code")
            compare(copied(), "npm install")
        }
        function test_inputCopiesItsOwn() {
            drag(at("reply", 0, 8), at("reply", 100, 8))
            const input = find("input").children[0]
            input.forceActiveFocus()
            input.selectAll()
            compare(copied(), "typing")
            input.deselect()
            verify(reply.startsWith(copied()) && copied().length > 3)
        }
        function test_growingText() {
            drag(at("reply", 0, 8), at("reply", 310, 120))
            const before = copied()
            click("more")
            tryVerify(() => find("reply").text.endsWith("buy it?"))
            wait(20)
            compare(copied(), before)
            click("change")
            wait(20)
            compare(copied(), "-")
            compare(marks("reply").length, 0)
        }
        function test_removedText() {
            drag(at("title", 0, 5), at("reply", 100, 8))
            verify(copied().length > 30)
            click("hide")
            tryVerify(() => !find("reply"))
            compare(copied(), "-")
            compare(marks("title").length, 0)
        }
        function test_scrolls() {
            const p = at("title", 0, 5)
            mousePress(root, p.x, p.y)
            mouseMove(root, 100, 100)
            mouseMove(root, 300, 420)
            tryVerify(() => view().contentY >= view()._sqMaxY - 1, 5000)
            mouseRelease(root, 300, 420)
            const y = view().contentY
            verify(copied().endsWith("The very end."), copied())
            wait(50)
            compare(view().contentY, y)
        }
        function test_scrollbarStaysItself() {
            view().contentY = 1; view().contentY = 0
            mouseMove(root, 335, 100); wait(300)
            drag(Qt.point(335, 20), Qt.point(335, 120))
            compare(copied(), "-")
            verify(view().contentY > 20, view().contentY)
        }
    }
}
