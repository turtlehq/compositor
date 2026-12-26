// Opens every tab of the Bits demo with real mouse clicks, and uses the
// calendar. Runs from test/bits-tabs.test.mjs, which builds dist/bits-tabs.
import QtQuick
import QtTest

Item {
    id: root
    width: 700
    height: 900
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "BitsTabs"
        when: windowShown

        readonly property var months: ["January", "February", "March", "April", "May", "June", "July",
            "August", "September", "October", "November", "December"]
        function monthTitle(delta) {
            const now = new Date()
            const then = new Date(now.getFullYear(), now.getMonth() + delta, 1)
            return months[then.getMonth()] + " " + then.getFullYear()
        }

        // Every visible item whose text matches, in tree order.
        function all(text, item, out) {
            item = item ?? stage
            out = out ?? []
            if (!item.visible) return out
            if (typeof item.text === "string" && (text instanceof RegExp ? text.test(item.text) : item.text === text)) out.push(item)
            for (let i = 0; i < item.children.length; i++) all(text, item.children[i], out)
            return out
        }
        function shows(text, count) {
            tryVerify(() => all(text).length === (count ?? 1), 5000, "shows " + text + " " + (count ?? 1) + " time(s)")
        }
        // New items are drawn at 0,0 inside boxes with no size until the next
        // layout, and may still be sliding in: a click before that would miss.
        function settled(item) {
            for (let at = item.parent; at !== root; at = at.parent) if (!(at.width > 0 && at.height > 0)) return false
            const was = item.mapToItem(root, 0, 0)
            wait(50)
            const is = item.mapToItem(root, 0, 0)
            return was.x === is.x && was.y === is.y
        }
        function click(item) {
            verify(item, "there is something to click")
            tryVerify(() => settled(item), 5000, "it has its place")
            mouseClick(item, item.width / 2, item.height / 2)
        }

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/bits-tabs/Host.qml"), { stage: stage, parking: parking })
            shows("Notifications")
        }
        function cleanup() { host.source = "" }

        function test_everyTabOpens_data() {
            return [
                { tag: "Command", only: "Open Settings" },
                { tag: "Calendar", only: monthTitle(0) },
                { tag: "Menus & Split", only: "Hover me" }
            ]
        }
        function test_everyTabOpens(data) {
            click(all(data.tag)[0])
            shows(data.only)
            shows("Notifications", 0)
            click(all("Controls")[0])
            shows("Notifications")
            shows(data.only, 0)
        }

        function test_calendarChangesMonthAndPicksADay() {
            click(all("Calendar")[0])
            shows(monthTitle(0))
            click(all("›")[0])
            shows(monthTitle(1))
            click(all("‹")[0])
            click(all("‹")[0])
            shows(monthTitle(-1))
            click(all("15")[0])
            shows(/^Selected:\s+\d{4}-\d\d-15$/)
        }

        function test_datePickerPicksADayAndCloses() {
            click(all("Calendar")[0])
            shows(monthTitle(0))
            // A prior test may have selected a day; the trigger shows the placeholder or formatPlain(value).
            const triggers = all(/Pick a date|^[A-Z][a-z]{2} \d{1,2}, \d{4}$/)
            compare(triggers.length, 1, "one DatePicker trigger on the Calendar tab")
            // Hit the button chrome; a raw click on the Text label can miss the spread onclick handler.
            click(triggers[0].parent)
            shows(monthTitle(0), 2)
            // The page's own calendar is behind it, with the same day in it.
            const days = all("15")
            compare(days.length, 2)
            const picker = days.find((day) => { let at = day; while (at.parent !== stage) at = at.parent; return at.z === 10000 })
            click(picker)
            shows(monthTitle(0), 1)
            shows(/^Selected:\s+\d{4}-\d\d-15$/)
            shows(new RegExp("^" + monthTitle(0).slice(0, 3) + " 15, \\d{4}$"))
        }
    }
}
