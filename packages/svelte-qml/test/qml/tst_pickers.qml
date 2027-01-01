// Popover, Tooltip, Command and Slider, with real presses and keys. Runs from
// test/pickers.test.mjs, which builds PickersApp.svelte into dist/pickers.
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
        name: "Pickers"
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
        function click(name) {
            const item = find(name)
            verify(item, name)
            tryVerify(() => item.width > 0 && item.height > 0, 1000, name + " has a size")
            mouseClick(item, item.width / 2, item.height / 2)
            wait(20)
        }
        // A text field has it in the item that takes the letters.
        function field(name) { const it = find(name); for (const child of it.children) if (child.cursorPosition !== undefined) return child; return it }
        function focused(name) { tryVerify(() => field(name).activeFocus, 1000, name + " has the focus") }
        function start(name) { field(name).forceActiveFocus(); focused(name) }

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/pickers/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("state") !== null, 1500, "the page is there")
            mouseMove(root, 690, 690) // not where the last test left it
            wait(50)
        }
        function cleanup() { host.source = "" }

        function gone(name) { tryVerify(() => find(name) === null, 1000, name + " is gone") }
        function there(name) { tryVerify(() => { const at = find(name); return at && at.width > 0 && at.opacity === 1 }, 1000, name + " is there"); wait(30) }
        function over(name) {
            const at = find(name)
            tryVerify(() => at.width > 0 && at.height > 0, 1000, name + " has a size")
            // Step by step, as a hand does: Qt works out what is hovered between frames.
            for (let i = 3; i >= 0; i--) { mouseMove(at, at.width / 2 - i, at.height / 2); wait(20) }
        }
        function marked(name, yes) { tryVerify(() => (find(name).color.a > 0) === (yes ?? true), 1000, name + (yes === false ? " isn't marked" : " is marked")) }
        function at(name) { return find(name).mapToItem(stage, 0, 0) }

        function log(what) { tryVerify(() => find("state").text.endsWith("log=" + what), 2000, what + " in: " + find("state").text) }
        function type(letters) { for (const letter of letters) keyClick(letter) }
        function center(name) { const it = find(name); return it.mapToItem(root, it.width / 2, it.height / 2) }
        function away() { mouseMove(root, 690, 690); wait(20) }

        function test_popover() {
            click("pop"); says("pop=true"); there("panel"); focused("inside")
            compare(at("panel").x, at("pop").x); compare(at("panel").y, at("pop").y + 24 + 8)
            // What is typed changes the panel's props, which mustn't take the focus again.
            type("ab"); focused("inside"); compare(field("inside").text, "ab")
            keyClick(Qt.Key_Tab); focused("close"); keyClick(Qt.Key_Tab); focused("inside")
            click("close"); says("pop=false"); gone("panel"); focused("pop"); log("in,out")
            keyClick(Qt.Key_Return); there("panel"); focused("inside"); keyClick(Qt.Key_Escape); says("pop=false"); focused("pop")
            click("pop"); there("panel"); click("pop"); says("pop=false"); gone("panel")
            click("pop"); there("panel"); click("field"); says("pop=false"); gone("panel"); focused("field")
        }
        function test_popover_by_hover() {
            start("field"); over("peek"); says("peek=true"); there("peek-panel"); focused("field")
            over("look"); wait(250); says("peek=true"); away(); says("peek=false"); gone("peek-panel")
            over("peek"); there("peek-panel"); click("peek"); focused("look"); away(); wait(250); says("peek=true")
            click("peek"); says("peek=false"); gone("peek-panel")
        }
        function test_tooltip() {
            over("one"); compare(find("one-tip"), null); says("tip=one"); there("one-tip")
            compare(find("one-tip").Accessible.role, Accessible.ToolTip)
            verify(at("one-tip").y + find("one-tip").height <= at("one").y)
            // The next one doesn't wait.
            const since = Date.now(); over("two"); says("tip=two"); verify(Date.now() - since < 390, Date.now() - since); gone("one-tip")
            // Into it, and away.
            there("two-tip"); const c = center("two"); mouseMove(root, c.x, at("two").y + 1); wait(20); mouseMove(root, c.x, at("two").y - 3); wait(20)
            over("two-tip"); wait(300); says("tip=two"); away(); says("tip="); gone("two-tip")
            wait(400); over("one"); wait(150); away(); wait(400); says("tip=")
            over("one"); says("tip=one"); click("one"); says("tip=")
            away(); start("after"); start("one"); says("tip=one"); keyClick(Qt.Key_Escape); says("tip=")
        }
        function test_shared_tooltip() {
            over("x"); there("shared"); compare(find("about").text, "x"); const left = at("shared").x
            over("y"); tryVerify(() => find("about").text === "y"); tryVerify(() => at("shared").x > left)
            away(); gone("shared")
        }
        function test_command() {
            says("marked=Apple"); start("search")
            keyClick(Qt.Key_Down); says("marked=Cacao"); keyClick(Qt.Key_Down); says("marked=Calendar"); keyClick(Qt.Key_Up); says("marked=Cacao")
            keyClick(Qt.Key_End); says("marked=Car"); keyClick(Qt.Key_Down); says("marked=Car")
            tryVerify(() => { const list = find("list"); const y = find("car").mapToItem(list, 0, 0).y; return y >= 0 && y + 24 <= list.height + 1 }, 1000, "it is in sight")
            keyClick(Qt.Key_Home); says("marked=Apple"); keyClick(Qt.Key_Down, Qt.AltModifier); says("marked=Calendar")
            type("car"); says("marked=Car")
            // The best comes first: Car in the second group, which is now above the first.
            compare(find("apple"), null); compare(find("line"), null); compare(find("bread"), null)
            tryVerify(() => at("car").y < at("calendar").y && at("calendar").y < at("cacao").y, 1000, "sorted")
            keyClick(Qt.Key_Down); says("marked=Calendar"); keyClick(Qt.Key_Down); says("marked=Calculator"); keyClick(Qt.Key_Down); says("marked=Cacao")
            keyClick(Qt.Key_Return); log("cacao")
            type("x"); there("empty"); says("marked="); verify(!find("group-a").visible)
            for (let i = 0; i < 4; i++) keyClick(Qt.Key_Backspace)
            type("sum"); keyClick(Qt.Key_Return); log("cacao,calculator")
            for (let i = 0; i < 3; i++) keyClick(Qt.Key_Backspace)
            says("marked=Apple"); tryVerify(() => find("bread") && at("apple").y < at("bread").y && at("cacao").y < at("calendar").y)
        }
        function test_command_by_pointer() {
            over("cacao"); says("marked=Cacao"); over("bread"); wait(50); says("marked=Cacao")
            click("bread"); wait(50); log(""); click("cacao"); log("cacao")
            click("fewer"); says("marked=Apple"); compare(find("cacao"), null)
        }
        function test_grid() {
            start("grid"); says("cell=a1")
            keyClick(Qt.Key_Right); says("cell=b1"); keyClick(Qt.Key_Down); says("cell=a3")
            keyClick(Qt.Key_Down); says("cell=a1"); keyClick(Qt.Key_Down); says("cell=a2"); keyClick(Qt.Key_Right); says("cell=c2")
            keyClick(Qt.Key_Up); says("cell=c1")
            compare(at("b1").y, at("a1").y); compare(at("a2").y, at("a1").y + 24)
        }
        function test_slider() {
            // 216 wide with a thumb of 16: two pixels are one percent of the way between.
            tryVerify(() => at("vol-thumb").x - at("vol").x === 80); compare(find("vol-range").width, 88); compare(at("vol-thumb").y, at("vol").y)
            start("vol-thumb"); keyClick(Qt.Key_Right); says("vol=41"); keyClick(Qt.Key_Down); says("vol=40"); log("vol41,vol40")
            keyClick(Qt.Key_End); says("vol=100"); tryVerify(() => at("vol-thumb").x - at("vol").x === 200); keyClick(Qt.Key_Home); says("vol=0")
            const slider = find("vol")
            mousePress(slider, 54, 8); says("vol=25"); focused("vol-thumb"); mouseMove(slider, 108, 30); says("vol=50"); mouseMove(slider, 400, 8); says("vol=100")
            log("vol41,vol40,vol100,vol0"); mouseRelease(slider, 400, 8); log("vol41,vol40,vol100,vol0,vol100")
            compare(find("vol-thumb").Accessible.role, Accessible.Slider)
        }
        function test_range() {
            tryVerify(() => at("span-0").x - at("span").x === 40); compare(at("span-range").x - at("span").x, 48); compare(find("span-range").width, 80)
            const slider = find("span")
            mousePress(slider, 162, 8); says("span=20+75"); focused("span-1")
            // Past the other one, it becomes that one.
            mouseMove(slider, 100, 8); mouseMove(slider, 22, 8); says("span=10+20"); focused("span-0"); mouseRelease(slider, 22, 8)
            keyClick(Qt.Key_Right); says("span=11+20")
        }
        function test_steps() {
            start("size-thumb"); keyClick(Qt.Key_Right); says("size=20"); keyClick(Qt.Key_Right); says("size=50")
            mouseClick(find("size"), 180, 8); says("size=100")
            const left = at("size").x
            tryCompare(find("tick-10"), "x", 8); compare(find("tick-100").x, 206); tryVerify(() => at("label-100").y === at("size").y + 16)
            tryVerify(() => Math.abs(center("label-50").x - left - 8 - 200 * 40 / 90) <= 1)
        }
        function test_vertical() {
            tryVerify(() => at("tall-thumb").y - at("tall").y === 52); compare(find("tall-range").height, 60); compare(at("tall-range").y, at("tall").y + 60)
            start("tall-thumb"); keyClick(Qt.Key_Up); says("tall=3"); keyClick(Qt.Key_Right); says("tall=3")
            mouseClick(find("tall"), 8, 118); says("tall=0")
        }
        function test_combobox() {
            click("fruit"); there("fruit-panel"); focused("fruit-search")
            type("ch"); keyClick(Qt.Key_Return); says("fruit=Cherry"); gone("fruit-panel"); focused("fruit")
            click("fruit"); there("fruit-panel"); click("fruit-Banana"); says("fruit=Banana"); gone("fruit-panel")
        }
    }
}
