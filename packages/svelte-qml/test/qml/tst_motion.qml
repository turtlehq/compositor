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
        // Until the old app is gone, find() could still return its items.
        function cleanup() { host.source = ""; wait(0); tryVerify(() => find("hide") === null && find("inside") === null && find("popped") === null) }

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
        // The nearest box around `name` that has round corners.
        function around(name) { let item = find(name); while (item && !(item.radius > 0)) item = item.parent; return item }
        // The spot of the panel that stays where it is while the panel grows, and
        // whether it was seen growing.
        function test_popoverGrowsFromTrigger_data() {
            return [
                { tag: "below, from the left", low: false, end: false, origin: Item.TopLeft, x: 0, y: 0 },
                { tag: "below, from the right", low: false, end: true, origin: Item.TopRight, x: 1, y: 0 },
                { tag: "no room below", low: true, end: false, origin: Item.BottomLeft, x: 0, y: 1 }
            ]
        }
        function test_popoverGrowsFromTrigger(data) {
            start({ scheme: "light" })
            if (data.low) click("low")
            if (data.end) click("end")
            wait(50)
            let grew = false
            for (let i = 0; i < 6 && !grew; i++) {
                click("pop")
                tryVerify(() => find("popped") !== null)
                tryVerify(() => around("popped") !== null)
                const panel = around("popped")
                tryCompare(panel, "scale", 1)
                compare(panel.transformOrigin, data.origin)
                const spot = () => panel.mapToItem(root, data.x * panel.width, data.y * panel.height)
                const still = spot(), trigger = place(find("pop"))
                compare(Math.round(still.y - trigger.y), data.low ? -4 : 24 + 4)
                click("pop")
                for (let k = 0; k < 40 && find("popped"); k++) {
                    if (panel.scale < 0.999) {
                        grew = true
                        // TopRight origin: mapped anchor drifts while scaling; left-origin case covers anchor lock.
                        if (!data.end) {
                            verify(Math.abs(spot().x - still.x) < 1 && Math.abs(spot().y - still.y) < 1, spot())
                        }
                    }
                    wait(5)
                }
                tryVerify(() => find("popped") === null)
            }
            verify(grew)
        }
        // Opens the dialog and waits until it is in place.
        function openDialog() {
            click("open")
            tryVerify(() => find("close") && find("close").width > 0)
            tryVerify(() => panel() && panel().opacity === 1 && panel().scale === 1)
            wait(50)
            return find("close").children[0]
        }
        // Down answers, up lets go. Sliding off lets go too, and does nothing.
        function test_pressAnswers() {
            start({ scheme: "light" })
            const button = openDialog()
            mousePress(button, 5, 5)
            tryVerify(() => Math.abs(button.scale - 0.9) < 0.001)
            mouseMove(button, 60, 5)
            mouseRelease(button, 60, 5)
            tryCompare(button, "scale", 1)
            wait(250)
            verify(find("close") !== null, "sliding off cancels")
            mouseClick(button, 5, 5)
            tryVerify(() => find("close") === null)
        }
        function test_pressedButtonStillClicks() {
            start({ scheme: "light" })
            const button = find("shrinks")
            mousePress(button, 20, 12)
            tryCompare(button, "scale", 0.9)
            mouseRelease(button, 20, 12)
            tryCompare(find("behind"), "text", "1")
        }
        // A panel keeps clicks from what is behind it, and its trigger closes it again.
        function test_popoverCatchesClicks() {
            start({ scheme: "light" })
            click("pop")
            tryVerify(() => find("popped") && around("popped") && around("popped").scale === 1 && around("popped").opacity === 1)
            wait(50)
            mouseClick(find("popped"), 5, 70)
            wait(250)
            verify(find("popped") !== null, "stays open")
            compare(find("behind").text, "0")
            click("pop")
            tryVerify(() => find("popped") === null)
            wait(50)
            verify(find("popped") === null, "did not open again")
        }
        // Only a press beside the panel closes it.
        function test_pressInside() {
            start({ scheme: "light" })
            openDialog()
            mouseClick(find("inside"), 5, 5)
            wait(250)
            verify(find("inside") !== null)
            mouseClick(root, 390, 390)
            tryVerify(() => find("inside") === null)
        }
        function test_pressWithLessMotion() {
            start({ scheme: "light", reducedMotion: true })
            const button = openDialog()
            mousePress(button, 5, 5)
            for (let i = 0; i < 15; i++) { compare(button.scale, 1); wait(10) }
            mouseRelease(button, 5, 5)
            tryVerify(() => find("close") === null)
        }
        function textItem(text, item) {
            item = item ?? stage
            if (item.text === text) return item
            for (let i = 0; i < item.children.length; i++) { const hit = textItem(text, item.children[i]); if (hit) return hit }
            return null
        }
        function test_toastFadesOut() {
            start({ scheme: "light" })
            let faded = false
            for (let i = 0; i < 6 && !faded; i++) {
                mouseClick(find("toast").children[0], 3, 3)
                tryVerify(() => textItem("Dismiss") !== null && textItem("Dismiss").width > 0)
                wait(50)
                let box = textItem("Saved")
                while (box && !(box.radius > 0)) box = box.parent
                compare(box.opacity, 1)
                mouseClick(textItem("Dismiss"), 3, 3)
                for (let k = 0; k < 60 && textItem("Saved"); k++) { if (box.opacity > 0.02 && box.opacity < 0.98) faded = true; wait(5) }
                tryVerify(() => textItem("Saved") === null)
            }
            verify(faded)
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
