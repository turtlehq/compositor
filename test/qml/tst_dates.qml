// Date and Time field, their ranges, and the pickers, with real clicks and keys.
// Runs from test/dates.test.mjs, which builds DatesApp.svelte into dist/dates.
import QtQuick
import QtTest

Item {
    id: root
    width: 1300
    height: 900
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "Dates"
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

        function type(text) { for (const c of text) keyClick(c) }
        function shows(name, text) { reads(name + "-text", text) }

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/dates/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("day-month") !== null, 3000, "the page is there")
            wait(50)
        }
        function cleanup() { host.source = "" }

        function test_typeADate() {
            shows("day-month", "mm"); shows("day-day", "dd"); shows("day-year", "yyyy")
            click("day-label"); focused("day-month")
            type("8"); shows("day-month", "08"); focused("day-day")
            type("31"); focused("day-year"); says("day=")
            type("2026"); says("day=2026-08-31"); says("changes=4")
            // A shorter month takes the day along.
            click("day-month"); type("2"); shows("day-day", "28"); says("day=2026-02-28")
            keyClick(Qt.Key_Left); focused("day-month"); keyClick(Qt.Key_Down); says("day=2026-01-28"); keyClick(Qt.Key_Down); says("day=2026-12-28")
        }
        function test_eraseAndClear() {
            click("day-month"); type("12"); type("5"); focused("day-year"); keyClick(Qt.Key_Backspace); focused("day-day")
            keyClick(Qt.Key_Backspace); shows("day-day", "dd"); keyClick(Qt.Key_Backspace); focused("day-month")
            keyClick(Qt.Key_Right); type("7"); type("1999"); says("day=1999-12-07"); says("wrong=min")
            click("clear"); says("day="); shows("day-year", "yyyy"); shows("day-month", "mm")
        }
        function test_germanOrder() {
            shows("german-day", "09")
            verify(find("german-day").mapToItem(stage, 0, 0).x < find("german-month").mapToItem(stage, 0, 0).x)
            click("german-day"); type("4"); focused("german-month"); type("12"); focused("german-year"); says("german=2026-12-04")
            type("5"); keyClick(Qt.Key_Up); says("german=2026-12-04")
        }
        function test_twelveHours() {
            shows("moment-hour", "03"); shows("moment-minute", "04"); shows("moment-dayPeriod", "PM")
            click("moment-dayPeriod"); type("a"); says("moment=2026-03-09T03:04:00"); type("p"); says("moment=2026-03-09T15:04:00")
            click("moment-hour"); type("12"); says("moment=2026-03-09T12:04:00"); focused("moment-minute")
            click("moment-hour"); keyClick(Qt.Key_Down); says("moment=2026-03-09T11:04:00"); shows("moment-dayPeriod", "AM")
            keyClick(Qt.Key_Tab); focused("moment-minute")
        }
        function test_time() {
            shows("time-hour", "––"); verify(!find("time-dayPeriod"))
            click("time-hour"); type("00"); type("7"); says("time="); type("59"); says("time=00:07:59")
            keyClick(Qt.Key_Up); says("time=00:07:00")
        }
        function test_ranges() {
            click("span-start-month"); type("1"); keyClick(Qt.Key_Right); type("5"); type("2026"); focused("span-end-month"); says("span=2026-01-05/")
            type("2"); type("6"); type("2026"); says("span=2026-01-05/2026-02-06")
            click("hours-start-hour"); type("9"); type("30"); says("hours=09:30:00/"); keyClick(Qt.Key_Right); type("5"); type("00"); type("p"); says("hours=09:30:00/17:00:00")
        }
        function test_picker() {
            click("pick-trigger"); says("open=true"); focused("pick-day-10")
            keyClick(Qt.Key_Right); keyClick(Qt.Key_Return); says("pick=2026-11-11"); says("open=false"); shows("pick-day", "11"); focused("pick-trigger")
            keyClick(Qt.Key_Left); focused("pick-year"); click("pick-month"); type("4"); says("pick=2026-04-11")
            click("pick-trigger"); focused("pick-day-11"); keyClick(Qt.Key_Escape); says("open=false")
        }
        function test_rangePicker() {
            click("picks-trigger"); tryVerify(() => find("picks-day-10") !== null); focused("picks-day-10")
            click("picks-day-12"); says("picks=2026-11-12/"); click("picks-day-9"); says("picks=2026-11-09/2026-11-12")
            tryVerify(() => find("picks-day-10") === null); shows("picks-end-day", "12")
        }
    }
}
