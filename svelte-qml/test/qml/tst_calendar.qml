// Calendar and Range calendar, with real clicks and keys.
// Runs from test/calendar.test.mjs, which builds CalendarApp.svelte into dist/calendar.
import QtQuick
import QtTest

Item {
    id: root
    width: 1100
    height: 900
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "Calendar"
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
        function says(what) {
            tryVerify(() => (" " + find("state").text + " ").includes(" " + what + " "), 2000, what + " in: " + find("state").text)
        }
        function reads(name, text) { tryVerify(() => find(name) && find(name).text === text, 2000, name + " reads " + text + ", not " + find(name)?.text) }
        function click(name) {
            tryVerify(() => find(name) && find(name).width > 0, 1000, name)
            const item = find(name)
            mouseClick(item, item.width / 2, item.height / 2)
            wait(20)
        }
        function focused(name) { tryVerify(() => find(name) && find(name).activeFocus, 1000, name + " has the focus") }

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/calendar/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("one-3-10") !== null, 3000, "the page is there")
            wait(50)
        }
        function cleanup() { host.source = "" }

        function test_choose() {
            click("one-3-11"); says("one=2026-03-11"); says("changes=1")
            click("one-3-11"); says("one="); says("changes=2")
            click("one-3-18"); click("one-3-14"); click("one-out-4-1"); says("one="); says("changes=2")
            click("lock"); click("one-3-11"); says("changes=2")
        }
        function test_months() {
            reads("one-heading", "March 2026"); reads("one-weekday-0", "S"); reads("one-weekday-1", "M")
            click("one-next"); reads("one-heading", "April 2026")
            click("one-prev"); click("one-prev"); reads("one-heading", "February 2026")
            click("one-prev"); reads("one-heading", "February 2026")
            click("german"); reads("one-heading", "Februar 2026"); reads("one-weekday-0", "M")
            click("set"); reads("one-heading", "Juli 2026"); click("one-next"); reads("one-heading", "Juli 2026")
        }
        // New days are never seen, or pressed, where they are before layout: at the corner, over "Back".
        function test_quickPresses() {
            const next = find("one-next"), back = find("one-prev")
            for (const month of [4, 5, 6]) {
                mouseClick(next, 8, 8)
                for (let i = 0; i < 500 && !find("one-" + month + "-10"); i++) wait(1)
                verify(find("one-" + month + "-10").mapToItem(stage, 0, 0).y > back.mapToItem(stage, 0, 0).y + 30)
            }
            for (let i = 0; i < 4; i++) { mouseClick(back, 8, 8); wait(1) }
            reads("one-heading", "February 2026"); says("one="); says("changes=0")
        }
        function test_keys() {
            click("one-3-12"); focused("one-3-12")
            keyClick(Qt.Key_Right); focused("one-3-13")
            // Past the weekend.
            keyClick(Qt.Key_Right); focused("one-3-16"); says("at=2026-03-16")
            keyClick(Qt.Key_Down); focused("one-3-23"); keyClick(Qt.Key_Up); keyClick(Qt.Key_Up); focused("one-3-9")
            keyClick(Qt.Key_Return); says("one=2026-03-09"); keyClick(Qt.Key_Space); says("one=")
            // Into the month before and back again.
            keyClick(Qt.Key_Up); focused("one-3-2"); keyClick(Qt.Key_Left); focused("one-2-27"); reads("one-heading", "February 2026")
            keyClick(Qt.Key_Down); focused("one-3-6"); reads("one-heading", "March 2026")
        }
        function test_multiple() {
            click("many-3-3"); click("many-3-5"); click("many-3-4"); says("many=3+5+4")
            click("many-3-5"); says("many=3+4"); click("many-3-6"); click("many-3-9"); says("many=9")
            click("many-3-9"); says("many=")
        }
        function test_twoMonthsAndTheTime() {
            reads("timed-heading", "March - April 2026")
            click("timed-4-7"); says("timed=2026-04-07T14:30:00"); reads("timed-heading", "March - April 2026")
            click("timed-4-7"); says("timed=2026-04-07T14:30:00")
            click("timed-next"); reads("timed-heading", "May - June 2026")
        }
        function test_range() {
            click("span-3-12"); says("span=2026-03-12/")
            click("span-3-9"); says("span=2026-03-09/2026-03-12")
            click("span-3-20"); says("span=2026-03-20/")
            // Longer than ten days: it starts over.
            click("span-3-3"); says("span=2026-03-03/")
            keyClick(Qt.Key_Right); keyClick(Qt.Key_Return); says("span=2026-03-03/2026-03-04")
            click("span-3-4"); says("span=/")
        }
    }
}
