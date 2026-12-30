// Dual-target test for Batch 1 src/ui components (Qt half).
// Built into dist/ui-bits by test/ui-bits.test.mjs.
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
        name: "UiBits"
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
        function findChild(item, pred) {
            if (!item) return null
            if (pred(item)) return item
            for (let i = 0; i < item.children.length; i++) {
                const hit = findChild(item.children[i], pred)
                if (hit) return hit
            }
            return null
        }
        function field(name) {
            const box = find(name)
            for (let i = 0; i < box.children.length; i++) if (box.children[i].cursorPosition !== undefined) return box.children[i]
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
            host.setSource(Qt.resolvedUrl("../../dist/ui-bits/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("state") !== null, 1500, "the page is there")
            wait(50)
        }
        function cleanup() { host.source = "" }

        function test_accordionAndCollapsible() {
            verify(!find("acc-body-p"))
            click("acc-p"); says("acc=p"); tryVerify(() => find("acc-body-p"))
            tryVerify(() => findChild(find("acc-p"), (c) => c.rotation !== undefined && c.width > 0 && c.width <= 20 && c.height <= 20 && Math.abs(c.rotation - 180) < 0.5) !== null, 1000, "accordion chevron rotates 180 when open")
            click("acc-q"); says("acc=q"); tryVerify(() => !find("acc-body-p") && find("acc-body-q"))
            start("acc-q")
            keyClick(Qt.Key_Up); focused("acc-p")
            keyClick(Qt.Key_Return); says("acc=p")

            verify(!find("coll-body"))
            click("coll-trig"); says("open=true"); tryVerify(() => find("coll-body"))
            click("coll-trig"); says("open=false"); tryVerify(() => !find("coll-body"))
        }

        function test_radioAndToggles() {
            click("radio-a"); says("plan=a")
            start("radio-a")
            keyClick(Qt.Key_Down); says("plan=b"); focused("radio-b")
            keyClick(Qt.Key_Right); says("plan=c"); focused("radio-c")

            click("toggle-bold"); says("bold=true")
            click("toggle-bold"); says("bold=false")

            click("tg-right"); says("align=right")
            start("tg-right")
            keyClick(Qt.Key_Right); focused("tg-left")
            keyClick(Qt.Key_Space); says("align=left")

            click("tgm-u"); click("tgm-s"); says("marks=u+s")
            click("tgm-u"); says("marks=s")
        }

        function test_labelTextareaProgressAspectAvatar() {
            click("lbl-chk"); says("chk=true")
            click("lbl-note"); tryVerify(() => field("ui-note").activeFocus || find("ui-note").activeFocus, 1000, "ui-note has the focus")
            keyClick("h"); keyClick("i"); says("note=hi")

            const det = find("prog-det")
            verify(det, "prog-det")
            compare(det.width, 160)
            const bar = det.children[0]
            verify(bar, "progress indicator")
            fuzzyCompare(bar.width, 96, 1)

            const indet = find("prog-indet")
            verify(indet, "prog-indet")
            compare(indet.width, 160)

            fuzzyCompare(find("ui-wide").height, 72, 0.5)

            says("good=loaded"); says("bad=error")
            tryVerify(() => find("av-good-img") && !find("av-good-fb"))
            verify(!find("av-bad-img") && find("av-bad-fb"))
        }
    }
}

