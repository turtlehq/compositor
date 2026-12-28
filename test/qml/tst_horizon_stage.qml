// Qt stage tests for examples/horizon/ (ADR-0012 Steps 1–2: flat 3-layer stage, tabs, tab drag, resizing).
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

        function click(name) {
            const item = find(name)
            verify(item !== null, "item not found: " + name)
            tryVerify(() => item.width > 0 && item.height > 0, 1000, name + " has size")
            mouseClick(item, item.width / 2, item.height / 2)
            wait(40)
        }

        function tabOrderIn(paneId) {
            const strip = find("tabs-" + paneId)
            if (!strip) return []
            const out = []
            for (let i = 0; i < strip.children.length; i++) {
                const name = strip.children[i].objectName || ""
                if (name.indexOf("tab-") === 0) out.push(name.slice(4))
            }
            return out
        }

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/horizon-stage-test/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("pane-p-main") !== null && find("view-v-main") !== null && find("tab-v-notes") !== null, 5000)
            wait(60)
        }
        function cleanup() { host.source = "" }

        function test_inputAndMountsSurviveTabsSplitMoveAndClose() {
            compare(find("mount-v-main").text, "m:1")
            compare(find("mount-v-notes").text, "m:1")
            compare(find("mount-v-top").text, "m:1")
            compare(find("mount-v-bot").text, "m:1")

            // Type real text into Editor (v-main)
            const ti = findTextInput(find("input-v-main"))
            verify(ti !== null, "TextInput inside input-v-main not found")
            ti.forceActiveFocus()
            wait(20)
            keyClick("h")
            keyClick("e")
            keyClick("l")
            keyClick("l")
            keyClick("o")
            tryVerify(() => find("echo-v-main").text === "hello", 1000)

            // Switch to Notes tab and back: text + m:1 survive
            click("tab-v-notes")
            compare(find("mount-v-notes").text, "m:1")
            click("tab-v-main")
            compare(find("echo-v-main").text, "hello")
            compare(find("mount-v-main").text, "m:1")

            // 1. Root split
            click("btn-split-root")
            tryVerify(() => find("pane-count").text === "4 panes", 1000)
            compare(find("echo-v-main").text, "hello")
            compare(find("mount-v-main").text, "m:1")
            compare(find("mount-v-top").text, "m:1")
            compare(find("mount-v-bot").text, "m:1")

            // 2. Move v-main into a new pane at the right edge: text + m:1 survive across pane change!
            click("btn-move-pane")
            wait(40)
            compare(find("echo-v-main").text, "hello")
            compare(find("mount-v-main").text, "m:1")
            compare(find("mount-v-notes").text, "m:1")
            compare(find("mount-v-top").text, "m:1")
            compare(find("mount-v-bot").text, "m:1")

            // 3. Close neighbor v-bot (5 -> 4 panes after moveMainPane extracted v-main from p-main)
            click("btn-close-neighbor")
            tryVerify(() => find("pane-count").text === "4 panes", 1000)
            compare(find("pane-p-bot"), null)
            compare(find("echo-v-main").text, "hello")
            compare(find("mount-v-main").text, "m:1")
            compare(find("mount-v-top").text, "m:1")
        }

        function test_addAndCloseTab() {
            compare(find("tab-count").text, "4 tabs")
            click("tab-add-p-main")
            tryVerify(() => find("tab-count").text === "5 tabs", 1000)
            const order = tabOrderIn("p-main")
            compare(order.length, 3)
            const addedId = order[2]
            click("tab-close-" + addedId)
            tryVerify(() => find("tab-count").text === "4 tabs", 1000)
            compare(find("tab-" + addedId), null)
        }

        function test_tabDragReorderMergeSplitAndEscapeCancel() {
            // Type into v-main so we verify state survives every drag
            const ti = findTextInput(find("input-v-main"))
            verify(ti !== null)
            ti.forceActiveFocus()
            wait(20)
            keyClick("o")
            keyClick("k")
            tryVerify(() => find("echo-v-main").text === "ok", 1000)

            // 1. Escape cancels active drag with zero change
            const dragTab = find("tab-v-main")
            const targetPane = find("pane-p-top")
            const startPt = dragTab.mapToItem(stage, dragTab.width / 2, dragTab.height / 2)
            const topCenter = targetPane.mapToItem(stage, targetPane.width / 2, targetPane.height / 2 + 20)
            mousePress(dragTab, dragTab.width / 2, dragTab.height / 2)
            mouseMove(stage, topCenter.x, topCenter.y)
            wait(30)
            verify(find("drop-ghost") !== null, "expected drop-ghost during drag")
            keyClick(Qt.Key_Escape)
            wait(30)
            mouseRelease(stage, topCenter.x, topCenter.y)
            compare(find("drop-ghost"), null)
            compare(find("pane-count").text, "3 panes")
            compare(tabOrderIn("p-main").join(","), "v-main,v-notes")

            // 2. Same-pane tabbar reorder: drag v-main past v-notes
            const tMain = find("tab-v-main")
            const tNotes = find("tab-v-notes")
            const nEnd = tNotes.mapToItem(stage, tNotes.width + 6, tNotes.height / 2)
            mousePress(tMain, tMain.width / 2, tMain.height / 2)
            mouseMove(stage, nEnd.x, nEnd.y)
            wait(30)
            mouseRelease(stage, nEnd.x, nEnd.y)
            tryVerify(() => tabOrderIn("p-main").join(",") === "v-notes,v-main", 1000, "reordered: " + tabOrderIn("p-main").join(","))
            compare(find("echo-v-main").text, "ok")
            compare(find("mount-v-main").text, "m:1")

            // 3. Cross-pane center merge: drag v-main into p-top body
            const tMain2 = find("tab-v-main")
            const topBody = find("pane-p-top").mapToItem(stage, find("pane-p-top").width / 2, find("pane-p-top").height / 2 + 20)
            mousePress(tMain2, tMain2.width / 2, tMain2.height / 2)
            mouseMove(stage, topBody.x, topBody.y)
            wait(30)
            mouseRelease(stage, topBody.x, topBody.y)
            tryVerify(() => tabOrderIn("p-top").indexOf("v-main") !== -1, 1000, "v-main merged into p-top: " + tabOrderIn("p-top").join(","))
            compare(find("echo-v-main").text, "ok")
            compare(find("mount-v-main").text, "m:1")

            // 4. Cross-pane edge split: drag v-main onto bottom edge of p-main
            const tMain3 = find("tab-v-main")
            const mainBottom = find("pane-p-main").mapToItem(stage, find("pane-p-main").width / 2, find("pane-p-main").height - 16)
            mousePress(tMain3, tMain3.width / 2, tMain3.height / 2)
            mouseMove(stage, mainBottom.x, mainBottom.y)
            wait(30)
            mouseRelease(stage, mainBottom.x, mainBottom.y)
            tryVerify(() => find("pane-count").text === "4 panes", 1000)
            compare(find("echo-v-main").text, "ok")
            compare(find("mount-v-main").text, "m:1")
        }

        function test_resizerDragClampsAtMinAndMax() {
            const rz = find("resizer-rz:r:0")
            verify(rz !== null, "root resizer not found")
            tryVerify(() => rz.width > 0 && rz.height > 0, 1000)
            const initialRatio = Number(find("root-split-ratio").text)

            // Drag far left (past min)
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
            verify(mainMinW >= 159, "p-main shrunk below minPaneW: " + mainMinW)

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
            verify(topMinW >= 159, "p-top shrunk below minPaneW: " + topMinW)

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

        function test_activeTabPillTracksSelection() {
            tryVerify(() => find("active-pill-p-main") !== null, 1500, "active-pill-p-main exists")
            const pill0 = find("active-pill-p-main")
            const mainTab = find("tab-v-main")
            const notesTab = find("tab-v-notes")
            verify(Math.abs(pill0.x - mainTab.x) <= 2, "pill aligned with v-main: pill=" + pill0.x + " tab=" + mainTab.x)
            click("tab-v-notes")
            tryVerify(() => {
                const p = find("active-pill-p-main")
                return p !== null && Math.abs(p.x - notesTab.x) <= 2
            }, 1000, "pill slid to v-notes")
        }

        function test_retiringGhostAndTabExitCloneSpawnAndCleanUp() {
            click("tab-close-v-bot")
            tryVerify(() => find("tab-exit-clone-v-bot") !== null, 400, "tab exit clone spawned")
            tryVerify(() => find("retiring-ghost-p-bot") !== null, 400, "retiring pane ghost spawned")
            compare(find("pane-p-bot"), null)
            tryVerify(() => find("tab-exit-clone-v-bot") === null && find("retiring-ghost-p-bot") === null, 1200, "ghost and exit clone cleaned up")
        }

        function test_reducedAndNoneMotionSkipGhostsAndClones() {
            verify(find("btn-motion-tier") !== null, "motion tier button exists")
            click("btn-motion-tier")
            tryVerify(() => find("btn-motion-tier").children[0] !== null, 500)
            // Reduced tier: closing v-bot spawns neither exit clone nor retiring ghost
            click("tab-close-v-bot")
            wait(40)
            compare(find("pane-p-bot"), null)
            compare(find("tab-exit-clone-v-bot"), null)
            compare(find("retiring-ghost-p-bot"), null)
            // Advance to none tier and verify closing p-top is also ghost-free
            click("btn-motion-tier")
            wait(20)
            click("tab-close-v-top")
            wait(40)
            compare(find("pane-p-top"), null)
            compare(find("tab-exit-clone-v-top"), null)
            compare(find("retiring-ghost-p-top"), null)
        }

        function test_keyboardDeleteSkipsExitClone() {
            click("tab-v-notes")
            wait(220)
            const tNotes = find("tab-v-notes")
            verify(tNotes !== null)
            tNotes.forceActiveFocus()
            wait(20)
            keyClick(Qt.Key_Delete)
            wait(40)
            compare(find("tab-v-notes"), null)
            compare(find("tab-exit-clone-v-notes"), null)
        }

        function test_blockedNarrowSplitShakesWithoutSplitting() {
            // Split p-top horizontally once (500px -> ~245px each)
            click("split-h-v-top")
            tryVerify(() => find("pane-count").text === "4 panes", 1000)
            wait(360)
            const restX = find("pane-p-top").x
            // Second split is below 2 * minPaneW + gap -> blocked + shake
            click("split-h-v-top")
            wait(60)
            compare(find("pane-count").text, "4 panes")
            tryVerify(() => Math.abs(find("pane-p-top").x - restX) < 0.5, 1000, "pane returned to rest x after shake")
        }

        function test_panesInSplitSeamRevealAndRapidInterrupt() {
            // 1. panesIn: splitting Editor (v-main) horizontally spawns new pane clipped narrow (< 200px), then unclips to full width (~240px)
            const splitHBtn = find("split-h-v-main")
            verify(splitHBtn !== null)
            mouseClick(splitHBtn, splitHBtn.width / 2, splitHBtn.height / 2)
            let newPane = null
            tryVerify(() => {
                for (let i = 0; i < find("horizon-stage").children.length; i++) {
                    const ch = find("horizon-stage").children[i]
                    const nm = ch.objectName || ""
                    if (nm.indexOf("pane-") === 0 && nm !== "pane-p-main" && nm !== "pane-p-top" && nm !== "pane-p-bot") {
                        newPane = ch
                        return true
                    }
                }
                return false
            }, 600, "new split pane mounted")
            const midW = newPane.width
            verify(midW > 0 && midW < 200, "expected panesIn clipped mid-flight width (< 200), got " + midW)
            tryVerify(() => newPane.width >= 230, 1200, "expected panesIn to unclip to full width (~240), got " + newPane.width)

            // 2. Rapid mid-flight interruption: two back-to-back root splits 30ms apart preserve mount m:1 and settle cleanly
            const splitBtn = find("btn-split-root")
            verify(splitBtn !== null)
            mouseClick(splitBtn, splitBtn.width / 2, splitBtn.height / 2)
            wait(30)
            mouseClick(splitBtn, splitBtn.width / 2, splitBtn.height / 2)
            tryVerify(() => find("pane-count").text === "6 panes", 1000)
            compare(find("mount-v-main").text, "m:1")
            compare(find("mount-v-top").text, "m:1")
            compare(find("mount-v-bot").text, "m:1")
            wait(420)
            compare(find("mount-v-main").text, "m:1")
        }
    }
}
