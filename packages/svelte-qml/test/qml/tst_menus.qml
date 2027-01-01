// The menus, with real presses and keys. Runs from test/menus.test.mjs, which builds
// MenusApp.svelte into dist/menus.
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
        name: "Menus"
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
            host.setSource(Qt.resolvedUrl("../../dist/menus/Host.qml"), { stage: stage, parking: parking })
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

        function test_opens_chooses_and_closes() {
            says("open=false"); says("done=")
            click("trigger"); says("open=true"); there("panel"); says("done=in"); says("ref=true")
            compare(at("panel").x, at("trigger").x)
            compare(at("panel").y, at("trigger").y + 24 + 4)
            focused("panel")
            click("cut"); says("last="); says("open=true")
            click("paste"); says("last=paste"); says("open=false"); gone("panel"); says("done=out")
            focused("trigger")
            click("trigger"); there("panel"); click("trigger"); says("open=false")
        }
        function test_press_outside() {
            click("trigger"); there("panel")
            click("after"); says("open=false")
        }
        function test_keys() {
            start("trigger")
            keyClick(Qt.Key_Return); there("panel"); focused("copy"); marked("copy")
            keyClick(Qt.Key_Down); focused("paste")
            keyClick(Qt.Key_Up); keyClick(Qt.Key_Up); focused("copy")
            keyClick(Qt.Key_End); focused("size-l")
            keyClick(Qt.Key_P); focused("paste")
            keyClick(Qt.Key_Return); says("last=paste"); gone("panel"); focused("trigger")
            keyClick(Qt.Key_Down); there("panel"); focused("copy")
            keyClick(Qt.Key_Escape); says("open=false"); focused("trigger")
            keyClick(Qt.Key_Space); there("panel"); focused("copy")
            keyClick(Qt.Key_Tab); says("open=false"); focused("bar-file")
        }
        function test_checks_and_radios() {
            click("trigger"); there("panel")
            click("wrap"); says("wrap=false"); says("open=true")
            click("pane-right"); says("panes=left+right"); click("pane-left"); says("panes=right")
            click("size-l"); says("size=l"); says("open=true")
        }
        function test_submenu_by_key() {
            start("trigger")
            keyClick(Qt.Key_Down); there("panel")
            keyClick(Qt.Key_S); focused("share")
            keyClick(Qt.Key_Right); says("sub=true"); there("share-panel"); focused("mail"); marked("share")
            keyClick(Qt.Key_Down); focused("link"); keyClick(Qt.Key_Down); focused("mail")
            keyClick(Qt.Key_Left); says("sub=false"); says("open=true"); focused("share")
            keyClick(Qt.Key_Return); there("share-panel"); focused("mail")
            keyClick(Qt.Key_Escape); says("sub=false"); says("open=true"); focused("share")
            keyClick(Qt.Key_Right); there("share-panel"); focused("mail")
            keyClick(Qt.Key_Return); says("last=mail"); says("open=false"); says("sub=false"); gone("panel"); gone("share-panel")
            focused("trigger")
        }
        function test_submenu_by_pointer() {
            click("trigger"); there("panel")
            over("copy"); marked("copy")
            over("share"); marked("copy", false); there("share-panel"); marked("share")
            compare(at("share-panel").x, at("panel").x + find("panel").width - 1)
            // Down and across to the second item, over an item of the first menu.
            const from = at("share"), to = at("link")
            for (let i = 1; i <= 8; i++) mouseMove(stage, from.x + 80 + (to.x + 10 - from.x - 80) * i / 8, from.y + 12 + (to.y + 12 - from.y - 12) * i / 8)
            says("sub=true"); marked("link"); marked("share")
            // Back to another item of the first menu.
            over("copy"); says("sub=false"); marked("copy"); gone("share-panel")
            over("share"); there("share-panel")
            click("link"); says("last=link"); says("open=false")
        }
        function test_press_outside_closes_every_menu() {
            click("trigger"); there("panel")
            click("share"); there("share-panel")
            click("after"); says("open=false"); says("sub=false")
        }
        function test_menubar() {
            click("bar-file"); says("bar=file"); there("file-panel")
            over("bar-view"); says("bar=view"); there("view-panel"); gone("file-panel")
            keyClick(Qt.Key_Right); says("bar=help"); there("help-panel"); focused("help-one")
            keyClick(Qt.Key_Right); says("bar=file"); there("file-panel"); focused("file-one")
            keyClick(Qt.Key_Left); says("bar=help"); there("help-panel")
            keyClick(Qt.Key_Escape); says("bar="); focused("bar-help")
            keyClick(Qt.Key_Left); focused("bar-view"); says("bar=")
            keyClick(Qt.Key_Down); there("view-panel"); focused("view-one")
            keyClick(Qt.Key_Return); says("last=view-one"); says("bar="); focused("bar-view")
        }
        function test_context_menu() {
            start("after")
            const area = find("area")
            mouseClick(area, 60, 20, Qt.RightButton); says("context=true"); there("context-panel")
            compare(at("context-panel").x, at("area").x + 60)
            compare(at("context-panel").y, at("area").y + 20)
            keyClick(Qt.Key_Escape); says("context=false"); focused("after")
            mouseClick(area, 60, 20, Qt.RightButton); there("context-panel")
            click("here"); says("last=here"); gone("context-panel")
            mouseClick(area, 60, 20, Qt.RightButton); there("context-panel")
            mouseClick(area, 300, 50); says("context=false"); gone("context-panel")
            mouseClick(area, 60, 20, Qt.RightButton); there("context-panel")
            mouseClick(area, 300, 50, Qt.RightButton); says("context=true")
            tryVerify(() => find("context-panel") && at("context-panel").x === at("area").x + 300)
        }
        function test_the_reader_knows() {
            compare(find("trigger").Accessible.role, Accessible.Button)
            click("trigger"); there("panel")
            compare(find("panel").Accessible.role, Accessible.PopupMenu)
            compare(find("panel").Accessible.name, "Menu")
            compare(find("copy").Accessible.role, Accessible.MenuItem)
            compare(find("wrap").Accessible.checked, true)
        }
    }
}
