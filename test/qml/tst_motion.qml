// What transitions animate, and what stops when the system asks for less motion.
// Runs from test/motion.test.mjs, which builds dist/motion.
import QtQuick
import QtTest

Item {
    id: root
    width: 400
    height: 400
    Item { id: stage; anchors.fill: parent; property var systemTheme }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "Motion"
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
        function click(name) { const item = find(name); mouseClick(item, 3, 3) }
        function place(item) { return item.mapToItem(root, 0, 0) }
        function knob() {
            const look = (item) => {
                if (item.width === 16 && item.height === 16 && item.radius > 0) return item
                for (let i = 0; i < item.children.length; i++) { const hit = look(item.children[i]); if (hit) return hit }
                return null
            }
            return look(find("switch"))
        }
        // The places `item` was drawn at while `act` took effect, relative to the first.
        function path(item, act) {
            const from = place(item), seen = []
            act()
            for (let i = 0; i < 45; i++) { wait(10); seen.push(place(item).x - from.x) }
            return seen
        }
        function between(seen, end) { return seen.filter((x) => x > 1 && x < end - 1).length }
        // Whether it is ever seen on the way. A busy machine can skip all the frames
        // in between, so it goes there and back a few times.
        function slides(item, distance) {
            for (let i = 0; i < 6; i++) {
                const seen = path(item, () => click("go")).map((x) => i % 2 ? x + distance : x)
                if (between(seen, distance) > 0) return true
            }
            return false
        }
        // The size and opacity of the dialog's panel on its way in or out.
        function panel() { let item = find("inside"); while (item && !(item.width > 100 && item.radius > 0)) item = item.parent; return item }

        function start(theme) {
            stage.systemTheme = theme
            host.setSource(Qt.resolvedUrl("../../dist/motion/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("hide") && find("hide").width > 0)
            wait(50)
        }
        function cleanup() { host.source = "" }

        function test_translateSlides() {
            start({ scheme: "light" })
            const box = find("box"), from = place(box)
            verify(slides(box, 40))
            tryVerify(() => { const x = place(box).x - from.x; return Math.abs(x) < 0.01 || Math.abs(x - 40) < 0.01 })
            compare(Math.round((place(box).y - from.y) * 2), Math.round(place(box).x - from.x))
        }
        function test_turnsBackHalfway() {
            start({ scheme: "light" })
            const box = find("box"), from = place(box).x
            click("go")
            tryVerify(() => place(box).x - from > 5)
            click("go")
            tryVerify(() => Math.abs(place(box).x - from) < 0.5)
        }
        function test_withoutTransition() {
            start({ scheme: "light" })
            const seen = path(find("plain"), () => click("go"))
            compare(between(seen, 40), 0)
            compare(seen[seen.length - 1], 40)
        }
        function test_switchSlides() {
            start({ scheme: "light" })
            verify(slides(knob(), 20))
        }
        function test_lessMotion() {
            start({ scheme: "light", reducedMotion: true })
            compare(find("reduce").opacity, 0.5)
            const seen = path(knob(), () => click("go"))
            compare(between(seen, 20), 0, seen)
            compare(Math.round(seen[seen.length - 1]), 20)
            let sizes = [], faded = false
            for (let i = 0; i < 8 && !faded; i++) {
                click("open")
                for (let k = 0; k < 40; k++) {
                    const p = find("inside") ? panel() : null
                    if (p) { sizes.push(p.scale); if (p.opacity > 0.02 && p.opacity < 0.98) faded = true }
                    wait(10)
                }
            }
            verify(sizes.length > 0 && sizes.every((s) => s === 1), sizes)
            verify(faded, "it still fades")
        }
        function test_normalDialogGrows() {
            start({ scheme: "light" })
            let grew = false
            for (let i = 0; i < 8 && !grew; i++) {
                click("open")
                for (let k = 0; k < 40; k++) { const p = find("inside") ? panel() : null; if (p && p.scale < 0.999) grew = true; wait(10) }
            }
            verify(grew)
        }
        function test_changesWhileRunning() {
            start({ scheme: "light" })
            compare(find("reduce").opacity, 1)
            stage.systemTheme = { scheme: "light", reducedMotion: true }
            tryVerify(() => find("reduce").opacity === 0.5)
            click("hide") // A removed element must not hear the next change.
            stage.systemTheme = { scheme: "light" }
            wait(30)
            click("hide")
            tryVerify(() => find("reduce") !== null && find("reduce").opacity === 1)
        }
    }
}
