// Qt stage tests for examples/horizon/ (ADR-0012 Part C).
// Verifies typed Input text & mount counts survive root split, move, and neighbor close,
// and resizer drag clamps cleanly at min and max bounds (plus arrow keys & double-click).
import QtQuick
import QtTest

Item {
    id: root
    width: 1024
    height: 680
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "HorizonStage"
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

        function findTextInput(item) {
            if (!item) return null
            if (item.cursorPosition !== undefined) return item
            for (let i = 0; i < item.children.length; i++) {
                const hit = findTextInput(item.children[i])
                if (hit) return hit
            }
            return null
        }

        function clickButton(name) {
            const btn = find(name)
            verify(btn !== null, "button not found: " + name)
            tryVerify(() => btn.width > 0 && btn.height > 0, 1000, name + " has size")
            mouseClick(btn, btn.width / 2, btn.height / 2)
            wait(40)
        }

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/horizon-stage-test/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("pane-p-main") !== null && find("pane-p-top") !== null && find("pane-p-bot") !== null, 5000)
            wait(60)
        }
        function cleanup() { host.source = "" }

        function test_inputAndMountsSurviveRootSplitMoveAndNeighborClose() {
            // Initial mount counts must all be m:1
            compare(find("mount-p-main").text, "m:1")
            compare(find("mount-p-top").text, "m:1")
            compare(find("mount-p-bot").text, "m:1")

            // Type real text into p-main's Input
            const ti = findTextInput(find("input-p-main"))
            verify(ti !== null, "TextInput inside input-p-main not found")
            ti.forceActiveFocus()
            wait(20)
            keyClick("h")
            keyClick("e")
            keyClick("l")
            keyClick("l")
            keyClick("o")
            tryVerify(() => find("echo-p-main").text === "hello", 1000)

            // 1. Root split
            clickButton("btn-split-root")
            tryVerify(() => find("pane-count").text === "4 panes", 1000)
            compare(find("echo-p-main").text, "hello")
            compare(find("mount-p-main").text, "m:1")
            compare(find("mount-p-top").text, "m:1")
            compare(find("mount-p-bot").text, "m:1")

            // 2. Move p-main to the right edge preserving pane.id
            clickButton("btn-move-pane")
            wait(40)
            compare(find("echo-p-main").text, "hello")
            compare(find("mount-p-main").text, "m:1")
            compare(find("mount-p-top").text, "m:1")
            compare(find("mount-p-bot").text, "m:1")

            // 3. Close neighbor p-bot
            clickButton("btn-close-neighbor")
            tryVerify(() => find("pane-count").text === "3 panes", 1000)
            compare(find("pane-p-bot"), null)
            compare(find("echo-p-main").text, "hello")
            compare(find("mount-p-main").text, "m:1")
            compare(find("mount-p-top").text, "m:1")
        }

        function test_resizerDragClampsAtMinAndMax() {
            const rz = find("resizer-rz:r:0")
            verify(rz !== null, "root resizer not found")
            tryVerify(() => rz.width > 0 && rz.height > 0, 1000)
            const initialRatio = Number(find("root-split-ratio").text)

            // Drag far left (past min) using real Qt pointer events
            const c = rz.mapToItem(stage, rz.width / 2, rz.height / 2)
            mousePress(rz, rz.width / 2, rz.height / 2)
            mouseMove(stage, c.x - 150, c.y)
            mouseMove(stage, -200, c.y)
            mouseRelease(stage, -200, c.y)
            wait(40)
            const minRatio = Number(find("root-split-ratio").text)
            verify(minRatio < initialRatio, "expected drag left to shrink ratio from " + initialRatio + ", got " + minRatio)
            verify(minRatio >= 0.1 && minRatio <= 0.25, "expected clamped minRatio, got " + minRatio)
            const mainMinW = find("pane-p-main").width
            verify(mainMinW >= 139, "p-main shrunk below minPaneW: " + mainMinW)

            // Drag far right (past max)
            const rz2 = find("resizer-rz:r:0")
            const c2 = rz2.mapToItem(stage, rz2.width / 2, rz2.height / 2)
            mousePress(rz2, rz2.width / 2, rz2.height / 2)
            mouseMove(stage, c2.x + 300, c2.y)
            mouseMove(stage, 1600, c2.y)
            mouseRelease(stage, 1600, c2.y)
            wait(40)
            const maxRatio = Number(find("root-split-ratio").text)
            verify(maxRatio >= 0.75 && maxRatio <= 0.9, "expected clamped maxRatio, got " + maxRatio)
            const topMinW = find("pane-p-top").width
            verify(topMinW >= 139, "p-top shrunk below minPaneW: " + topMinW)

            // Double-click equalizes to 0.5
            const rz3 = find("resizer-rz:r:0")
            mouseDoubleClickSequence(rz3, rz3.width / 2, rz3.height / 2)
            wait(40)
            compare(Number(find("root-split-ratio").text), 0.5)

            // ArrowLeft nudges by -0.05
            const rz4 = find("resizer-rz:r:0")
            rz4.forceActiveFocus()
            wait(20)
            keyClick(Qt.Key_Left)
            wait(30)
            compare(Number(find("root-split-ratio").text), 0.45)
        }
    }
}
