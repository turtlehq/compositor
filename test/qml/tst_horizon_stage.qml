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

        function clickStatus(name) {
            if (find(name) === null) click("btn-settings")
            const item = find(name)
            verify(item !== null, "settings item not found: " + name)
            tryVerify(() => item.width > 0 && item.height > 0, 1000, name + " has size")
            mouseClick(item, item.width / 2, item.height / 2)
            wait(40)
        }

        function closeSettings() {
            const catcher = find("settings-catcher")
            if (catcher !== null) {
                mouseClick(catcher, 10, 10)
                wait(30)
            }
        }

        function click(name) {
            const item = find(name)
            verify(item !== null, "item not found: " + name)
            tryVerify(() => item.width > 0 && item.height > 0, 1000, name + " has size")
            mouseClick(item, item.width / 2, item.height / 2)
            wait(40)
        }

        function countPrefix(prefix, item) {
            item = item ?? stage
            let n = (item.objectName || "").indexOf(prefix) === 0 ? 1 : 0
            for (let i = 0; i < item.children.length; i++) n += countPrefix(prefix, item.children[i])
            return n
        }

        function firstPrefix(prefix, item) {
            item = item ?? stage
            if ((item.objectName || "").indexOf(prefix) === 0) return item
            for (let i = 0; i < item.children.length; i++) {
                const hit = firstPrefix(prefix, item.children[i])
                if (hit) return hit
            }
            return null
        }

        function firstShownPrefix(prefix, item) {
            item = item ?? stage
            let vis = true
            for (let p = item; p; p = p.parent) {
                if (p.visible === false) { vis = false; break }
            }
            if (vis && (item.objectName || "").indexOf(prefix) === 0) return item
            for (let i = 0; i < item.children.length; i++) {
                const hit = firstShownPrefix(prefix, item.children[i])
                if (hit) return hit
            }
            return null
        }

        function lastShownPrefix(prefix, item, best) {
            item = item ?? stage
            best = best === undefined ? null : best
            let vis = true
            for (let p = item; p; p = p.parent) {
                if (p.visible === false) { vis = false; break }
            }
            if (vis && (item.objectName || "").indexOf(prefix) === 0) best = item
            for (let i = 0; i < item.children.length; i++) best = lastShownPrefix(prefix, item.children[i], best)
            return best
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
            clickStatus("btn-split-root")
            closeSettings()
            tryVerify(() => find("pane-count").text === "4 panes", 1000)
            compare(find("echo-v-main").text, "hello")
            compare(find("mount-v-main").text, "m:1")
            compare(find("mount-v-top").text, "m:1")
            compare(find("mount-v-bot").text, "m:1")

            // 2. Move v-main into a new pane at the right edge: text + m:1 survive across pane change!
            clickStatus("btn-move-pane")
            closeSettings()
            wait(40)
            compare(find("echo-v-main").text, "hello")
            compare(find("mount-v-main").text, "m:1")
            compare(find("mount-v-notes").text, "m:1")
            compare(find("mount-v-top").text, "m:1")
            compare(find("mount-v-bot").text, "m:1")

            // 3. Close neighbor v-bot (5 -> 4 panes after moveMainPane extracted v-main from p-main)
            clickStatus("btn-close-neighbor")
            closeSettings()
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
            click("btn-settings")
            tryVerify(() => find("btn-motion-tier") !== null, 800, "motion tier button exists")
            closeSettings()
            clickStatus("btn-motion-tier")
            tryVerify(() => find("btn-motion-tier").children[0] !== null, 500)
            closeSettings()
            // Reduced tier: closing v-bot spawns neither exit clone nor retiring ghost
            click("tab-close-v-bot")
            wait(40)
            compare(find("pane-p-bot"), null)
            compare(find("tab-exit-clone-v-bot"), null)
            compare(find("retiring-ghost-p-bot"), null)
            // Advance to none tier and verify closing p-top is also ghost-free
            clickStatus("btn-motion-tier")
            closeSettings()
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

        function test_collapseInactiveTabsAndFocusFollowsPointer() {
            // Default collapse-inactive-tabs: only the active tab keeps its label in each pane.
            compare(find("tab-label-v-main") !== null, true)
            compare(find("tab-label-v-notes"), null)
            compare(find("tab-v-notes").width, 28)

            // Switching makes v-notes the labelled tab and collapses v-main to the 28px icon card.
            click("tab-v-notes")
            tryVerify(() => find("tab-label-v-notes") !== null, 1000)
            compare(find("tab-label-v-main"), null)
            compare(find("tab-v-main").width, 28)
            verify(Math.abs(find("tab-v-notes").width - 28) > 4, "active tab expands to show its label")

            // Focus border + well follow the focused pane (well colour steps down for unfocused panes).
            const focusedWell = find("pane-well-p-main").color.toString()
            const unfocusedWell = find("pane-well-p-top").color.toString()
            verify(focusedWell !== unfocusedWell, "focused pane well is brighter than unfocused")
            mouseClick(find("pane-p-top"), find("pane-p-top").width - 20, find("pane-p-top").height - 20)
            tryVerify(() => find("pane-well-p-top").color.toString() === focusedWell, 800, "hover/click focuses the top pane")
            tryVerify(() => find("pane-well-p-main").color.toString() === unfocusedWell, 800, "previously focused pane dims")
        }

        function test_paneMenuSplitsAndClosePaneClosesGroup() {
            click("pane-menu-p-main")
            tryVerify(() => find("pane-menu") !== null, 800, "pane menu opens from ellipsis trigger")
            click("pane-menu-split-down")
            tryVerify(() => find("pane-count").text === "4 panes", 1200)
            compare(find("pane-menu"), null)

            // Pane close × closes the whole tab group (all tabs in p-main), not just the active tab.
            compare(find("tab-count").text, "5 tabs")
            click("pane-close-p-main")
            tryVerify(() => find("pane-p-main") === null, 1200)
            tryVerify(() => find("pane-count").text === "3 panes", 1200)
        }

        function test_glassDefaultsAndLookToggles() {
            // Default look (DEFAULT_APP_SETTINGS): glass over Mountain Dusk + lit rim.
            verify(find("wallpaper") !== null, "sharp L0 wallpaper mounted")
            verify(find("wallpaper-blur") !== null, "blurred workspace backdrop mounted")
            verify(find("pane-rim-p-main") !== null, "lit rim highlight mounted")

            clickStatus("btn-rim")
            tryVerify(() => find("pane-rim-p-main") === null, 800, "hairline rim removes highlight overlay")
            clickStatus("btn-rim")
            tryVerify(() => find("pane-rim-p-main") !== null, 800)

            clickStatus("btn-material")
            tryVerify(() => find("wallpaper") === null && find("wallpaper-blur") === null, 800, "solid look hides wallpaper")
            clickStatus("btn-material")
            tryVerify(() => find("wallpaper") !== null && find("wallpaper-blur") !== null, 800)
            closeSettings()
        }

        function test_sidebarsToggleNavigatorAndInspector() {
            compare(find("sidebar-left"), null)
            compare(find("sidebar-right"), null)

            click("btn-sidebar-left")
            tryVerify(() => find("sidebar-left") !== null && find("sidebar-left").width >= 219, 1200, "left navigator opens")
            click("btn-sidebar-right")
            tryVerify(() => find("sidebar-right") !== null && find("sidebar-right").width >= 239, 1200, "right inspector opens")

            // Navigator rows activate tabs in the stage.
            click("nav-view-v-notes")
            // Both sidebars narrow the workspace; close them so active tab labels expand again.
            click("btn-sidebar-left")
            tryVerify(() => find("sidebar-left") === null, 1200, "left navigator closes")
            click("btn-sidebar-right")
            tryVerify(() => find("sidebar-right") === null, 1200, "right inspector closes")
            tryVerify(() => find("tab-label-v-notes") !== null, 1000, "navigator activates Notes tab")
            compare(find("tab-label-v-main"), null)

            // Settings live in the single status-bar dropdown (⚙), not the inspector.
            click("btn-settings")
            tryVerify(() => find("settings-dropdown") !== null, 800, "settings dropdown opens")
            verify(find("btn-material") !== null && find("btn-collapse-tabs") !== null && find("btn-motion-tier") !== null, "settings dropdown holds look + tabs + motion")
            closeSettings()
            tryVerify(() => find("settings-dropdown") === null, 800, "settings dropdown closes")

            clickStatus("btn-material")
            tryVerify(() => find("wallpaper") === null, 800, "settings material toggle switches to solid")
            clickStatus("btn-material")
            tryVerify(() => find("wallpaper") !== null, 800)
            clickStatus("btn-collapse-tabs")
            closeSettings()
            tryVerify(() => find("tab-label-v-main") !== null, 900, "collapse off shows every tab label")
        }

        function test_keyboardShortcutsTabsReorderAndPin() {
            click("tab-v-main")
            // Cmd+. / Cmd+, switch active tab in the focused pane.
            keyClick(Qt.Key_Period, Qt.MetaModifier)
            tryVerify(() => find("tab-label-v-notes") !== null, 1000, "Cmd+. switches to next tab")
            keyClick(Qt.Key_Comma, Qt.MetaModifier)
            tryVerify(() => find("tab-label-v-main") !== null, 1000, "Cmd+, switches to previous tab")

            // Alt+. / Alt+, swap the active tab with its neighbour.
            keyClick(Qt.Key_Period, Qt.AltModifier)
            tryVerify(() => tabOrderIn("p-main").join(",") === "v-notes,v-main", 1000, "Alt+. reorders active tab right: " + tabOrderIn("p-main").join(","))
            keyClick(Qt.Key_Comma, Qt.AltModifier)
            tryVerify(() => tabOrderIn("p-main").join(",") === "v-main,v-notes", 1000, "Alt+, reorders active tab left")

            // Cmd+/ toggles the pin dialog.
            keyClick(Qt.Key_Slash, Qt.MetaModifier)
            tryVerify(() => find("pin-chassis") !== null, 1000, "Cmd+/ opens the pin dialog")
            keyClick(Qt.Key_Slash, Qt.MetaModifier)
            tryVerify(() => find("pin-chassis") === null, 1000, "Cmd+/ closes the pin dialog")
        }

        function test_groupedTabsCreateNestedLayoutAndClose() {
            click("pane-menu-p-main")
            tryVerify(() => find("pane-menu-new-group") !== null, 800, "pane menu offers New Group Tab")
            click("pane-menu-new-group")
            tryVerify(() => firstPrefix("group-content-") !== null, 1200, "group content mounts in active tab")
            tryVerify(() => countPrefix("group-tabbar-") === 2, 1000, "group creates two nested panes")
            tryVerify(() => countPrefix("group-view-") === 2, 1000, "nested view hosts mounted")
            compare(find("pane-well-p-main"), null, "outer well is transparent behind active group")

            // Nested pane + adds a tab, mounted in the nested view layer.
            const addBtn = firstPrefix("group-add-")
            verify(addBtn !== null, "nested add-tab button exists")
            mouseClick(addBtn, addBtn.width / 2, addBtn.height / 2)
            tryVerify(() => countPrefix("group-tab-") >= 3, 1200, "nested tab added")
            tryVerify(() => countPrefix("group-view-") >= 3, 1200, "nested tab view mounted")

            // Closing the outer Group tab unmounts the nested layout.
            const groupClose = firstPrefix("tab-close-g-")
            verify(groupClose !== null, "outer group tab has close button")
            mouseClick(groupClose, groupClose.width / 2, groupClose.height / 2)
            tryVerify(() => firstPrefix("group-content-") === null, 1500, "closing group tab unmounts nested layout")
        }

        function test_deskSwitcherPerDeskLayoutsAndPinPersists() {
            verify(find("ws-btn-1") !== null && find("ws-btn-5") !== null, "five desk buttons in status bar")
            compare(find("tab-count").text, "4 tabs")

            click("ws-btn-2")
            tryVerify(() => find("pane-count").text === "2 panes", 1000, "desk 2 shows its own two-pane layout")
            verify(find("tab-d2-scratch") !== null, "desk 2 tab mounted")
            compare(find("tab-v-main"), null)

            click("ws-btn-1")
            tryVerify(() => find("pane-count").text === "3 panes", 1000, "desk 1 layout restored")
            verify(find("tab-v-main") !== null, "desk 1 tab restored")

            // Pin overlay persists while switching desks.
            clickStatus("btn-pin-toggle")
            closeSettings()
            tryVerify(() => find("pin-chassis") !== null, 1000, "pin modal open")
            click("ws-btn-2")
            tryVerify(() => find("tab-d2-scratch") !== null, 1000, "desk switched under open pin overlay")
            verify(find("pin-chassis") !== null, "pin overlay persists across desk switch")
            clickStatus("btn-pin-toggle")
            closeSettings()
            tryVerify(() => find("pin-chassis") === null, 1000, "pin modal closed")
            click("ws-btn-1")
            tryVerify(() => find("tab-v-main") !== null, 1000, "back on desk 1")
        }

        function test_ungroupTabsSplitsMultiTabPane() {
            click("pane-menu-p-main")
            tryVerify(() => find("pane-menu-ungroup") !== null, 800, "multi-tab pane menu offers Ungroup Tabs")
            click("pane-menu-ungroup")
            tryVerify(() => find("pane-count").text === "4 panes", 1500, "ungroup splits p-main into two panes")
            wait(360)
            compare(find("tab-count").text, "4 tabs")
            verify(find("tab-v-main") !== null && find("tab-v-notes") !== null, "both tabs remain mounted in their own panes")
        }

        function test_crossBoundaryTabDragIntoAndOutOfGroup() {
            // Create a group in p-main (active Group tab with two nested panes).
            click("pane-menu-p-main")
            tryVerify(() => find("pane-menu-new-group") !== null, 800)
            click("pane-menu-new-group")
            tryVerify(() => countPrefix("group-tabbar-") === 2, 1200, "group mounted")

            // Drag Preview (v-top) from outer p-top into the first nested pane center.
            const dragTab = find("tab-v-top")
            verify(dragTab !== null, "outer v-top tab exists")
            const targetPane = firstPrefix("group-pane-gp-")
            verify(targetPane !== null, "nested pane exists")
            const start = dragTab.mapToItem(stage, dragTab.width / 2, dragTab.height / 2)
            const dest = targetPane.mapToItem(stage, targetPane.width / 2, targetPane.height / 2 + 20)
            mousePress(dragTab, dragTab.width / 2, dragTab.height / 2)
            mouseMove(stage, dest.x, dest.y)
            wait(60)
            verify(find("drop-ghost") !== null, "drop ghost visible over nested pane")
            mouseRelease(stage, dest.x, dest.y)
            tryVerify(() => find("group-tab-v-top") !== null, 1500, "v-top moved into nested group pane")
            tryVerify(() => find("pane-p-top") === null, 1500, "emptied outer source pane removed")
            verify(find("tab-v-top") === null, "v-top no longer an outer tab")
            tryVerify(() => countPrefix("group-view-") >= 3, 1200, "nested view host mounted for v-top")
            wait(420)

            // Drag the nested v-top tab back out into outer p-bot's body center (merge as a tab).
            const nestedTab = find("group-tab-v-top")
            verify(nestedTab !== null, "nested v-top tab exists")
            const bot = find("pane-p-bot")
            verify(bot !== null, "outer p-bot exists")
            const botDest = bot.mapToItem(stage, bot.width / 2, bot.height / 2 + 30)
            mousePress(nestedTab, nestedTab.width / 2, nestedTab.height / 2)
            mouseMove(stage, botDest.x, botDest.y)
            wait(60)
            verify(find("drop-ghost") !== null, "drop ghost visible over outer pane")
            mouseRelease(stage, botDest.x, botDest.y)
            tryVerify(() => find("group-tab-v-top") === null, 1500, "v-top left nested group")
            tryVerify(() => tabOrderIn("p-bot").indexOf("v-top") !== -1, 1500, "v-top landed in outer p-bot: " + tabOrderIn("p-bot").join(","))
        }

        function test_pinOverlayModalDockPinAndUnpin() {
            // Open the modal pin overlay from the status bar.
            clickStatus("btn-pin-toggle")
            closeSettings()
            tryVerify(() => find("pin-chassis") !== null, 1000, "pin modal opens")
            verify(find("pane-p-pin") !== null, "pin chassis hosts its own layout stage")
            verify(find("tab-v-pin-note") !== null, "pinned note tab mounted")
            verify(find("pin-scrim").enabled, "modal scrim blocks the workspace")

            const chassis = find("pin-chassis")
            const ws = find("workspace-card")
            verify(chassis.width > ws.width * 0.7 && chassis.width < ws.width * 0.8, "modal chassis is 75% wide: " + chassis.width)

            // Clicking the scrim dismisses the modal.
            mouseClick(find("pin-scrim"), 6, 6)
            tryVerify(() => find("pin-chassis") === null, 1000, "scrim click closes modal")

            // Pin the active workspace tab (v-main) from p-main's header button.
            click("pane-pin-p-main")
            tryVerify(() => find("pin-chassis") !== null, 1000, "pinning opens the overlay")
            tryVerify(() => find("tab-v-main") !== null, 1000, "pinned tab mounted in pin overlay")
            tryVerify(() => find("tab-count").text === "3 tabs", 1000, "pinned tab left the workspace")

            // Morph modal -> dock; workspace reflows around the pinned dock.
            const topWidthBefore = find("pane-p-top").width
            click("pane-dock-p-pin")
            tryVerify(() => find("pin-resizer-left") !== null, 800, "dock resize handle appears")
            tryVerify(() => find("pin-scrim").opacity < 0.1, 1200, "scrim hidden in dock mode")
            tryVerify(() => find("pin-chassis").width < 500, 1200, "chassis morphs to dock width")
            tryVerify(() => find("pane-p-top").width < topWidthBefore - 100, 1500, "workspace panes shrunk beside dock")

            // Unpin the active pinned tab back into the focused workspace pane.
            click("pane-unpin-p-pin")
            tryVerify(() => find("tab-count").text === "4 tabs", 1500, "unpinned tab returns to workspace")
            verify(find("pin-chassis") !== null, "dock remains open while pinned tabs remain")

            // Closing the last pinned tab closes the overlay.
            click("tab-close-v-pin-note")
            tryVerify(() => find("tab-close-v-pin-note") === null || find("pin-chassis") === null, 1200)
            tryVerify(() => find("pin-chassis") === null, 1200, "empty pin overlay closes")
        }

        function test_tabOverflowCountersAndScroll() {
            // Push p-main well past its tab viewport with collapsed inactive 28px cards.
            const add = find("tab-add-p-main")
            verify(add !== null)
            for (let i = 0; i < 20; i++) {
                mouseClick(add, add.width / 2, add.height / 2)
                wait(20)
            }
            wait(450)
            const vp = find("tabviewport-p-main")
            const strip = find("tabs-p-main")
            const stripScroll = () => vp.mapToItem(stage, 0, 0).x - strip.mapToItem(stage, 0, 0).x
            tryVerify(() => strip.width > vp.width + 20, 1500, "tab strip overflows its viewport")
            tryVerify(() => find("tab-scroll-left-p-main").opacity > 0.9, 1500, "left counter appears after reveal-active scroll")
            const left = find("tab-scroll-left-p-main")
            verify(left.enabled, "left counter accepts clicks")
            const scrollBefore = stripScroll()
            verify(scrollBefore > 1, "active last tab scrolled into view: " + scrollBefore)

            // Counter click scrolls by the exact next-clipped-tab delta (left).
            mouseClick(left, left.width / 2, left.height / 2)
            wait(350)
            tryVerify(() => find("tab-scroll-right-p-main").opacity > 0.9 && find("tab-scroll-right-p-main").enabled, 1200, "right counter appears after scrolling left")
            const scrollAfterLeft = stripScroll()
            verify(scrollAfterLeft < scrollBefore - 1, "left counter moved strip left: " + scrollAfterLeft + " vs " + scrollBefore)

            // Right counter scrolls forward again.
            wait(60)
            const right = find("tab-scroll-right-p-main")
            mouseClick(right, right.width / 2, right.height / 2)
            tryVerify(() => stripScroll() > scrollAfterLeft + 1, 1200, "right counter moved strip right: " + stripScroll() + " vs " + scrollAfterLeft)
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
            click("btn-settings")
            tryVerify(() => find("btn-split-root") !== null, 800, "split root in settings dropdown")
            const splitBtn = find("btn-split-root")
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

        function test_workspaceSwitchersCollapseLikeTabs() {
            // Default collapse-inactive on: active desk keeps its label, inactive desks collapse to 28px icon cards.
            const activeWs = find("ws-btn-1")
            const inactiveWs = find("ws-btn-2")
            verify(activeWs.width > 28, "active workspace shows its label: " + activeWs.width)
            compare(inactiveWs.width, 28)

            clickStatus("btn-collapse-tabs")
            closeSettings()
            tryVerify(() => find("ws-btn-2").width > 28, 900, "collapse off restores workspace labels")
            tryVerify(() => find("ws-btn-1").width > 28, 900)
        }

        function test_m1MountPreservedAcrossGroupBoundary() {
            // Type into v-top (in outer p-top) and remember its mount counter.
            const ti = findTextInput(find("input-v-top"))
            verify(ti !== null, "TextInput in input-v-top not found")
            ti.forceActiveFocus()
            wait(20)
            keyClick("o")
            keyClick("k")
            tryVerify(() => find("echo-v-top").text === "ok", 1000)
            compare(find("mount-v-top").text, "m:1")

            // Create a group in p-main, then drag v-top from outer p-top into a nested pane.
            click("pane-menu-p-main")
            tryVerify(() => find("pane-menu-new-group") !== null, 800)
            click("pane-menu-new-group")
            tryVerify(() => countPrefix("group-tabbar-") === 2, 1200, "group mounted")

            const dragTab = find("tab-v-top")
            verify(dragTab !== null, "outer v-top tab exists")
            const targetPane = firstPrefix("group-pane-gp-")
            verify(targetPane !== null, "nested pane exists")
            const dest = targetPane.mapToItem(stage, targetPane.width / 2, targetPane.height / 2 + 20)
            mousePress(dragTab, dragTab.width / 2, dragTab.height / 2)
            mouseMove(stage, dest.x, dest.y)
            wait(60)
            mouseRelease(stage, dest.x, dest.y)
            tryVerify(() => find("group-tab-v-top") !== null, 1500, "v-top moved into nested group pane")
            verify(find("group-view-v-top") !== null, "nested view host mounted for v-top")
            wait(420)
            tryVerify(() => find("pane-p-top") === null, 1500, "emptied outer source pane removed")
            // m:1 + input survived the outer → group move (same ViewCard instance reparented).
            compare(find("mount-v-top").text, "m:1")
            compare(find("echo-v-top").text, "ok")

            // Drag the same nested tab back out to p-bot: m:1 still holds in both directions.
            const nestedTab = find("group-tab-v-top")
            verify(nestedTab !== null, "nested v-top tab exists")
            const bot = find("pane-p-bot")
            verify(bot !== null, "outer p-bot exists")
            const botDest = bot.mapToItem(stage, bot.width / 2, bot.height / 2 + 30)
            mousePress(nestedTab, nestedTab.width / 2, nestedTab.height / 2)
            mouseMove(stage, botDest.x, botDest.y)
            wait(60)
            mouseRelease(stage, botDest.x, botDest.y)
            tryVerify(() => tabOrderIn("p-bot").indexOf("v-top") !== -1, 1500, "v-top landed in outer p-bot")
            compare(find("mount-v-top").text, "m:1")
            compare(find("echo-v-top").text, "ok")
        }

        function test_deeplyNestedGroupsRenderInteractAndCleanUp() {
            // Outer group in p-main.
            click("pane-menu-p-main")
            tryVerify(() => find("pane-menu-new-group") !== null, 800)
            click("pane-menu-new-group")
            tryVerify(() => countPrefix("group-content-") === 1, 1200, "outer group mounted")
            compare(countPrefix("group-pane-gp-"), 2)

            // Create a second group inside the first nested pane via its ⋯ menu (rendered through portal).
            const nestedMenuBtn = firstPrefix("group-menu-gp-")
            verify(nestedMenuBtn !== null, "nested pane menu button exists")
            mouseClick(nestedMenuBtn, nestedMenuBtn.width / 2, nestedMenuBtn.height / 2)
            tryVerify(() => find("group-pane-menu") !== null, 1000, "nested pane menu opens in portal")
            click("group-menu-new-group")
            tryVerify(() => countPrefix("group-content-") === 2, 1500, "nested group mounted recursively")
            tryVerify(() => countPrefix("group-pane-gp-") >= 4, 1200, "deep panes rendered")
            tryVerify(() => countPrefix("group-view-") >= 4, 1200, "leaf views flattened for all depths")

            // The nested group's own pane menu can add a tab through the portal at depth 2.
            const deepMenuBtn = lastShownPrefix("group-menu-gp-")
            verify(deepMenuBtn !== null, "deep pane menu button exists")
            mouseClick(deepMenuBtn, deepMenuBtn.width / 2, deepMenuBtn.height / 2)
            tryVerify(() => find("group-menu-new-tab") !== null, 1000)
            click("group-menu-new-tab")
            tryVerify(() => find("group-pane-menu") === null, 800, "deep pane menu closes")

            // Split a deeply nested leaf view using its H button → handled inside its immediate group layout.
            const deepView = firstShownPrefix("group-view-v-")
            verify(deepView !== null, "deep nested leaf view is visible")
            const deepViewId = deepView.objectName.slice("group-view-".length)
            const beforePanes = countPrefix("group-pane-")
            click("split-h-" + deepViewId)
            tryVerify(() => countPrefix("group-pane-") === beforePanes + 2, 1500, "nested split added a pane + well")
            compare(find("mount-" + deepViewId).text, "m:1")

            // Closing the outer-group pane that hosts the inner group prunes the nested group subtree.
            const innerGroupContent = lastShownPrefix("group-content-")
            verify(innerGroupContent !== null, "inner group content exists")
            const innerGroupId = innerGroupContent.objectName.slice("group-content-".length)
            const hostMenuBtn = firstShownPrefix("group-menu-gp-")
            verify(hostMenuBtn !== null)
            mouseClick(hostMenuBtn, hostMenuBtn.width / 2, hostMenuBtn.height / 2)
            tryVerify(() => find("group-menu-close") !== null, 1000)
            click("group-menu-close")
            tryVerify(() => countPrefix("group-content-") === 1, 1500, "closing host pane pruned nested group")
            verify(find("group-content-" + innerGroupId) === null, "inner group content unmounted")
        }
    }
}
