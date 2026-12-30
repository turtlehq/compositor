// Navigation menu and Link preview, with real presses and keys. Runs from test/navigation.test.mjs, which builds
// NavigationApp.svelte into dist/navigation.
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
        name: "Navigation"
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
            host.setSource(Qt.resolvedUrl("../../dist/navigation/Host.qml"), { stage: stage, parking: parking })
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
        function leftOf(name) { return find(name).mapToItem(root, 0, 0).x }

        function test_by_pointer() {
            over("products"); says("value=products"); there("products-panel"); there("viewport")
            tryCompare(find("viewport"), "width", find("products-panel").width)
            tryCompare(find("viewport"), "height", find("products-panel").height)
            tryVerify(() => find("indicator") && leftOf("indicator") === leftOf("products") && find("indicator").width === find("products").width)
            click("products"); wait(100); says("value=products")
            over("help"); says("value=help"); there("help-panel"); gone("products-panel")
            tryCompare(find("viewport"), "width", find("help-panel").width)
            tryVerify(() => leftOf("indicator") === leftOf("help"))
            // Into the panel, and over what is in it.
            over("help-panel"); over("Call"); wait(400); says("value=help")
            click("Call"); log("Call"); says("value="); gone("viewport")
            over("products"); says("value=products")
            mouseMove(root, 380, 380); says("value="); gone("viewport"); gone("indicator")
        }
        function test_by_press() {
            click("more"); says("other=more"); there("more-panel"); there("one-panel")
            over("two"); says("inner=two"); there("two-panel"); gone("one-panel")
            click("two-link"); log("two"); says("other="); gone("more-panel")
            click("more"); there("more-panel"); click("more"); says("other=")
            click("more"); there("more-panel"); click("after"); says("other=")
        }
        function test_keys() {
            start("products")
            keyClick(Qt.Key_Right); focused("help"); keyClick(Qt.Key_Right); focused("home"); keyClick(Qt.Key_Left); focused("help")
            keyClick(Qt.Key_Left); focused("products")
            keyClick(Qt.Key_Return); says("value=products"); there("products-panel")
            keyClick(Qt.Key_Down); focused("Phones"); keyClick(Qt.Key_Down); focused("Tablets"); keyClick(Qt.Key_Up); focused("Phones")
            keyClick(Qt.Key_Backtab, Qt.ShiftModifier); focused("products")
            keyClick(Qt.Key_Tab); focused("Phones"); keyClick(Qt.Key_Tab); keyClick(Qt.Key_Tab); focused("Watches")
            keyClick(Qt.Key_Tab); focused("help"); says("value=")
            keyClick(Qt.Key_Return); there("help-panel"); keyClick(Qt.Key_Down); focused("Chat")
            keyClick(Qt.Key_Escape); says("value="); focused("help")
        }
        function test_link_preview() {
            over("link"); says("seen=true"); there("preview")
            over("follow"); wait(300); says("seen=true"); click("follow"); log("follow")
            mouseMove(root, 380, 380); says("seen=false"); gone("preview")
            start("link"); there("preview"); keyClick(Qt.Key_Escape); gone("preview")
        }
    }
}
