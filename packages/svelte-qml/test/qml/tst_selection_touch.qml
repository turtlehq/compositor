// Selecting text with real touch events. Runs from test/selection.test.mjs,
// which builds dist/selection.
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
        name: "SelectionTouch"
        when: windowShown
        property var touch
        property point finger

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
        function middle(name) { const item = find(name); return at(name, item.width / 2, item.height / 2) }
        // The knob of a handle.
        function knob(name) { return at(name, 0, name === "select-start" ? -7 : 7) }

        function press(p) { finger = p; touch = touchEvent(root); touch.press(0, root, p.x, p.y).commit() }
        function move(to) {
            const from = finger
            for (let i = 1; i <= 8; i++) { wait(10); touch.move(0, root, from.x + (to.x - from.x) * i / 8, from.y + (to.y - from.y) * i / 8).commit() }
            finger = to
        }
        function lift() { touch.release(0, root, finger.x, finger.y).commit(); wait(20) }
        function hold(p) { press(p); tryVerify(() => marks() > 0, 1500, "nothing selected by holding") }
        function tap(p) { press(p); lift() }

        function marks(item) {
            item = item ?? stage
            let n = item.z === -1 && item.color !== undefined && item.parent.lineCount !== undefined ? 1 : 0
            for (let i = 0; i < item.children.length; i++) n += marks(item.children[i])
            return n
        }
        function copied() {
            clip.text = "-"; clip.selectAll(); clip.copy()
            keyClick(Qt.Key_C, Qt.ControlModifier)
            clip.text = ""; clip.paste()
            return clip.text
        }

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/selection/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("reply") && find("reply").height > 60 && view()._sqMaxY > 100)
            wait(20)
        }
        function cleanup() { host.source = "" }

        function test_swipeScrolls() {
            press(at("reply", 60, 60))
            move(at("reply", 60, -40))
            lift()
            verify(view().contentY > 50, view().contentY)
            compare(marks(), 0)
            verify(!find("select-menu").visible)
        }
        function test_holdSelectsAWord() {
            hold(at("reply", 25, 12))
            verify(!find("select-menu").visible, "the menu waits for the finger")
            lift()
            compare(copied(), "coach")
            verify(find("select-menu").visible)
            verify(find("select-start").visible && find("select-end").visible)
            const knobs = find("select-end").children[1].color
            verify(Math.max(knobs.r, knobs.g, knobs.b) - Math.min(knobs.r, knobs.g, knobs.b) > 0.12, "not grey: " + knobs)
            // Handles sit at the two ends of the word.
            const word = find("select-end").x - find("select-start").x
            verify(word > 25 && word < 70, word)
            tap(at("last", 100, 10))
            compare(copied(), "-")
            verify(!find("select-menu").visible)
        }
        function test_holdAndDrag() {
            hold(at("reply", 25, 12))
            move(at("reply", 25, 40))
            lift()
            compare(view().contentY, 0)
            const text = copied()
            verify(/^coach leaves .*\w$/.test(text) && text.length > 25, text)
            // The next swipe scrolls again, and the selection stays.
            press(at("last", 100, 10)); move(at("last", 100, -110)); lift()
            verify(view().contentY > 50, view().contentY)
            compare(copied(), text)
        }
        function test_handles() {
            hold(at("reply", 25, 12)); lift()
            const y = view().contentY
            press(knob("select-end")); move(Qt.point(knob("select-end").x + 60, knob("select-end").y)); lift()
            const longer = copied()
            verify(/^coach \w/.test(longer), longer)
            press(knob("select-start")); move(Qt.point(at("title", 0, 0).x, at("title", 0, 0).y + 5)); lift()
            verify(copied().startsWith("What’s") && copied().endsWith(longer), copied())
            // Past the other handle, the ends change places.
            press(knob("select-end")); move(knob("select-start")); lift()
            const start = copied()
            press(knob("select-start")); move(Qt.point(at("reply", 0, 0).x + 100, at("reply", 0, 0).y + 14)); lift()
            verify(copied().length > start.length, start + " | " + copied())
            compare(view().contentY, y)
        }
        // One long drag that passes the end of a text, then the edge of the view.
        function test_handleKeepsTheFinger() {
            // Scrolling goes 2 px a frame here: 4 s, or more on a busy machine.
            hold(at("title", 25, 12)); lift()
            press(knob("select-end")); move(Qt.point(300, 410))
            tryVerify(() => view().contentY >= view()._sqMaxY - 1, 20000)
            const down = copied()
            verify(down.endsWith("The very end."), down)
            move(Qt.point(100, 5))
            tryVerify(() => view().contentY <= 1, 20000)
            wait(50)
            lift()
            verify(copied().length < 40, "the drag was still held: " + copied())
        }
        function test_copyButton() {
            hold(at("reply", 25, 12)); lift()
            clip.text = "-"; clip.selectAll(); clip.copy()
            tap(middle("select-whole"))
            compare(find("select-menu").visible, true)
            tap(middle("select-copy"))
            clip.text = ""; clip.paste()
            compare(clip.text, find("reply").text)
            verify(find("select-menu").visible)
            compare(find("select-copy").label, "Copied")
            tryVerify(() => !find("select-menu").visible && marks() === 0, 2000)
        }
        function test_leavesOthersAlone() {
            press(at("time", 5, 5)); wait(700); lift()
            compare(marks(), 0)
            press(at("label", 5, 5)); wait(700); lift()
            compare(marks(), 0)
            hold(at("code", 5, 5)); lift()
            compare(copied(), "npm install")
        }
        function test_edgeScrolls() {
            hold(at("title", 25, 12))
            move(Qt.point(100, 410))
            tryVerify(() => view().contentY >= view()._sqMaxY - 1, 20000)
            lift()
            verify(copied().endsWith("The very end."), copied())
            verify(!find("select-start").visible, "the first handle is out of sight")
            verify(find("select-menu").visible)
        }
        function test_mouseShowsNoHandles() {
            const p = at("reply", 0, 8)
            mousePress(root, p.x, p.y); mouseMove(root, p.x + 60, p.y); mouseMove(root, p.x + 120, p.y); mouseRelease(root, p.x + 120, p.y)
            verify(marks() > 0)
            verify(!find("select-menu").visible && !find("select-start").visible)
        }
    }
}
