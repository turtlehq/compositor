// The small components, with real clicks and keys. Runs from test/controls.test.mjs,
// which builds ControlsApp.svelte into dist/controls.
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
        name: "Controls"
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
        function field(name) {
            const box = find(name)
            for (let i = 0; i < box.children.length; i++) if (box.children[i].cursorPosition !== undefined) return box.children[i]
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
            host.setSource(Qt.resolvedUrl("../../dist/controls/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("state") !== null, 1500, "the page is there")
            wait(50)
        }
        function cleanup() { host.source = "" }

        function test_switchAndItsLabel() {
            says("refs=3")
            click("wifi"); says("wifi=true")
            click("wifi-label"); says("wifi=false")
            start("wifi")
            keyClick(Qt.Key_Space); says("wifi=true")
            keyClick(Qt.Key_Return); says("wifi=false")
            compare(find("wifi").Accessible.name, "Wi-Fi")
        }
        function test_checkboxes() {
            click("agree"); says("agree=true")
            start("agree")
            keyClick(Qt.Key_Return); wait(30); says("agree=true")
            keyClick(Qt.Key_Space); says("agree=false")
            says("some=true"); click("some"); says("some=false")
            click("never"); says("clicks=0")
            click("tue"); says("days=mon+tue")
            click("mon"); says("days=tue")
        }
        function test_radiosFollowTheArrowsAndSkipDisabled() {
            click("plan-a"); says("plan=a")
            click("plan-off"); says("plan=a")
            start("plan-a")
            keyClick(Qt.Key_Down); says("plan=b"); focused("plan-b")
            keyClick(Qt.Key_Right); says("plan=c"); focused("plan-c")
            keyClick(Qt.Key_Down); says("plan=c")
            keyClick(Qt.Key_Home); says("plan=a")
            verify(find("plan-a").activeFocusOnTab)
            verify(!find("plan-c").activeFocusOnTab)
        }
        function test_togglesAndButton() {
            click("bold"); says("bold=true")
            click("right"); says("align=right")
            start("right")
            keyClick(Qt.Key_Right); focused("left"); says("align=right")
            keyClick(Qt.Key_Space); says("align=left")
            click("left"); says("align=")
            click("mark-i"); click("mark-b"); says("marks=i+b")
            click("button"); says("clicks=1")
        }
        function test_tabsKeepWhatWasTyped() {
            click("name")
            keyClick("h"); keyClick("i"); says("name=hi")
            start("tab-one")
            keyClick(Qt.Key_Right); says("tab=two"); focused("tab-two")
            tryVerify(() => !find("content-one").visible, 1000, "one is hidden")
            tryVerify(() => find("content-two").visible, 1000, "two is shown")
            keyClick(Qt.Key_Right); says("tab=one")
            compare(field("name").text, "hi")
            click("early")
            start("tab-one")
            keyClick(Qt.Key_Home); says("tab=zero"); focused("tab-zero")
            keyClick(Qt.Key_Right); says("tab=one")
        }
        function test_collapsible() {
            verify(!find("more-body")); click("more"); tryVerify(() => find("more-body")); says("more=true"); says("told=o!")
            start("more"); keyClick(Qt.Key_Return); tryVerify(() => !find("more-body")); says("told=o!c!")
            keyClick(Qt.Key_Space); tryVerify(() => find("more-body"))
            click("fixed"); wait(50); verify(!find("fixed-body"))
        }
        function test_accordions() {
            verify(!find("body-p"))
            click("item-p"); says("open=p"); tryVerify(() => find("body-p"))
            click("item-q"); says("open=q"); tryVerify(() => !find("body-p"))
            start("item-q")
            keyClick(Qt.Key_Up); focused("item-p"); says("open=q")
            keyClick(Qt.Key_Return); says("open=p")
            click("item-p"); says("open=")
            click("item-y"); says("many=x+y")
            click("item-x"); says("many=y")
        }
        function test_whatIsOnlyShown() {
            click("note"); keyClick("a"); says("note=a")
            says("good=loaded"); says("bad=error")
            tryVerify(() => find("good-image") && !find("good-fallback"))
            verify(!find("bad-image") && find("bad-fallback"))
            compare(find("line").height, 1)
            fuzzyCompare(find("wide").height, 72, 0.5)
            compare(find("progress").width, 80)
            click("progress-start"); tryCompare(find("progress"), "width", 160)
        }
    }
}
