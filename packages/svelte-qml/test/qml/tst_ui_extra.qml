// Dual-target test for the final 6 src/ui components (Qt half).
// Built into dist/ui-extra by test/ui-extra.test.mjs.
import QtQuick
import QtTest

Item {
    id: root
    width: 720
    height: 760
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "UiExtra"
        when: windowShown

        function find(pred, item) {
            item = item ?? stage
            if (pred(item)) return item
            for (let i = 0; i < item.children.length; i++) {
                const hit = find(pred, item.children[i])
                if (hit) return hit
            }
            return null
        }
        function named(name) { return find((it) => it.objectName === name && it.visible) ?? find((it) => it.objectName === name) }
        function text(want) { return find((it) => it.text === want && it.visible) }
        function textHas(part) { return find((it) => typeof it.text === "string" && it.text.includes(part) && it.visible) }
        function field(name) {
            const box = named(name)
            if (!box) return null
            if (box.cursorPosition !== undefined) return box
            for (let i = 0; i < box.children.length; i++) if (box.children[i].cursorPosition !== undefined) return box.children[i]
            return null
        }
        function says(what) {
            tryVerify(() => (" " + named("state").text + " ").includes(" " + what + " "), 2000, what + " in: " + named("state").text)
        }
        function click(name) {
            tryVerify(() => {
                const it = named(name)
                return it && it.visible && it.width > 0 && it.height > 0
            }, 2000, name + " is visible")
            const it = named(name)
            mouseClick(it, it.width / 2, it.height / 2)
            wait(25)
        }

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/ui-extra/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => named("state") !== null, 2000, "the page is there")
            wait(50)
        }
        function cleanup() { host.source = "" }

        function test_drawerAndNativeSelect() {
            click("drawer-open")
            says("drawer=true")
            tryVerify(() => named("drawer-content") !== null && text("Sheet Drawer") !== null, 2000, "drawer opens")
            click("drawer-close")
            says("drawer=false")
            tryVerify(() => named("drawer-content") === null, 2000, "drawer closes")

            click("fruit-select")
            tryVerify(() => text("Banana") !== null, 2000, "select menu opens")
            const banana = text("Banana")
            mouseClick(banana, banana.width / 2, banana.height / 2)
            says("fruit=banana")
        }

        function test_carouselAndCharts() {
            says("slide=0")
            click("car-next"); says("slide=1")
            click("car-next"); says("slide=2")
            click("car-prev"); says("slide=1")

            verify(named("chart-bar").width > 0 && named("chart-bar").height > 0)
            verify(named("chart-area").width > 0 && named("chart-area").height > 0)
        }

        function test_dataTableAndForm() {
            tryVerify(() => textHas("Page 1 of 2") !== null, 1500, "page 1 shown")
            click("dt-sort-name")
            tryVerify(() => text("Ada") !== null, 1500, "sorted Ada first")
            click("dt-select-2"); says("sel=2")
            click("dt-next")
            tryVerify(() => textHas("Page 2 of 2") !== null, 1500, "page 2 shown")
            click("dt-filter")
            for (const ch of "ada") keyClick(ch)
            tryVerify(() => textHas("Page 1 of 1") !== null && text("Ada") !== null, 1500, "filtered Ada")

            click("form-submit")
            tryVerify(() => named("form-email-error") !== null && text("Email is required") !== null, 1500, "validation error shown")
            const inp = field("form-email")
            mouseClick(inp, inp.width / 2, inp.height / 2)
            tryVerify(() => inp.activeFocus, 1000, "form email focused")
            for (const ch of "a@b.com") keyClick(ch)
            click("form-submit")
            says("submitted=1")
            tryVerify(() => named("form-email-error") === null, 1500, "error cleared")
        }
    }
}

