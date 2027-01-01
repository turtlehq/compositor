// The `glass` class with real panels: clicks, typing, keys and positions on them and
// around them. Needs a Mac with macOS 26, and opens a window. Run: `just test-glass`
import QtQuick
import QtTest

Item {
    id: root
    width: 520
    height: 420
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "Glass"
        when: windowShown

        // Children, and what is on an item's glass.
        function inside(item) {
            const list = []
            for (let i = 0; i < item.children.length; i++) {
                const child = item.children[i]
                list.push(child)
                if (child.content && child.takeKeys) list.push(child.content)
            }
            return list
        }
        function find(name, item) {
            item = item ?? stage
            if (item.objectName === name) return item
            for (const child of inside(item)) {
                const hit = find(name, child)
                if (hit) return hit
            }
            return null
        }
        function panel() { return inside(find("bar")).find((child) => child.takeKeys) ?? null }
        function field(name) { return inside(find(name)).find((child) => child.echoMode !== undefined) }
        function log() { return find("log").text.trim() }
        function topOf(item) { while (item.parent) item = item.parent; return item }

        // Real Mac events, sent to where the item is in the page.
        function click(item, x, y) {
            const at = item.mapToItem(root.Window.contentItem, x ?? item.width / 2, y ?? item.height / 2)
            mac.click(at.x, at.y)
            wait(30)
        }
        // From Qt, and not the Mac: Qt drops a made-up Mac pointer that only moves.
        function move(item) { mouseMove(item, item.width / 2, item.height / 2); wait(30) }
        function type(text, code) { mac.key(text, code ?? 0); wait(20) }

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/glass/Host.qml"), { stage: stage, parking: parking })
            if (!find("bar")) tryVerify(() => find("bar") !== null, 1500)
            mac.prepare(root.Window.window)
            tryVerify(() => root.Window.active, 1500)
            wait(60)
        }
        function cleanup() { host.source = ""; wait(20) }

        function test_content_is_on_the_glass() {
            verify(panel())
            verify(topOf(find("first")).objectName.startsWith("glass"))
            compare(find("bar").color.a, 0)
            compare(panel().radius, find("bar").radius)
        }

        function test_positions_and_clicks() {
            const first = find("first")
            const p = first.mapToItem(stage, 0, 0)
            verify(p.x > 40 && p.x < 60, p)
            verify(p.y > 60 && p.y < 80, p)
            click(first)
            tryCompare(find("log"), "text", "bar first barclick ")
        }

        function test_the_glass_itself_can_be_pressed() {
            click(panel(), 4, 24)
            tryVerify(() => log() === "bar barclick")
        }

        function test_moves_with_the_page() {
            click(find("move"))
            tryVerify(() => find("first").mapToItem(stage, 0, 0).x > 100)
        }

        function test_typing_on_glass_and_back() {
            const glass = field("glassField")
            const page = field("pageField")
            click(glass)
            tryVerify(() => glass.activeFocus)
            verify(!page.activeFocus)
            type("a")
            tryCompare(find("typed"), "text", "a")
            verify(log().endsWith("key:a"), log()) // It goes up from the glass to the page.
            click(page)
            tryVerify(() => page.activeFocus)
            verify(!glass.activeFocus)
            type("b")
            tryCompare(find("typed"), "text", "b")
        }

        function test_a_press_on_glass_leaves_the_focus() {
            const page = field("pageField")
            click(page)
            tryVerify(() => page.activeFocus)
            click(find("first"))
            wait(30)
            verify(page.activeFocus)
        }

        function test_tab_goes_in_and_out() {
            field("pageField").forceActiveFocus()
            tryVerify(() => field("pageField").activeFocus)
            const seen = []
            for (let i = 0; i < 10; i++) {
                type("\t", 48)
                wait(20)
                for (const name of ["first", "trigger", "toggle"]) if (find(name).activeFocus) seen.push(name)
                for (const name of ["pageField", "glassField"]) if (field(name).activeFocus) seen.push(name)
            }
            compare(seen.join(" "), "toggle first glassField trigger pageField toggle")
        }

        function test_popover_from_a_glass_toolbar() {
            const trigger = find("trigger")
            click(trigger)
            tryVerify(() => find("panel") !== null)
            wait(250)
            const at = trigger.mapToItem(stage, 0, 0)
            const panelY = () => find("panel").mapToItem(stage, 0, 0).y
            tryVerify(() => panelY() > at.y + trigger.height && panelY() < at.y + trigger.height + 40)
            type("\x1b", 53)
            tryVerify(() => find("panel") === null)
            // A press on the bare glass closes it too.
            click(trigger)
            tryVerify(() => find("panel") !== null)
            wait(250)
            click(panel(), 4, 24)
            tryVerify(() => find("panel") === null)
        }

        function test_escape_while_a_field_on_glass_has_the_focus() {
            for (const glass of [true, false]) {
                compare(panel() !== null, glass)
                click(field("glassField"))
                tryVerify(() => field("glassField").activeFocus)
                click(find("trigger"))
                tryVerify(() => find("panel") !== null)
                wait(250)
                type("\x1b", 53)
                tryVerify(() => find("panel") === null, 2000, glass ? "on glass" : "without glass")
                click(find("toggle"))
            }
        }

        function test_off_and_on_again() {
            click(find("toggle"))
            tryVerify(() => panel() === null)
            click(find("first"))
            tryVerify(() => log().endsWith("first barclick"))
            click(find("toggle"))
            tryVerify(() => panel() !== null)
            click(find("first"))
            tryVerify(() => log().endsWith("first barclick bar first barclick"))
        }

        function openDialog() {
            click(find("ask"))
            tryVerify(() => find("confirm") !== null)
            wait(250)
        }

        function test_dialog_covers_a_glass_toolbar() {
            openDialog()
            verify(topOf(find("confirm")) !== topOf(find("first")))
            click(find("confirm"))
            tryVerify(() => log().endsWith("confirm"))
            // The toolbar is below the dark layer: the press closes the dialog instead.
            click(find("first"))
            tryVerify(() => find("confirm") === null)
            verify(!log().includes("first"), log())
            click(find("first"))
            tryVerify(() => log().endsWith("first barclick"))
        }

        function test_typing_and_escape_in_a_dialog() {
            openDialog()
            click(field("dialogField"))
            tryVerify(() => field("dialogField").activeFocus)
            type("a")
            tryCompare(find("typed"), "text", "a")
            type("\x1b", 53)
            tryVerify(() => find("confirm") === null)
            // The field that had the focus went with the dialog. The page gets the keys.
            tryVerify(() => root.Window.activeFocusItem !== null)
            type("\t", 48)
            tryVerify(() => find("behind").activeFocus)
            click(field("pageField"))
            type("b")
            tryCompare(find("typed"), "text", "b")
        }

        function textItem(text, item) {
            for (const child of inside(item ?? stage)) {
                if (child.text === text) return child
                const hit = textItem(text, child)
                if (hit) return hit
            }
            return null
        }

        function test_menu_from_a_dialog_is_above_it() {
            openDialog()
            click(find("menuTrigger"))
            tryVerify(() => textItem("Paste") !== null)
            wait(250)
            const at = find("menuTrigger").mapToItem(stage, 0, 0)
            const itemY = () => textItem("Copy").mapToItem(stage, 0, 0).y
            tryVerify(() => itemY() > at.y + 32 && itemY() < at.y + 72)
            click(textItem("Paste"))
            tryVerify(() => log().endsWith("Paste"))
            verify(find("confirm") !== null)
        }

        function test_hover_on_glass() {
            move(find("first"))
            tryVerify(() => find("first").color.a === 1)
            mouseMove(find("glassField"), 5, 5)
            tryVerify(() => find("first").color.a === 0)
        }

        function test_hover_in_a_menu() {
            openDialog()
            click(find("menuTrigger"))
            tryVerify(() => textItem("Paste") !== null)
            wait(250)
            // Its row is drawn in the hover color.
            const lit = (label) => { let at = textItem(label); while (at && !at.objectName.startsWith("glass")) { if (at.color && at.text === undefined && at.color.a > 0) return true; at = at.parent } return false }
            for (const label of ["Paste", "Copy"]) {
                move(textItem(label))
                tryVerify(() => lit(label), 1500, label)
            }
            tryVerify(() => !lit("Paste"))
        }

        function test_presses_go_through_pointer_events_none() {
            click(find("through"))
            tryVerify(() => log() === "behind")
        }

        function test_removed_while_it_has_the_focus() {
            click(field("glassField"))
            tryVerify(() => field("glassField").activeFocus)
            click(find("hide"))
            tryVerify(() => find("bar") === null)
            // The page has the keys again, not a window that is gone.
            tryVerify(() => root.Window.activeFocusItem !== null)
            click(find("hide"))
            tryVerify(() => find("first") !== null)
            wait(200) // The Mac puts the new panel in place with the next frame.
            click(find("first"))
            tryVerify(() => log().endsWith("first barclick"))
        }
    }
}
