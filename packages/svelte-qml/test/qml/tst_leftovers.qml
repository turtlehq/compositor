// Pagination, PIN input, Rating group, Scroll area and Toolbar, with real clicks and keys.
// Runs from test/leftovers.test.mjs, which builds LeftoversApp.svelte into dist/leftovers.
import QtQuick
import QtTest

Item {
    id: root
    width: 700
    height: 700
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "Leftovers"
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
        function field(name, item) {
            item = item ?? find(name)
            if (!item) return null
            if (item.cursorPosition !== undefined) return item
            for (let i = 0; i < item.children.length; i++) {
                const hit = field(name, item.children[i])
                if (hit && hit.cursorPosition !== undefined) return hit
            }
            return item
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
        function focused(name) { tryVerify(() => field(name).activeFocus, 1000, name + " has the focus") }
        function start(name) { field(name).forceActiveFocus(); focused(name) }

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/leftovers/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("state") !== null, 1500, "the page is there")
            wait(50)
        }
        function cleanup() { host.source = "" }

        function topOf(name) { return find(name).mapToItem(stage, 0, 0).y }
        // Step by step, as a hand does: Qt works out what is hovered between frames.
        function over(name) {
            const item = find(name)
            for (let i = 3; i >= 0; i--) { mouseMove(item, item.width / 2 - i, item.height / 2); wait(20) }
        }

        function test_pagination() {
            says("page=1"); verify(!find("page-6"))
            click("prev"); says("page=1")
            click("next"); says("page=2")
            click("page-4"); says("page=4"); verify(find("ellipsis"))
            click("prev"); says("page=3")
            start("page-3")
            keyClick(Qt.Key_Right); focused("page-4"); keyClick(Qt.Key_Return); says("page=4")
            keyClick(Qt.Key_Home); focused("prev"); keyClick(Qt.Key_Left); focused("prev")
            keyClick(Qt.Key_End); focused("next")
            // Tab goes from one to the next, also once Next can't be used any more.
            click("page-10"); says("page=10")
            start("page-9"); keyClick(Qt.Key_Tab); focused("page-10")
        }
        function test_pin() {
            click("cell-0"); focused("pin")
            keyClick("1"); keyClick("2"); keyClick("a"); says("pin=12"); compare(field("pin").text, "12")
            keyClick("3"); says("done="); keyClick("4")
            says("pin=1234"); says("done=1234")
        }
        // A full field: what is typed takes the place of the digit that is marked.
        function test_pin_corrected() {
            start("pin"); keyClick("1"); keyClick("2"); keyClick("3"); keyClick("4"); says("pin=1234")
            wait(30); compare(field("pin").selectedText, "4")
            keyClick("9"); says("pin=1239")
            wait(30); keyClick(Qt.Key_Left); wait(30); compare(field("pin").selectedText, "3")
            keyClick(Qt.Key_Left); wait(30); compare(field("pin").selectedText, "2")
            keyClick("7"); says("pin=1739")
            click("cell-0"); compare(field("pin").selectedText, "1"); keyClick("5"); says("pin=5739")
            click("cell-2"); wait(30); keyClick(Qt.Key_Backspace); says("pin=579")
        }
        function test_pin_pasted() {
            const from = field("pin"), to = field("code")
            start("code"); keyClick("1"); says("code=1")
            // What a paste does: the text goes in at the caret, and the field says it was edited.
            to.insert(to.cursorPosition, "23-456"); to.textEdited(); says("code=123456"); compare(to.text, "123456")
            to.selectAll(); to.remove(0, 6); to.insert(0, "123-456"); to.textEdited(); says("code=123456")
        }
        function test_rating() {
            click("star-2"); says("rating=3")
            keyClick(Qt.Key_Right); focused("rating"); says("rating=4")
            keyClick(Qt.Key_Home); says("rating=0")
            keyClick("5"); says("rating=5"); keyClick("9"); says("rating=5")
            click("star-0"); says("rating=1"); click("star-0"); says("rating=0")
        }
        function test_rating_by_halves() {
            says("half=2.5")
            const star = find("half-3")
            mouseClick(star, 4, star.height / 2); says("half=3.5")
            mouseClick(star, star.width - 4, star.height / 2); says("half=4")
            keyClick(Qt.Key_Left); says("half=3.5")
            keyClick("1"); keyClick("."); keyClick("5"); says("half=1.5")
        }
        function test_toolbar() {
            says("marks=bold"); says("align=left")
            click("italic"); says("marks=bold+italic")
            click("right"); says("align=right"); click("right"); says("align="); click("left"); says("align=left")
            start("bold")
            keyClick(Qt.Key_Right); focused("italic"); keyClick(Qt.Key_Space); says("marks=bold")
            keyClick(Qt.Key_End); focused("ask"); keyClick(Qt.Key_Right); focused("undo")
            click("ask"); says("presses=1")
        }
        // Undo is where Tab goes, and then can't be used: the next one takes over.
        function test_toolbar_disabled() {
            start("half"); keyClick(Qt.Key_Tab); focused("undo")
            keyClick(Qt.Key_Return)
            start("half"); keyClick(Qt.Key_Tab); focused("bold")
        }
        function test_scroll_track() {
            tryVerify(() => find("always-thumb")?.height >= 18 && find("always-thumb").height < find("always-view").height, 1000)
            const bar = find("always-bar"), thumb = find("always-thumb"), top = topOf("always-row-0")
            // It keeps the bar's padding.
            compare(thumb.y, 2); compare(thumb.x, 2); compare(thumb.width, bar.width - 4)
            mouseClick(bar, bar.width / 2, bar.height - 3)
            tryVerify(() => topOf("always-row-0") < top - 150, 1000, "a press at the end of the track goes there")
            tryVerify(() => Math.round(thumb.y + thumb.height) === bar.height - 2, 1000, "and the thumb is at the end")
        }
        function test_scroll_drag() {
            tryVerify(() => find("always-thumb")?.height >= 18, 1000)
            const bar = find("always-bar"), thumb = find("always-thumb"), top = topOf("always-row-0")
            mousePress(bar, 6, 6); wait(20); compare(topOf("always-row-0"), top)
            for (let i = 7; i <= 16; i++) { mouseMove(bar, 6, i); wait(10) }
            tryVerify(() => Math.abs(thumb.y - 12) < 1, 1000, "the thumb follows the pointer: " + thumb.y)
            verify(topOf("always-row-0") < top - 20)
            mouseRelease(bar, 6, 16); mouseMove(bar, 6, 30); wait(30); verify(Math.abs(thumb.y - 12) < 1)
        }
        function test_scroll_hover() {
            mouseMove(root, 690, 690); wait(300)
            verify(!find("hover-bar")); over("hover-view"); tryVerify(() => find("hover-bar"), 1000, "it shows")
            mouseMove(root, 690, 690); wait(60); verify(find("hover-bar"), "it stays a moment")
            tryVerify(() => !find("hover-bar"), 1000, "it goes")
        }
        function test_scroll_scroll() {
            const view = find("scroll-view")
            wait(400); verify(!find("scroll-bar"), "not before it is scrolled")
            mouseWheel(view, 20, 20, 0, -120); tryVerify(() => find("scroll-bar"), 1000, "it shows")
            tryVerify(() => !find("scroll-bar"), 2000, "it goes")
        }
        function test_scroll_both() {
            tryVerify(() => find("corner") !== null, 1000)
            const corner = find("corner"), y = find("both-y"), x = find("both-x"), view = find("both-view")
            tryVerify(() => corner.width === 8 && corner.height === 8, 1000)
            tryVerify(() => y.height === view.height - 8 && x.width === view.width - 8, 1000, y.height + " of " + view.height + ", " + x.width + " of " + view.width)
            const left = find("big").mapToItem(stage, 0, 0).x
            mouseClick(x, x.width - 2, 4); tryVerify(() => find("big").mapToItem(stage, 0, 0).x < left - 100, 1000)
        }
    }
}
