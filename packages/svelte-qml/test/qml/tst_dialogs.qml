// Dialog and Alert dialog, with real presses and keys. Runs from test/dialogs.test.mjs, which builds
// DialogsApp.svelte into dist/dialogs.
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
        name: "Dialogs"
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
            host.setSource(Qt.resolvedUrl("../../dist/dialogs/Host.qml"), { stage: stage, parking: parking })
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

        function log(what) { tryVerify(() => find("state").text.endsWith("log=" + what), 2000, what + " in: " + find("state").text) }

        function test_opens_and_closes() {
            click("trigger"); there("dialog"); there("overlay"); log("opened,here")
            tryVerify(() => find("first").activeFocus)
            keyClick(Qt.Key_Escape); gone("dialog"); gone("overlay"); log("opened,here,closed,gone"); focused("trigger")
            click("trigger"); there("dialog"); click("title"); wait(200); there("dialog")
            click("close"); gone("dialog"); focused("trigger")
            // The page behind doesn't get the press that closes it.
            click("trigger"); there("dialog"); click("behind"); says("open=false")
            verify(!find("state").text.includes("behind")); gone("dialog")
            click("behind"); tryVerify(() => find("state").text.endsWith("behind"))
        }
        function test_keys_stay_inside() {
            start("trigger")
            keyClick(Qt.Key_Return); there("dialog"); tryVerify(() => find("first").activeFocus)
            keyClick(Qt.Key_Tab); tryVerify(() => find("more").activeFocus)
            keyClick(Qt.Key_Tab); tryVerify(() => find("close").activeFocus)
            keyClick(Qt.Key_Tab); tryVerify(() => find("first").activeFocus)
            keyClick(Qt.Key_Tab, Qt.ShiftModifier); tryVerify(() => find("close").activeFocus)
            keyClick(Qt.Key_Return); gone("dialog"); focused("trigger")
        }
        function test_one_from_another() {
            click("trigger"); there("dialog"); click("more"); there("inner"); tryVerify(() => find("deep").activeFocus)
            keyClick(Qt.Key_Tab); tryVerify(() => find("deep").activeFocus)
            keyClick(Qt.Key_Escape); gone("inner"); says("open=true"); tryVerify(() => find("more").activeFocus)
            keyClick(Qt.Key_Escape); gone("dialog"); focused("trigger")
        }
        function test_alert() {
            click("ask"); there("alert"); tryVerify(() => find("alert").activeFocus)
            click("behind"); wait(200); says("asking=true"); verify(!find("state").text.includes("behind"))
            click("action"); log("deleted"); wait(200); says("asking=true")
            click("cancel"); gone("alert"); focused("ask")
            click("ask"); there("alert"); keyClick(Qt.Key_Tab); tryVerify(() => find("cancel").activeFocus)
            keyClick(Qt.Key_Escape); gone("alert"); focused("ask")
        }
        function test_the_app_may_refuse() {
            click("polite"); there("stays"); wait(50); focused("polite")
            keyClick(Qt.Key_Escape); log("escape"); there("stays")
            click("trigger"); tryVerify(() => find("state").text.includes("escape,outside")); there("stays")
        }
        function test_the_reader_knows() {
            click("trigger"); there("dialog")
            compare(find("dialog").Accessible.role, Accessible.Dialog)
            tryVerify(() => find("dialog").Accessible.name === "Your settings")
        }
    }
}
