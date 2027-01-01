// Select and Combobox, with real presses and keys. Runs from test/lists.test.mjs, which builds
// ListsApp.svelte into dist/lists.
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
        name: "Lists"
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
        function focused(name) { tryVerify(() => find(name).activeFocus, 1000, name + " has the focus") }
        function start(name) { find(name).forceActiveFocus(); focused(name) }

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/lists/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("state") !== null, 1500, "the page is there")
            wait(50)
        }
        function cleanup() { host.source = "" }

        function gone(name) { tryVerify(() => find(name) === null, 1000, name + " is gone") }
        function there(name) { tryVerify(() => { const at = find(name); return at && at.width > 0 && at.opacity === 1 }, 1000, name + " is there"); wait(30) }
        function over(name) {
            const at = find(name)
            mouseMove(at, at.width / 2 - 1, at.height / 2)
            mouseMove(at, at.width / 2, at.height / 2)
            wait(20)
        }
        function marked(name, yes) { tryVerify(() => (find(name).color.a > 0) === (yes ?? true), 1000, name + (yes === false ? " isn't marked" : " is marked")) }
        function at(name) { return find(name).mapToItem(stage, 0, 0) }

        // Whether all of an item is inside the part that scrolls.
        function seen(name, view) {
            const y = find(name).mapToItem(find(view), 0, 0).y
            return y >= -0.5 && y + find(name).height <= find(view).height + 0.5
        }
        function field() {
            const box = find("input")
            for (let i = 0; i < box.children.length; i++) if (box.children[i].cursorPosition !== undefined) return box.children[i]
        }
        function type(text) { for (const letter of text) keyClick(letter) }
        function text(name) { const walk = (at) => (at.text ?? "") + Array.from(at.children).map(walk).join(""); return walk(find(name)) }

        function test_chooses() {
            compare(text("value"), "Pick one")
            click("trigger"); says("open=true"); there("panel"); marked("apple"); says("marked=apple")
            focused("trigger")
            click("cherry"); says("fruit="); says("open=true")
            over("banana"); marked("banana"); marked("apple", false)
            click("banana"); says("fruit=banana"); says("open=false"); gone("panel"); focused("trigger")
            compare(text("value"), "Banana")
            click("trigger"); there("panel"); marked("banana"); compare(text("banana"), "Banana *")
            click("banana"); says("fruit=banana"); says("open=false")
            click("trigger"); there("panel"); click("after"); says("open=false")
        }
        function test_keys() {
            start("trigger")
            keyClick(Qt.Key_Down); there("panel"); marked("apple")
            keyClick(Qt.Key_Up); marked("apple")
            keyClick(Qt.Key_Down); keyClick(Qt.Key_Down); keyClick(Qt.Key_Down); marked("date")
            keyClick(Qt.Key_End); marked("mango"); tryVerify(() => seen("mango", "viewport"))
            keyClick(Qt.Key_PageUp); marked("apple") // there are 11 to choose from
            keyClick(Qt.Key_G); marked("grape"); tryVerify(() => seen("grape", "viewport"))
            keyClick(Qt.Key_Return); says("fruit=grape"); says("open=false"); focused("trigger")
            keyClick(Qt.Key_Space); there("panel"); marked("grape"); tryVerify(() => seen("grape", "viewport"))
            keyClick(Qt.Key_Escape); says("open=false"); says("fruit=grape")
            keyClick(Qt.Key_L); says("fruit=lemon"); says("open=false")
            wait(500)
            keyClick(Qt.Key_Return); there("panel"); keyClick(Qt.Key_Up); keyClick(Qt.Key_Space); says("fruit=kiwi")
            keyClick(Qt.Key_Down); there("panel"); keyClick(Qt.Key_Tab); says("open=false"); focused("many")
        }
        function test_the_ends_of_a_long_list() {
            click("trigger"); there("panel")
            verify(find("up") === null); there("down")
            over("down"); tryVerify(() => find("down") === null, 3000, "at the end"); there("up")
            tryVerify(() => seen("mango", "viewport"))
            over("up"); tryVerify(() => find("up") === null, 3000, "at the start")
        }
        function test_several() {
            click("many"); there("many-panel")
            click("tue"); says("many=mon+tue"); there("many-panel")
            click("mon"); says("many=tue"); focused("many")
            keyClick(Qt.Key_Down); keyClick(Qt.Key_Return); there("many-panel")
        }
        function test_shows_what_was_chosen() {
            compare(text("late-value"), "Fig")
            click("late"); there("late-panel"); marked("late-fig"); tryVerify(() => seen("late-fig", "late-panel"))
        }
        function test_combobox() {
            mouseClick(field(), 5, 5); tryVerify(() => field().activeFocus)
            type("ap"); says("typed=ap"); says("picking=true"); there("picks"); marked("pick-apple")
            verify(find("pick-banana") === null)
            keyClick(Qt.Key_Down); marked("pick-apricot")
            type("r"); says("typed=apr"); marked("pick-apricot"); tryVerify(() => find("pick-apple") === null)
            keyClick(Qt.Key_Return); says("pick=apricot"); says("typed=Apricot"); says("picking=false"); gone("picks")
            verify(field().activeFocus)
            click("button"); there("picks"); marked("pick-apricot"); verify(field().activeFocus)
            click("pick-date"); says("pick=date"); says("typed=Date"); verify(field().activeFocus)
            type("zz"); there("none")
            keyClick(Qt.Key_Escape); says("picking=false"); says("pick=date")
        }
        function test_the_reader_knows() {
            compare(find("trigger").Accessible.role, Accessible.ComboBox)
            compare(find("trigger").Accessible.name, "Fruit")
            click("trigger"); there("panel")
            compare(find("panel").Accessible.role, Accessible.List)
            compare(find("apple").Accessible.role, Accessible.ListItem)
        }
    }
}
