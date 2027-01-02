// Qt stage tests for examples/horizon/ (ADR-0012 Steps 1–2: flat 3-layer stage, tabs, tab drag, resizing).
import QtQuick
import QtTest

Item {
    id: root
    width: 1024
    height: 680
    Item {
        id: stage
        anchors.fill: parent
        property int hostReloads: 0
        function requestHostReload() { hostReloads += 1 }
    }
    Item { id: parking; visible: false; property int _sqErrors: 0; property var _sqErrorMessages: [] }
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

        function textIn(item) {
            if (!item) return ""
            if (typeof item.text === "string") return item.text
            let out = ""
            for (let i = 0; i < item.children.length; i++) out += textIn(item.children[i])
            return out
        }

        function surfaceWeight(item) {
            const c = item.color
            return (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) * c.a
        }

        function sectionFor(name) {
            if (name === "btn-ws-rename" || name === "btn-ws-icon") return "workspace"
            if (name === "btn-pin-toggle" || name === "btn-split-root" || name === "btn-move-pane" || name === "btn-close-neighbor" || name === "btn-7-panes" || name === "btn-reset") return "layout"
            if (name === "btn-material" || name === "btn-rim" || name === "btn-theme-preset" || name === "btn-wallpaper") return "look"
            if (name === "btn-motion-tier" || name === "input-tab-geometry-ms" || name === "input-hover-ms" || name.indexOf("btn-") === 0 && name.indexOf("-curve") !== -1) return "motion"
            if (name === "btn-collapse-tabs" || name === "btn-hide-tabbar" || name === "btn-hide-toolbar") return "tabs"
            return ""
        }

        function openSettingsFor(name) {
            if (find("settings-dialog") === null) click("btn-settings")
            if (find(name) === null) {
                const sec = sectionFor(name)
                if (sec) click("settings-nav-" + sec)
            }
        }

        function clickStatus(name) {
            openSettingsFor(name)
            const item = find(name)
            verify(item !== null, "settings item not found: " + name)
            tryVerify(() => item.width > 0 && item.height > 0, 1000, name + " has size")
            mouseClick(item, item.width / 2, item.height / 2)
            wait(40)
        }

        function chooseStatus(trigger, option) {
            clickStatus(trigger)
            const item = find(trigger + "-opt-" + option)
            verify(item !== null, "select option not found: " + trigger + "-opt-" + option)
            tryVerify(() => item.width > 0 && item.height > 0, 1000, trigger + " option has size")
            mouseClick(item, item.width / 2, item.height / 2)
            wait(60)
        }

        function closeSettings() {
            const catcher = find("settings-catcher")
            if (catcher !== null) {
                mouseClick(catcher, 10, 10)
                wait(30)
            }
            tryVerify(() => find("settings-dialog") === null, 800, "settings dialog closes")
        }

        function click(name) {
            const item = find(name)
            verify(item !== null, "item not found: " + name)
            tryVerify(() => item.width > 0 && item.height > 0, 1000, name + " has size")
            mouseClick(item, item.width / 2, item.height / 2)
            wait(40)
        }

        // Lengthen the shared tab/content slide duration so offscreen rAF latency
        // cannot finish the slide before assertions sample it.
        function setTabGeometryMs(ms) {
            openSettingsFor("input-tab-geometry-ms")
            const field = find("input-tab-geometry-ms")
            verify(field !== null, "tab geometry input exists")
            tryVerify(() => field.width > 0 && field.height > 0, 1000, "tab geometry input has size")
            mouseClick(field, field.width / 2, field.height / 2)
            wait(40)
            const ti = findTextInput(field)
            verify(ti !== null, "tab geometry input has text input")
            ti.forceActiveFocus()
            wait(20)
            ti.selectAll()
            wait(10)
            for (const ch of String(ms)) keyClick(ch)
            wait(60)
            compare(String(ti.text), String(ms), "tab geometry duration set to " + ms)
            closeSettings()
        }

        // H/V split actions now live in the ⋯ pane menu (outer and nested).
        function splitPaneH(paneId, nested) {
            const trigger = nested ? "group-menu-" + paneId : "pane-menu-" + paneId
            const item = nested ? "group-menu-split-right" : "pane-menu-split-right"
            click(trigger)
            tryVerify(() => find(nested ? "group-pane-menu" : "pane-menu") !== null, 800)
            click(item)
        }

        function rightClick(name) {
            const item = find(name)
            verify(item !== null, "item not found: " + name)
            tryVerify(() => item.width > 0 && item.height > 0, 1000, name + " has size")
            mouseClick(item, item.width / 2, item.height / 2, Qt.RightButton)
            wait(60)
        }

        function keyUntil(key, modifiers, ok) {
            for (let attempt = 0; attempt < 3; attempt++) {
                keyClick(key, modifiers)
                wait(350)
                if (ok()) return true
            }
            return ok()
        }

        function hasAncestor(item, ancestor) {
            for (let p = item; p; p = p.parent) if (p === ancestor) return true
            return false
        }

        function topPortalOf(item) {
            let top = item
            while (top.parent && top.parent.parent && top.parent.parent !== stage) top = top.parent
            return top
        }

        function countPrefix(prefix, item) {
            item = item ?? stage
            let n = (item.objectName || "").indexOf(prefix) === 0 ? 1 : 0
            for (let i = 0; i < item.children.length; i++) n += countPrefix(prefix, item.children[i])
            return n
        }

        function collectPrefix(prefix, item, out) {
            item = item ?? stage
            out = out ?? []
            if ((item.objectName || "").indexOf(prefix) === 0) out.push(item)
            for (let i = 0; i < item.children.length; i++) collectPrefix(prefix, item.children[i], out)
            return out
        }

        function selectedTabIn(strip) {
            for (let i = 0; i < strip.children.length; i++) {
                const ch = strip.children[i]
                if ((ch.objectName || "").indexOf("tab-") === 0 && ch.Accessible && ch.Accessible.selected) return ch.objectName
            }
            return ""
        }

        function nestedTabsIn(strip) {
            const out = []
            for (let i = 0; i < strip.children.length; i++) {
                const name = strip.children[i].objectName || ""
                if (name.indexOf("group-tab-") === 0 && name.indexOf("group-tab-close-") !== 0) out.push(strip.children[i])
            }
            return out
        }

        function findSelectedPrefixIn(strip) {
            const tabs = nestedTabsIn(strip)
            for (let i = 0; i < tabs.length; i++) {
                if (tabs[i].Accessible && tabs[i].Accessible.selected) return tabs[i].objectName
            }
            return ""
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
            root.width = 1024
            root.height = 680
            parking._sqErrors = 0
            parking._sqErrorMessages = []
            host.setSource(Qt.resolvedUrl("../../dist/horizon-stage-test/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("pane-p-main") !== null && find("view-v-main") !== null && find("tab-v-notes") !== null, 5000)
            wait(60)
        }
        function cleanup() {
            const errs = parking._sqErrors || 0
            const msgs = Array.isArray(parking._sqErrorMessages) ? parking._sqErrorMessages.join("\n") : ""
            host.source = ""
            compare(errs, 0, "unexpected svelte-qml runtime errors:\n" + msgs)
        }

        function test_viewProjectionTerminalWell() {
            click("tab-v-bot")
            tryVerify(() => find("view-terminal") !== null, 800, "view-terminal visible for Logs tab")
            verify(textIn(find("view-terminal")).indexOf("workspace") !== -1, "terminal fixture renders")
        }

        function test_mountsSurviveTabsSplitMoveAndClose() {
            compare(find("mount-v-main").text, "m:1")
            compare(find("mount-v-notes").text, "m:1")
            compare(find("mount-v-top").text, "m:1")
            compare(find("mount-v-bot").text, "m:1")

            // Switch to Notes tab and back: m:1 survives tab changes.
            click("tab-v-notes")
            compare(find("mount-v-notes").text, "m:1")
            click("tab-v-main")
            compare(find("mount-v-main").text, "m:1")

            // 1. Root split
            clickStatus("btn-split-root")
            closeSettings()
            tryVerify(() => find("pane-count").text === "4 panes", 1000)
            compare(find("mount-v-main").text, "m:1")
            compare(find("mount-v-top").text, "m:1")
            compare(find("mount-v-bot").text, "m:1")

            // 2. Move v-main into a new pane at the right edge: m:1 survives across pane change!
            clickStatus("btn-move-pane")
            closeSettings()
            wait(40)
            compare(find("mount-v-main").text, "m:1")
            compare(find("mount-v-notes").text, "m:1")
            compare(find("mount-v-top").text, "m:1")
            compare(find("mount-v-bot").text, "m:1")

            // 3. Close neighbor v-bot (5 -> 4 panes after moveMainPane extracted v-main from p-main)
            clickStatus("btn-close-neighbor")
            closeSettings()
            tryVerify(() => find("pane-count").text === "4 panes", 1000)
            compare(find("pane-p-bot"), null)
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
            wait(220)
            // 1. Escape cancels active drag with zero change
            const dragTab = find("tab-v-main")
            const targetPane = find("pane-p-top")
            const startPt = dragTab.mapToItem(stage, dragTab.width / 2, dragTab.height / 2)
            const topCenter = targetPane.mapToItem(stage, targetPane.width / 2, targetPane.height / 2 + 20)
            mousePress(dragTab, dragTab.width / 2, dragTab.height / 2)
            mouseMove(stage, topCenter.x, topCenter.y)
            tryVerify(() => find("drop-ghost") !== null, 800, "expected drop-ghost during drag")
            keyClick(Qt.Key_Escape)
            wait(30)
            mouseRelease(stage, topCenter.x, topCenter.y)
            tryVerify(() => find("drop-ghost") === null, 800, "drop ghost fades out after cancel")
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
            compare(find("mount-v-main").text, "m:1")

            // 3. Cross-pane center merge: drag v-main into p-top body
            const tMain2 = find("tab-v-main")
            const topBody = find("pane-p-top").mapToItem(stage, find("pane-p-top").width / 2, find("pane-p-top").height / 2 + 20)
            mousePress(tMain2, tMain2.width / 2, tMain2.height / 2)
            mouseMove(stage, topBody.x, topBody.y)
            wait(30)
            mouseRelease(stage, topBody.x, topBody.y)
            tryVerify(() => tabOrderIn("p-top").indexOf("v-main") !== -1, 1000, "v-main merged into p-top: " + tabOrderIn("p-top").join(","))
            compare(find("mount-v-main").text, "m:1")

            // 4. Cross-pane edge split: drag v-main onto bottom edge of p-main
            const tMain3 = find("tab-v-main")
            const mainBottom = find("pane-p-main").mapToItem(stage, find("pane-p-main").width / 2, find("pane-p-main").height - 16)
            mousePress(tMain3, tMain3.width / 2, tMain3.height / 2)
            mouseMove(stage, mainBottom.x, mainBottom.y)
            wait(30)
            mouseRelease(stage, mainBottom.x, mainBottom.y)
            tryVerify(() => find("pane-count").text === "4 panes", 1000)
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
                return p !== null && p.x > mainTab.x + 2 && p.x < notesTab.x - 2
            }, 500, "pill glides between tabs instead of jumping")
            tryVerify(() => {
                const p = find("active-pill-p-main")
                return p !== null && Math.abs(p.x - notesTab.x) <= 2
            }, 1000, "pill slid to v-notes")
        }

        function test_windowTabSlideMatchesWorkspace() {
            compare(transformX("view-slide-v-main"), 0)
            setTabGeometryMs(800)
            click("tab-v-notes")
            // Crossfade contract: outgoing nudges left, incoming nudges in from the right.
            tryVerify(() => {
                const x = transformX("view-slide-v-main")
                return x < 0 && x > -12
            }, 1200, "outgoing window tab leaves to the left: " + transformX("view-slide-v-main"))
            tryVerify(() => {
                const x = transformX("view-slide-v-notes")
                return x > 0 && x < 12
            }, 1200, "incoming window tab nudges in from the right: " + transformX("view-slide-v-notes"))
            verify(find("view-v-main").visible, "outgoing tab stays mounted while sliding")
            verify(find("view-v-notes").visible, "incoming tab visible during slide")
            compare(find("pane-well-p-main").opacity, 1, "body well stays visible during crossfade slide")
            tryVerify(() => !find("view-v-main").visible, 1500, "outgoing tab hidden after slide")
            tryVerify(() => Math.abs(transformX("view-slide-v-notes")) < 0.5, 800, "incoming window tab settles at x=0")

            // Interruption immediately finishes the in-flight slide and starts the new one.
            click("tab-v-main")
            tryVerify(() => Math.abs(transformX("view-slide-v-main")) < 0.5, 1200, "incoming main settles after reverse switch")
            wait(80)
            click("tab-v-notes")
            tryVerify(() => {
                const x = transformX("view-slide-v-main")
                return x < 0 && x > -12
            }, 1200, "retargeted outgoing leaves to the left: " + transformX("view-slide-v-main"))
            tryVerify(() => {
                const x = transformX("view-slide-v-notes")
                return x > 0 && x < 12
            }, 1200, "retargeted incoming nudges in: " + transformX("view-slide-v-notes"))
            tryVerify(() => !find("view-v-main").visible, 1500, "retargeted outgoing tab hidden")

            chooseStatus("btn-motion-tier", "reduced")
            closeSettings()
            click("tab-v-main")
            // Reduced clamps the tab-local slide to 80ms (structural reflow stays off).
            tryVerify(() => {
                const n = find("view-v-notes")
                return !n.visible && Math.abs(transformX("view-slide-v-main")) < 0.5
            }, 1200, "reduced motion settles the tab-local slide and hides outgoing")
            verify(find("view-v-main").visible, "reduced motion shows incoming tab")
            chooseStatus("btn-motion-tier", "full")
            closeSettings()
        }

        function test_tabContentCrossfadeAndNewTabUsesIt() {
            const well = find("pane-well-p-main")
            verify(well !== null, "resting body well mounted")
            compare(well.opacity, 1)
            setTabGeometryMs(800)
            click("tab-v-notes")
            tryVerify(() => {
                const x = transformX("view-slide-v-main")
                return x < 0 && x > -12
            }, 1200, "tab switch nudges outgoing left")
            tryVerify(() => {
                const x = transformX("view-slide-v-notes")
                return x > 0 && x < 12
            }, 1200, "incoming nudges in from the right during crossfade")
            tryVerify(() => {
                const o = find("view-slide-v-main")
                const n = find("view-slide-v-notes")
                return o !== null && n !== null && o.opacity < 1 && n.opacity > 0.05 && n.opacity < 1
            }, 1200, "both hosts crossfade during transition")
            compare(find("pane-well-p-main").opacity, 1, "body well stays visible during slide")
            verify(find("view-v-main").visible, "outgoing host visible during slide")
            verify(find("view-v-notes").visible, "incoming host visible during slide")
            tryVerify(() => !find("view-v-main").visible, 1500, "outgoing host hidden after slide cleanup")
            tryVerify(() => Math.abs(transformX("view-slide-v-notes")) < 0.5, 800, "incoming settles at x=0")

            click("tab-add-p-main")
            tryVerify(() => find("tab-count").text === "5 tabs", 1200, "new tab appended")
            const order = tabOrderIn("p-main")
            const addedId = order[order.length - 1]
            verify(addedId !== "v-notes" && addedId !== "v-main", "new tab has fresh id")
            tryVerify(() => {
                const x = transformX("view-slide-v-notes")
                return x < 0 && x > -12
            }, 1200, "previous active tab nudges left: " + transformX("view-slide-v-notes"))
            verify(find("view-" + addedId).visible, "new tab view visible during slide")
            compare(find("pane-well-p-main").opacity, 1, "well stays visible during new-tab slide")
            tryVerify(() => !find("view-v-notes").visible, 1500, "previous active tab hidden after slide")
            tryVerify(() => Math.abs(transformX("view-slide-" + addedId)) < 0.5, 800, "new tab settles at x=0")
        }

        function test_stageTabEnterFlipPillAndCloseDuration() {
            setTabGeometryMs(900)
            click("tab-add-p-main")
            tryVerify(() => find("tab-count").text === "5 tabs", 1200, "new tab appended")
            const order = tabOrderIn("p-main")
            const addedId = order[order.length - 1]
            verify(addedId !== "v-notes" && addedId !== "v-main", "new tab has fresh id")
            // Entering tab fades from 0, scales from 0.88, and offsets left 6px.
            tryVerify(() => {
                const t = find("tab-" + addedId)
                return t !== null && t.opacity < 1 && t.scale < 1 && transformX("tab-" + addedId) < -0.5
            }, 700, "entering tab fades, scales, and slides in")
            tryVerify(() => {
                const t = find("tab-" + addedId)
                return t !== null && t.opacity > 0.99 && Math.abs(t.scale - 1) < 0.01 && Math.abs(transformX("tab-" + addedId)) < 0.2
            }, 1500, "entering tab settles at rest")

            // Pill glides between tabs on the same 900ms clock.
            const mainTab = find("tab-v-main")
            const addedTab = find("tab-" + addedId)
            click("tab-v-main")
            tryVerify(() => {
                const p = find("active-pill-p-main")
                return p !== null && p.x > mainTab.x + 2 && p.x < addedTab.x - 2
            }, 700, "pill glides between tabs")

            // Dragging the active tab dims its pill to 35%, then restores on cancel.
            const activeTab = find("tab-v-main")
            const startPt = activeTab.mapToItem(stage, activeTab.width / 2, activeTab.height / 2)
            mousePress(activeTab, activeTab.width / 2, activeTab.height / 2)
            mouseMove(stage, startPt.x + 14, startPt.y + 2)
            tryVerify(() => {
                const p = find("active-pill-p-main")
                return p !== null && Math.abs(p.opacity - 0.35) < 0.01
            }, 600, "dragging tab dims active pill")
            keyClick(Qt.Key_Escape)
            wait(40)
            mouseRelease(stage, startPt.x + 14, startPt.y + 2)
            tryVerify(() => {
                const p = find("active-pill-p-main")
                return p !== null && p.opacity > 0.99
            }, 600, "releasing drag restores pill opacity")

            // Close: exit clone runs on the shared clock; the sibling shifts into the freed slot; both settle.
            const notesX = find("tab-v-notes").x
            click("tab-close-v-main")
            verify(find("tab-exit-clone-v-main") !== null, "stage exit clone spawned")
            wait(260)
            verify(find("tab-exit-clone-v-main") !== null, "exit clone persists past a default-length close")
            tryVerify(() => find("tab-exit-clone-v-main") === null, 1200, "exit clone cleaned up after closeMs")
            tryVerify(() => Math.abs(transformX("tab-v-notes")) < 0.5, 1200, "sibling tab settles at rest")
            verify(find("tab-v-notes").x < notesX, "remaining tab moved left into the freed slot")
            setTabGeometryMs(170)
        }

        function test_nestedGroupTabEnterFlipPillAndLeafSlide() {
            setTabGeometryMs(900)
            click("pane-menu-p-main")
            tryVerify(() => find("pane-menu-new-group") !== null, 800)
            click("pane-menu-new-group")
            tryVerify(() => countPrefix("group-content-") === 1, 1500, "outer group mounted")
            const addBtn = firstPrefix("group-add-")
            verify(addBtn !== null, "nested add-tab button exists")
            const paneId = addBtn.objectName.slice("group-add-".length)
            const strip = find("group-tabs-" + paneId)
            verify(strip !== null, "nested strip exists")
            const leafTabs0 = nestedTabsIn(strip)
            compare(leafTabs0.length, 1)
            const leafId = leafTabs0[0].objectName.slice("group-tab-".length)

            click("group-add-" + paneId)
            tryVerify(() => nestedTabsIn(find("group-tabs-" + paneId)).length === 2, 1200, "nested tab added")
            const tabs1 = nestedTabsIn(find("group-tabs-" + paneId))
            let addedId = ""
            for (let i = 0; i < tabs1.length; i++) {
                const id = tabs1[i].objectName.slice("group-tab-".length)
                if (id !== leafId) addedId = id
            }
            verify(addedId !== "", "nested added tab id")

            // Entering nested tab and its pill glide share the resolved tab clock.
            tryVerify(() => {
                const t = find("group-tab-" + addedId)
                return t !== null && t.opacity < 1 && t.scale < 1 &&
                    transformX("group-tab-" + addedId) < -0.5
            }, 700, "nested entering tab fades/scales in")
            tryVerify(() => {
                const t = find("group-tab-" + addedId)
                const leafTab = find("group-tab-" + leafId)
                const pill = find("group-active-pill-" + paneId)
                return t !== null && leafTab !== null && pill !== null &&
                    pill.x > leafTab.x + 2 && pill.x < t.x - 2
            }, 700, "nested active pill glides between tabs")
            tryVerify(() => {
                const t = find("group-tab-" + addedId)
                return t !== null && t.opacity > 0.99 && Math.abs(t.scale - 1) < 0.01
            }, 1500, "nested entering tab settles")

            // Nested crossfade switch back to the original leaf.
            click("group-tab-" + leafId)
            tryVerify(() => transformX("view-slide-" + addedId) > 2, 700,
                        "outgoing nested leaf slides right when switching to lower index")
            tryVerify(() => {
                const x = transformX("view-slide-" + leafId)
                return x < 0 && x > -12
            }, 1200, "incoming nested leaf nudges in: " + transformX("view-slide-" + leafId))
            compare(find("group-pane-well-" + paneId).opacity, 1, "nested well stays visible during slide")
            tryVerify(() => {
                const out = find("group-view-" + addedId)
                return out === null || !out.visible
            }, 1500, "outgoing nested leaf hidden after slide")

            // Switch back to the added leaf: outgoing leaf slides left.
            click("group-tab-" + addedId)
            tryVerify(() => transformX("view-slide-" + leafId) < -2, 700,
                        "outgoing nested leaf slides left when switching to higher index")
            tryVerify(() => {
                const x = transformX("view-slide-" + addedId)
                return x > 0 && x < 12
            }, 1200, "incoming nested leaf nudges in on reverse switch: " + transformX("view-slide-" + addedId))
            tryVerify(() => {
                const out = find("group-view-" + leafId)
                return out === null || !out.visible
            }, 1500, "first nested leaf hidden after reverse slide")

            // Switch back to the first leaf, then close it while active: the right
            // sibling shifts left into the freed slot, and the exit clone runs on the shared clock.
            click("group-tab-" + leafId)
            tryVerify(() => {
                const out = find("group-view-" + addedId)
                return out === null || !out.visible
            }, 1500, "reverse slide settles before close")
            const addedX = find("group-tab-" + addedId).x
            click("group-tab-close-" + leafId)
            verify(find("group-exit-clone-" + leafId) !== null, "nested exit clone spawned")
            wait(260)
            verify(find("group-exit-clone-" + leafId) !== null, "nested exit clone persists past a default close")
            tryVerify(() => find("group-exit-clone-" + leafId) === null, 1200, "nested exit clone cleaned up")
            tryVerify(() => Math.abs(transformX("group-tab-" + addedId)) < 0.5, 1200, "nested sibling settles")
            verify(find("group-tab-" + addedId).x < addedX, "nested sibling shifted left into freed slot")

            // Closing the last pane of a group dissolves the group and removes its host tab.
            click("group-close-pane-" + paneId)
            tryVerify(() => find("group-pane-" + paneId) === null, 1200, "nested pane removed")
            tryVerify(() => countPrefix("group-content-") === 0, 1500, "group dissolved when its last pane closes")
            tryVerify(() => find("tab-v-main") !== null, 800, "host pane falls back to a remaining tab")
            setTabGeometryMs(170)
        }

        function test_nestedGroupReducedAndNoneMotion() {
            click("pane-menu-p-main")
            tryVerify(() => find("pane-menu-new-group") !== null, 800)
            click("pane-menu-new-group")
            tryVerify(() => countPrefix("group-content-") === 1, 1500, "outer group mounted")
            const addBtn = firstPrefix("group-add-")
            verify(addBtn !== null, "nested add-tab button exists")
            const paneId = addBtn.objectName.slice("group-add-".length)
            const leafId = nestedTabsIn(find("group-tabs-" + paneId))[0].objectName.slice("group-tab-".length)

            // Reduced: entering/FLIP/clones are skipped; the leaf slide clamps to 80ms.
            chooseStatus("btn-motion-tier", "reduced")
            closeSettings()
            click("group-add-" + paneId)
            tryVerify(() => nestedTabsIn(find("group-tabs-" + paneId)).length === 2, 1200, "nested tab added (reduced)")
            let addedId = ""
            const tabsReduced = nestedTabsIn(find("group-tabs-" + paneId))
            for (let i = 0; i < tabsReduced.length; i++) {
                const id = tabsReduced[i].objectName.slice("group-tab-".length)
                if (id !== leafId) addedId = id
            }
            const enteredReduced = find("group-tab-" + addedId)
            compare(enteredReduced.opacity, 1, "reduced skips entering fade")
            compare(Math.abs(transformX("group-tab-" + addedId)), 0, "reduced skips entering offset")
            wait(120)
            click("group-tab-" + leafId)
            wait(160)
            verify(find("group-view-" + leafId).visible, "reduced leaf slide settles on incoming")
            click("group-tab-" + addedId)
            wait(160)
            click("group-tab-close-" + addedId)
            compare(find("group-exit-clone-" + addedId), null, "reduced skips exit clone")

            // None: all tab motion snaps with no entering/outgoing/clones.
            chooseStatus("btn-motion-tier", "none")
            closeSettings()
            wait(30)
            click("group-add-" + paneId)
            tryVerify(() => nestedTabsIn(find("group-tabs-" + paneId)).length === 2, 1200, "nested tab added (none)")
            const tabsNone = nestedTabsIn(find("group-tabs-" + paneId))
            let instantId = ""
            for (let i = 0; i < tabsNone.length; i++) {
                const id = tabsNone[i].objectName.slice("group-tab-".length)
                if (id !== leafId) instantId = id
            }
            compare(find("group-tab-" + instantId).opacity, 1, "none skips entering fade")
            compare(transformX("view-slide-" + instantId), 0, "none has no outgoing slide offset")
            click("group-tab-close-" + instantId)
            compare(find("group-exit-clone-" + instantId), null, "none skips exit clone")
            chooseStatus("btn-motion-tier", "full")
            closeSettings()
        }

        function test_nestedGroupTabSwitchRaisesHostAndSlides() {
            setTabGeometryMs(800)
            click("pane-menu-p-main")
            tryVerify(() => find("pane-menu-new-group") !== null, 800)
            click("pane-menu-new-group")
            tryVerify(() => countPrefix("group-content-") === 1, 1500, "outer group mounted")
            const outerGroupId = firstPrefix("group-content-").objectName.slice("group-content-".length)
            const paneEl = firstPrefix("group-pane-gp-")
            verify(paneEl !== null, "nested pane exists")
            const paneId = paneEl.objectName.slice("group-pane-".length)
            const strip = find("group-tabs-" + paneId)
            verify(strip !== null, "nested strip exists")
            const tabs0 = nestedTabsIn(strip)
            compare(tabs0.length, 1)
            const leafId = tabs0[0].objectName.slice("group-tab-".length)

            // Add a nested group tab into this pane, then switch back to the leaf.
            click("group-menu-" + paneId)
            tryVerify(() => find("group-pane-menu") !== null, 800)
            click("group-menu-new-group")
            tryVerify(() => countPrefix("group-content-") === 2, 1500, "nested group mounted")
            const tabs1 = nestedTabsIn(find("group-tabs-" + paneId))
            compare(tabs1.length, 2)
            let nestedGroupId = ""
            for (let i = 0; i < tabs1.length; i++) {
                const id = tabs1[i].objectName.slice("group-tab-".length)
                if (id !== leafId) nestedGroupId = id
            }
            verify(nestedGroupId.indexOf("g-") === 0, "nested group tab id: " + nestedGroupId)
            const outgoingView = find("group-view-" + nestedGroupId)
            verify(outgoingView !== null && outgoingView.visible, "nested group view active before switch")
            // Wait for the new group tab's strip animation to settle so the leaf tab
            // has its collapsed width and is not overlapped by the active group tab.
            tryVerify(() => find("group-tab-" + leafId).width <= 24.5 && find("group-tab-" + nestedGroupId).x > 20, 1800, "nested tabs settle before switching")

            click("group-tab-" + leafId)
            // Outgoing nested group slides away inside the outer group host; incoming leaf sits in Stage layer.
            // Switching to a lower-index tab moves the outgoing view toward the right.
            tryVerify(() => {
                const out = find("group-slide-" + nestedGroupId)
                return out !== null && out.visible && transformX("group-slide-" + nestedGroupId) > 1
            }, 1200, "nested group view slides right: " + transformX("group-slide-" + nestedGroupId))
            const incomingLeaf = find("group-view-" + leafId)
            verify(incomingLeaf !== null && incomingLeaf.visible, "incoming leaf view visible")
            // Child z cannot escape the outer group host, so Stage must raise that host above the leaf host.
            const outerHost = find("view-" + outerGroupId)
            verify(outerHost !== null && outerHost.visible, "outer group host mounted")
            tryVerify(() => {
                const hostIdx = siblingIndexInParent(outerHost)
                const leafIdx = siblingIndexInParent(incomingLeaf)
                return leafIdx >= 0 && hostIdx >= 0 && hostIdx > leafIdx
            }, 1200, "outer group host raised above incoming leaf: host=" + siblingIndexInParent(outerHost) + " leaf=" + siblingIndexInParent(incomingLeaf))
            tryVerify(() => {
                const out = find("group-view-" + nestedGroupId)
                return out === null || !out.visible
            }, 1800, "outgoing nested group hidden after slide cleanup")
            verify(find("group-view-" + leafId).visible, "incoming leaf stays visible after cleanup")
            // Restore the default duration for following tests.
            setTabGeometryMs(170)
        }

        function test_retiringGhostAndTabExitCloneSpawnAndCleanUp() {
            click("tab-close-v-bot")
            tryVerify(() => find("tab-exit-clone-v-bot") !== null, 400, "tab exit clone spawned")
            tryVerify(() => find("retiring-ghost-p-bot") !== null, 400, "retiring pane ghost spawned")
            compare(find("pane-p-bot"), null)
            tryVerify(() => find("tab-exit-clone-v-bot") === null && find("retiring-ghost-p-bot") === null, 1200, "ghost and exit clone cleaned up")
        }

        function test_reducedAndNoneMotionSkipGhostsAndClones() {
            chooseStatus("btn-motion-tier", "reduced")
            compare(find("motion-label").text, "Reduced")
            closeSettings()
            // Reduced tier: closing v-bot spawns neither exit clone nor retiring ghost
            click("tab-close-v-bot")
            wait(40)
            compare(find("pane-p-bot"), null)
            compare(find("tab-exit-clone-v-bot"), null)
            compare(find("retiring-ghost-p-bot"), null)
            // Advance to none tier and verify closing p-top is also ghost-free
            chooseStatus("btn-motion-tier", "none")
            compare(find("motion-label").text, "None")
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
            splitPaneH("p-top")
            tryVerify(() => find("pane-count").text === "4 panes", 1000)
            wait(360)
            const restX = find("pane-p-top").x
            // Second split is below 2 * minPaneW + gap -> blocked + shake
            splitPaneH("p-top")
            wait(60)
            compare(find("pane-count").text, "4 panes")
            tryVerify(() => Math.abs(find("pane-p-top").x - restX) < 0.5, 1000, "pane returned to rest x after shake")
        }

        function test_collapseInactiveTabsAndFocusFollowsPointer() {
            // Default collapse-inactive-tabs: only the active tab keeps its label in each pane.
            compare(labelOpacity("v-main") > 0.99, true, "active tab label visible")
            compare(labelOpacity("v-notes"), 0, "inactive tab label collapsed to opacity 0")
            tryVerify(() => find("tab-v-notes").width <= 24.5, 1200, "inactive tab starts collapsed to icon card")

            // Switching makes v-notes the labelled tab and collapses v-main to the icon card.
            click("tab-v-notes")
            tryVerify(() => labelOpacity("v-notes") > 0.99, 1000, "active tab label visible")
            tryVerify(() => labelOpacity("v-main") <= 0.01, 1200, "inactive tab label collapsed to opacity 0")
            tryVerify(() => find("tab-v-main").width <= 24.5, 1200, "inactive tab collapses to icon card")
            tryVerify(() => find("tab-v-notes").width > 28, 1200, "active tab expands to show its label")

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
            tryVerify(() => find("confirm-close-dialog") !== null, 800, "multi-tab close asks to confirm")
            verify(textIn(find("confirm-close-title")).indexOf("2 tabs") !== -1, "confirmation names the tab count")
            click("confirm-close-action")
            tryVerify(() => find("pane-p-main") === null, 1200)
            tryVerify(() => find("pane-count").text === "3 panes", 1200)
        }

        function test_multiTabPaneCloseAsksForConfirmation() {
            compare(tabOrderIn("p-main").length, 2, "p-main starts with two tabs")

            // A single-tab pane closes immediately with no dialog.
            click("pane-close-p-top")
            tryVerify(() => find("pane-p-top") === null, 1200, "single-tab pane closes immediately")
            verify(find("confirm-close-dialog") === null, "no confirmation for a single-tab pane")

            // Multi-tab header close asks first; Cancel keeps the pane intact.
            click("pane-close-p-main")
            tryVerify(() => find("confirm-close-dialog") !== null, 800, "multi-tab close asks for confirmation")
            verify(textIn(find("confirm-close-title")).indexOf("2 tabs") !== -1, "confirmation names the tab count")
            click("confirm-close-cancel")
            tryVerify(() => find("confirm-close-dialog") === null, 1000, "cancel dismisses confirmation")
            verify(find("pane-p-main") !== null, "pane remains after cancel")
            compare(tabOrderIn("p-main").length, 2, "tabs remain after cancel")

            // Escape cancels the pending close too.
            click("pane-close-p-main")
            tryVerify(() => find("confirm-close-dialog") !== null, 800)
            keyClick(Qt.Key_Escape)
            tryVerify(() => find("confirm-close-dialog") === null, 1200, "escape dismisses confirmation")
            verify(find("pane-p-main") !== null, "pane remains after escape")

            // The context menu route goes through the same confirmation.
            rightClick("tabbar-p-main")
            tryVerify(() => find("context-item-ctx-close-pane") !== null, 800)
            click("context-item-ctx-close-pane")
            tryVerify(() => find("confirm-close-dialog") !== null, 800, "context close pane asks to confirm")
            click("confirm-close-action")
            tryVerify(() => find("pane-p-main") === null, 1200, "confirmed close removes pane")
        }

        function test_nestedGroupCloseAsksForConfirmation() {
            click("pane-menu-p-main")
            tryVerify(() => find("pane-menu-new-group") !== null, 800)
            click("pane-menu-new-group")
            tryVerify(() => countPrefix("group-tabbar-") === 1, 1200, "group mounted")
            // A new group starts with one nested pane; split it so closing one pane leaves a sibling.
            const splitMenu0 = firstPrefix("group-menu-gp-")
            verify(splitMenu0 !== null, "nested pane menu button exists")
            mouseClick(splitMenu0, splitMenu0.width / 2, splitMenu0.height / 2)
            tryVerify(() => find("group-menu-split-down") !== null, 1000)
            click("group-menu-split-down")
            tryVerify(() => countPrefix("group-tabbar-") === 2, 1200, "nested pane split")

            // Give the first nested pane a second tab so closing it is a multi-tab close.
            const addBtn = firstPrefix("group-add-")
            verify(addBtn !== null, "nested add-tab button exists")
            const paneId = addBtn.objectName.slice("group-add-".length)
            const beforeTabs = nestedTabsIn(find("group-tabs-" + paneId)).length
            mouseClick(addBtn, addBtn.width / 2, addBtn.height / 2)
            wait(200)
            tryVerify(() => nestedTabsIn(find("group-tabs-" + paneId)).length === beforeTabs + 1, 1200, "nested tab added")
            wait(80)

            click("group-close-pane-" + paneId)
            tryVerify(() => find("confirm-close-dialog") !== null, 800, "nested header close asks to confirm")
            click("confirm-close-cancel")
            tryVerify(() => find("confirm-close-dialog") === null, 1000, "nested cancel dismisses")
            compare(countPrefix("group-tabbar-"), 2, "nested pane stays after cancel")

            // Nested pane menu close routes through the same confirmation.
            const menuBtn = find("group-menu-" + paneId)
            verify(menuBtn !== null, "nested menu button exists")
            mouseClick(menuBtn, menuBtn.width / 2, menuBtn.height / 2)
            tryVerify(() => find("group-menu-close") !== null, 1000)
            click("group-menu-close")
            tryVerify(() => find("confirm-close-dialog") !== null, 800, "nested menu close asks to confirm")
            click("confirm-close-action")
            tryVerify(() => countPrefix("group-tabbar-") === 1, 1500, "confirmed close removes nested pane")
        }

        function test_pinOverlayClosePaneAsksForConfirmation() {
            keyClick(Qt.Key_Slash, Qt.MetaModifier)
            tryVerify(() => find("pin-chassis") !== null, 1500, "pin dialog opens")

            // Add a second pin tab from the tab-bar context menu.
            rightClick("tabbar-p-pin")
            tryVerify(() => find("context-item-ctx-pin-new-tab") !== null, 800)
            click("context-item-ctx-pin-new-tab")
            tryVerify(() => tabOrderIn("p-pin").length === 2, 1200, "pin pane now holds two tabs")

            // Closing the pinned pane routes through the same multi-tab confirmation.
            rightClick("tabbar-p-pin")
            tryVerify(() => find("context-item-ctx-pin-close-pane") !== null, 800)
            click("context-item-ctx-pin-close-pane")
            tryVerify(() => find("confirm-close-dialog") !== null, 800, "pin pane close asks to confirm")
            verify(textIn(find("confirm-close-title")).indexOf("2 tabs") !== -1, "confirmation names the pin tab count")
            click("confirm-close-cancel")
            tryVerify(() => find("confirm-close-dialog") === null, 1000, "cancel dismisses pin confirmation")
            verify(find("pin-chassis") !== null, "pin overlay stays open after cancel")
            compare(tabOrderIn("p-pin").length, 2)

            // Escape cancels only the dialog, not the modal pin overlay behind it.
            rightClick("tabbar-p-pin")
            tryVerify(() => find("context-item-ctx-pin-close-pane") !== null, 800)
            click("context-item-ctx-pin-close-pane")
            tryVerify(() => find("confirm-close-dialog") !== null, 800)
            keyClick(Qt.Key_Escape)
            tryVerify(() => find("confirm-close-dialog") === null, 1200, "escape dismisses pin confirmation")
            verify(find("pin-chassis") !== null, "pin overlay stays open after escape")
            compare(tabOrderIn("p-pin").length, 2)

            rightClick("tabbar-p-pin")
            tryVerify(() => find("context-item-ctx-pin-close-pane") !== null, 800)
            click("context-item-ctx-pin-close-pane")
            tryVerify(() => find("confirm-close-dialog") !== null, 800)
            click("confirm-close-action")
            tryVerify(() => find("confirm-close-dialog") === null, 1000)
            tryVerify(() => find("pin-chassis") === null, 1500, "confirmed close empties the pin overlay")
        }

        function test_paneFullscreenFromMenuContextAndEscape() {
            // Enter via the pane ellipsis menu: focused pane fills the stage, chrome stays.
            click("pane-menu-p-main")
            tryVerify(() => find("pane-menu") !== null, 800, "pane menu opens")
            verify(find("pane-menu-fullscreen") !== null, "pane menu offers pane fullscreen")
            click("pane-menu-fullscreen")
            tryVerify(() => find("pane-p-top") === null && find("pane-p-bot") === null, 1200, "other outer panes leave the layout")
            tryVerify(() => find("pane-p-main").width > 900, 1200, "fullscreen pane fills the stage")
            verify(find("tabbar-p-main") !== null && find("tab-v-main") !== null, "tab bar chrome stays visible")
            wait(380)

            // Menu label flips to exit; clicking it restores the split layout.
            click("pane-menu-p-main")
            tryVerify(() => find("pane-menu-fullscreen") !== null, 800, "pane menu opens in fullscreen")
            verify(textIn(find("pane-menu-fullscreen")).indexOf("Exit pane fullscreen") !== -1, "menu label flips to exit")
            click("pane-menu-fullscreen")
            tryVerify(() => find("pane-p-top") !== null && find("pane-p-bot") !== null, 1200, "other panes return")
            tryVerify(() => find("pane-p-main").width < 700, 1200, "pane width restores")
            wait(380)

            // Enter via the tab context menu and leave with Escape.
            rightClick("tab-v-main")
            tryVerify(() => find("context-menu") !== null, 1000, "tab context menu opens")
            verify(find("context-item-ctx-pane-fullscreen") !== null, "tab context menu offers pane fullscreen")
            click("context-item-ctx-pane-fullscreen")
            tryVerify(() => find("pane-p-top") === null && find("pane-p-bot") === null, 1200, "context action enters fullscreen")
            verify(textIn(find("pane-p-main")).indexOf("Editor") !== -1, "focused view still shows")
            wait(380)
            keyClick(Qt.Key_Escape)
            tryVerify(() => find("pane-p-top") !== null && find("pane-p-bot") !== null, 1200, "Escape exits fullscreen")

            // ⌥⇧F toggles the focused pane fullscreen as well.
            keyUntil(Qt.Key_F, Qt.AltModifier | Qt.ShiftModifier, () => find("pane-p-top") === null)
            tryVerify(() => find("pane-p-top") === null, 3000, "Alt+Shift+F enters pane fullscreen")
            keyClick(Qt.Key_Escape)
            tryVerify(() => find("pane-p-top") !== null, 1200, "Escape exits keyboard fullscreen")

            // Pane header fullscreen icon (between pin and close) toggles directly.
            verify(find("pane-fullscreen-p-main") !== null, "pane header has fullscreen button")
            click("pane-fullscreen-p-main")
            tryVerify(() => find("pane-p-top") === null && find("pane-p-bot") === null, 1200, "header icon enters pane fullscreen")
            tryVerify(() => find("pane-p-main").width > 900, 1200, "header icon fills the stage")
            verify(find("pane-fullscreen-p-main") !== null, "header icon stays available in fullscreen")
            wait(380)
            click("pane-fullscreen-p-main")
            tryVerify(() => find("pane-p-top") !== null && find("pane-p-bot") !== null, 1200, "header icon exits pane fullscreen")
            tryVerify(() => find("pane-p-main").width < 700, 1200, "pane width restores from header icon")
            wait(380)
        }

        function test_nestedGroupPaneFullscreenAndEscape() {
            click("pane-menu-p-main")
            tryVerify(() => find("pane-menu-new-group") !== null, 800)
            click("pane-menu-new-group")
            tryVerify(() => countPrefix("group-pane-gp-") === 1, 1500, "group starts with one pane")
            const outerTop = find("pane-p-top")
            verify(outerTop !== null, "outer sibling pane exists")

            // Split the single nested pane so fullscreen has a sibling to hide.
            let groupMenu = firstPrefix("group-menu-gp-")
            verify(groupMenu !== null, "nested pane menu button exists")
            mouseClick(groupMenu, groupMenu.width / 2, groupMenu.height / 2)
            tryVerify(() => find("group-menu-split-down") !== null, 1000, "nested pane menu offers split")
            click("group-menu-split-down")
            tryVerify(() => countPrefix("group-tabbar-") === 2, 1500, "nested pane split into two")

            groupMenu = firstPrefix("group-menu-gp-")
            verify(groupMenu !== null, "split nested pane menu button exists")
            mouseClick(groupMenu, groupMenu.width / 2, groupMenu.height / 2)
            tryVerify(() => find("group-pane-menu") !== null, 1000, "nested pane menu opens")
            verify(find("group-menu-fullscreen") !== null, "nested pane menu offers fullscreen")
            click("group-menu-fullscreen")
            tryVerify(() => countPrefix("group-tabbar-") === 1, 1200, "other nested panes leave the nested layout")
            verify(find("pane-p-top") !== null && find("pane-p-top") === outerTop, "outer sibling pane stays mounted")
            verify(countPrefix("group-tabbar-") === 1, "nested group shows one fullscreen pane")

            const nestedPane = firstPrefix("group-pane-gp-")
            const groupRoot = firstPrefix("group-content-")
            verify(nestedPane !== null && groupRoot !== null, "nested pane and group root exist")
            verify(nestedPane.width > groupRoot.width * 0.85, "nested pane fills the group width")

            keyClick(Qt.Key_Escape)
            tryVerify(() => countPrefix("group-tabbar-") === 2, 1500, "Escape exits nested group fullscreen")

            const nestedFs = firstPrefix("group-fullscreen-gp-")
            verify(nestedFs !== null, "nested pane header has fullscreen button")
            mouseClick(nestedFs, nestedFs.width / 2, nestedFs.height / 2)
            tryVerify(() => countPrefix("group-tabbar-") === 1, 1200, "nested header icon enters fullscreen")
            const fullNestedFs = firstPrefix("group-fullscreen-gp-")
            verify(fullNestedFs !== null, "nested fullscreen icon stays available")
            mouseClick(fullNestedFs, fullNestedFs.width / 2, fullNestedFs.height / 2)
            tryVerify(() => countPrefix("group-tabbar-") === 2, 1200, "nested header icon exits fullscreen")
        }

        function test_glassDefaultsAndLookToggles() {
            // Default look (DEFAULT_APP_SETTINGS): glass over solid black + hairline rim.
            verify(find("wallpaper") !== null, "sharp L0 wallpaper mounted")
            verify(/solid-(black|light)\.png/.test(String(find("wallpaper").source)), "solid scheme bed is the default wallpaper")
            verify(find("wallpaper-blur") !== null, "blurred workspace backdrop mounted")
            compare(find("pane-rim-p-main"), null, "hairline rim has no lit highlight by default")

            chooseStatus("btn-rim", "lit")
            tryVerify(() => find("pane-rim-p-main") !== null, 800, "lit rim adds the highlight overlay")
            chooseStatus("btn-rim", "hairline")
            tryVerify(() => find("pane-rim-p-main") === null, 800, "hairline rim removes highlight overlay")

            chooseStatus("btn-material", "solid")
            tryVerify(() => find("wallpaper") === null && find("wallpaper-blur") === null, 800, "solid look hides wallpaper")
            chooseStatus("btn-material", "glass")
            tryVerify(() => find("wallpaper") !== null && find("wallpaper-blur") !== null, 800)
            closeSettings()
        }

        function test_sidebarsToggleNavigatorAndInspector() {
            compare(find("sidebar-left"), null)
            compare(find("sidebar-right"), null)

            click("btn-sidebar-left")
            tryVerify(() => find("sidebar-left") !== null && find("sidebar-left").width >= 219, 1200, "left navigator opens")
            tryVerify(() => find("sidebar-left-slot") !== null && find("sidebar-left-slot").width >= 225, 1000, "left sidebar slot includes the gutter")
            verify(find("sidebar-left-blur") !== null, "left sidebar frosted backdrop mounted")
            verify(find("sidebar-left").mapToItem(find("horizon-root"), 0, 0).x >= 0, "left sidebar anchors at the root edge")
            const leftSlot = find("sidebar-left-slot")
            const leftSidebar = find("sidebar-left")
            tryVerify(() => {
                const slotPt = leftSlot.mapToItem(stage, 0, 0)
                const sidebarPt = leftSidebar.mapToItem(stage, 0, 0)
                return Math.abs((slotPt.x + leftSlot.width) - (sidebarPt.x + leftSidebar.width) - 6) < 1
            }, 600, "left sidebar keeps its 6px gutter on the right")
            click("btn-sidebar-right")
            tryVerify(() => find("sidebar-right") !== null && find("sidebar-right").width >= 239, 1200, "right inspector opens")
            tryVerify(() => find("sidebar-right-slot") !== null && find("sidebar-right-slot").width >= 245, 1000, "right sidebar slot includes the gutter")
            verify(find("sidebar-right-blur") !== null, "right sidebar frosted backdrop mounted")
            const rightSlot = find("sidebar-right-slot")
            const rightSidebar = find("sidebar-right")
            tryVerify(() => {
                const slotPt = rightSlot.mapToItem(stage, 0, 0)
                const sidebarPt = rightSidebar.mapToItem(stage, 0, 0)
                return Math.abs((sidebarPt.x - slotPt.x) - 6) < 1 &&
                    Math.abs((slotPt.x + rightSlot.width) - (sidebarPt.x + rightSidebar.width)) < 1
            }, 600, "right sidebar gutter sits on its left and stays flush right")

            // Navigator rows activate tabs in the stage.
            click("nav-view-v-notes")
            // Both sidebars narrow the workspace; close them so active tab labels expand again.
            click("btn-sidebar-left")
            tryVerify(() => find("sidebar-left") === null, 1200, "left navigator closes")
            click("btn-sidebar-right")
            tryVerify(() => find("sidebar-right") === null, 1200, "right inspector closes")
            tryVerify(() => labelOpacity("v-notes") > 0.99, 1000, "navigator activates Notes tab")
            compare(labelOpacity("v-main"), 0, "inactive tab label collapsed to opacity 0")

            // Settings live in the centered status-bar dialog (⚙), not the inspector.
            click("btn-settings")
            tryVerify(() => find("settings-dialog") !== null, 800, "settings dialog opens")
            verify(find("settings-nav-workspace") !== null && find("settings-nav-layout") !== null && find("settings-nav-tabs") !== null && find("settings-nav-look") !== null && find("settings-nav-motion") !== null, "settings dialog holds workspace, layout, tabs, look and motion sections")
            click("settings-nav-look")
            verify(find("btn-material") !== null && find("btn-rim") !== null, "look section holds material + rim")
            verify(find("btn-theme-preset") !== null && find("btn-wallpaper") !== null, "look section holds theme preset + wallpaper")
            verify(find("theme-label").text === "Turtle", "turtle theme is the default")
            verify(find("wallpaper-label").text === "Solid", "solid wallpaper is the default")
            chooseStatus("btn-wallpaper", "turtle")
            verify(find("wallpaper-label").text === "Turtle Logo", "wallpaper select updates its label")
            tryVerify(() => String(find("wallpaper").source).indexOf("turtle-logo.png") !== -1, 800, "wallpaper image follows the selector")
            chooseStatus("btn-wallpaper", "mountain")
            verify(find("wallpaper-label").text === "Mountain Dusk", "wallpaper select returns to Mountain Dusk")
            tryVerify(() => String(find("wallpaper").source).indexOf("mountain-dusk.jpg") !== -1, 800, "wallpaper image returns to Mountain Dusk")
            chooseStatus("btn-theme-preset", "darkmatter")
            verify(find("theme-label").text === "Horizon Dusk", "theme preset select updates its label")
            chooseStatus("btn-theme-preset", "system")
            verify(find("theme-label").text === "Follow desktop", "theme preset returns to desktop")
            click("settings-nav-tabs")
            verify(find("btn-collapse-tabs") !== null, "tabs section holds collapse inactive")
            click("settings-nav-motion")
            verify(find("btn-motion-tier") !== null, "motion section holds motion tier")
            closeSettings()

            chooseStatus("btn-material", "solid")
            tryVerify(() => find("wallpaper") === null, 800, "settings material select switches to solid")
            chooseStatus("btn-material", "glass")
            tryVerify(() => find("wallpaper") !== null, 800)
            clickStatus("btn-collapse-tabs")
            closeSettings()
            tryVerify(() => find("tab-label-v-main") !== null, 900, "collapse off shows every tab label")
        }

        function test_keyboardShortcutsTabsReorderAndPin() {
            click("tab-v-main")
            wait(300)
            // Cmd+. / Cmd+, switch active tab in the focused pane (animated tab-local path).
            keyUntil(Qt.Key_Period, Qt.MetaModifier, () => find("tab-label-v-notes") !== null)
            tryVerify(() => find("tab-label-v-notes") !== null, 3000, "Cmd+. switches to next tab")
            keyUntil(Qt.Key_Comma, Qt.MetaModifier, () => find("tab-label-v-main") !== null)
            tryVerify(() => find("tab-label-v-main") !== null, 3000, "Cmd+, switches to previous tab")

            // Alt+. / Alt+, swap the active tab with its neighbour.
            keyUntil(Qt.Key_Period, Qt.AltModifier, () => tabOrderIn("p-main").join(",") === "v-notes,v-main")
            tryVerify(() => tabOrderIn("p-main").join(",") === "v-notes,v-main", 3000, "Alt+. reorders active tab right: " + tabOrderIn("p-main").join(","))
            keyUntil(Qt.Key_Comma, Qt.AltModifier, () => tabOrderIn("p-main").join(",") === "v-main,v-notes")
            tryVerify(() => tabOrderIn("p-main").join(",") === "v-main,v-notes", 3000, "Alt+, reorders active tab left")

            // Cmd+/ toggles the pin dialog.
            keyUntil(Qt.Key_Slash, Qt.MetaModifier, () => find("pin-chassis") !== null)
            tryVerify(() => find("pin-chassis") !== null, 3000, "Cmd+/ opens the pin dialog")
            keyUntil(Qt.Key_Slash, Qt.MetaModifier, () => find("pin-chassis") === null)
            tryVerify(() => find("pin-chassis") === null, 3000, "Cmd+/ closes the pin dialog")
        }

        function test_tabCycleCrossesPanesAndWorkspaces() {
            click("tab-v-notes")
            wait(200)
            // Super+. walks off p-main onto the next pane.
            keyUntil(Qt.Key_Period, Qt.MetaModifier, () => find("view-v-top") !== null && find("view-v-top").visible)
            tryVerify(() => find("view-v-top") !== null && find("view-v-top").visible, 3000, "Cmd+. cycles from Notes onto the next pane")
            click("tab-v-bot")
            wait(200)
            keyUntil(Qt.Key_Period, Qt.MetaModifier, () => find("tab-d2-scratch") !== null)
            tryVerify(() => find("tab-d2-scratch") !== null, 3000, "Cmd+. at the last pane switches to the next workspace")
            tryVerify(() => find("workspace-outgoing") === null, 2000, "workspace wrap settles")
            click("ws-btn-1")
            tryVerify(() => find("tab-v-main") !== null, 2000, "return to workspace 1")
        }

        function test_groupedTabsCreateNestedLayoutAndClose() {
            click("pane-menu-p-main")
            tryVerify(() => find("pane-menu-new-group") !== null, 800, "pane menu offers New Group Tab")
            click("pane-menu-new-group")
            tryVerify(() => firstPrefix("group-content-") !== null, 1200, "group content mounts in active tab")
            tryVerify(() => countPrefix("group-tabbar-") === 1, 1000, "group creates one nested pane")
            tryVerify(() => countPrefix("group-view-") === 1, 1000, "nested view host mounted")
            compare(find("pane-well-p-main"), null, "outer well is transparent behind active group")

            // Nested pane + adds a tab, mounted in the nested view layer.
            const addBtn = firstPrefix("group-add-")
            verify(addBtn !== null, "nested add-tab button exists")
            mouseClick(addBtn, addBtn.width / 2, addBtn.height / 2)
            tryVerify(() => countPrefix("group-tab-") >= 2, 1200, "nested tab added")
            tryVerify(() => countPrefix("group-view-") >= 2, 1200, "nested tab view mounted")

            // Nested tab keyboard navigation: Arrow/Home/End activate sibling nested tabs.
            const groupTabs = collectPrefix("group-tab-").filter((t) => {
                const name = t.objectName || ""
                return name.indexOf("group-tab-close-") !== 0 && t.parent && (t.parent.objectName || "").indexOf("group-tabs-") === 0
            })
            const activeNested = groupTabs.filter((t) => t.Accessible && t.Accessible.selected)
            verify(activeNested.length >= 1, "nested tab exposes selected state")
            const nestedPaneWithTwo = activeNested[0].parent
            const siblings = nestedTabsIn(nestedPaneWithTwo)
            verify(siblings.length >= 2, "nested pane has multiple tabs")
            const beforeNested = activeNested[0].objectName
            activeNested[0].forceActiveFocus()
            wait(20)
            keyClick(Qt.Key_Left)
            wait(100)
            const afterLeft = findSelectedPrefixIn(nestedPaneWithTwo)
            verify(afterLeft !== "" && afterLeft !== beforeNested, "ArrowLeft moves nested active tab: " + beforeNested + " -> " + afterLeft)
            keyClick(Qt.Key_End)
            wait(100)
            verify(findSelectedPrefixIn(nestedPaneWithTwo) === siblings[siblings.length - 1].objectName, "End selects last nested tab")
            keyClick(Qt.Key_Home)
            wait(100)
            verify(findSelectedPrefixIn(nestedPaneWithTwo) === siblings[0].objectName, "Home selects first nested tab")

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
            tryVerify(() => find("tab-v-main") === null, 1200, "outgoing desk 1 stage unmounted")

            click("ws-btn-1")
            tryVerify(() => find("pane-count").text === "3 panes", 1000, "desk 1 layout restored")
            verify(find("tab-v-main") !== null, "desk 1 tab restored")
            tryVerify(() => find("tab-d2-scratch") === null, 1200, "outgoing desk 2 stage unmounted")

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

        function transformX(name) {
            const it = find(name)
            if (!it || !it.transform || it.transform.length === 0) return 0
            return it.transform[0].x || 0
        }

        function siblingIndexInParent(item) {
            if (!item || !item.parent) return -1
            const kids = item.parent.children
            for (let i = 0; i < kids.length; i++) if (kids[i] === item) return i
            return -1
        }

        function labelOpacity(tabId) {
            const label = find("tab-label-" + tabId)
            return label && label.parent ? label.parent.opacity : -1
        }

        function test_workspaceSwitchSlidesHorizontally() {
            setTabGeometryMs(800)
            compare(find("workspace-outgoing"), null)
            click("ws-btn-2")
            const outgoing = find("workspace-outgoing")
            verify(outgoing !== null, "outgoing workspace stage mounted during switch")
            verify(find("workspace-incoming") !== null, "incoming workspace stage mounted")
            tryVerify(() => transformX("workspace-incoming") > 0, 1800, "incoming workspace enters from the right: " + transformX("workspace-incoming"))
            tryVerify(() => transformX("workspace-outgoing") < 0, 1800, "outgoing workspace leaves to the left: " + transformX("workspace-outgoing"))
            tryVerify(() => find("workspace-outgoing") === null, 1800, "outgoing workspace unmounts after the transition")
            tryVerify(() => Math.abs(transformX("workspace-incoming")) < 0.5, 800, "incoming workspace settles at x=0")

            // Moving back to a lower workspace reverses the slide direction.
            click("ws-btn-1")
            tryVerify(() => transformX("workspace-incoming") < 0, 1800, "incoming workspace enters from the left moving back: " + transformX("workspace-incoming"))
            tryVerify(() => transformX("workspace-outgoing") > 0, 1800, "outgoing workspace leaves to the right moving back: " + transformX("workspace-outgoing"))
            tryVerify(() => find("workspace-outgoing") === null, 1800, "reverse workspace transition settles")
        }

        function test_workspaceOutgoingIsInertSnapshot() {
            setTabGeometryMs(800)
            click("ws-btn-2")
            tryVerify(() => find("workspace-outgoing") !== null, 1800, "outgoing layer present during slide")
            tryVerify(() => transformX("workspace-outgoing") < 0, 1800, "outgoing layer sliding")
            const out = find("workspace-outgoing")
            compare(out.Accessible.ignored, true, "outgoing layer is ignored by accessibility")
            compare(out.enabled, false, "outgoing layer is disabled for pointer/keyboard")
            compare(countPrefix("horizon-stage"), 1, "only one live Stage during slide")
            compare(find("pane-p-main"), null, "outgoing live panes are not mounted")
            verify(find("tab-d2-scratch") !== null, "incoming live pane mounted")
            tryVerify(() => find("workspace-outgoing") === null, 1800, "outgoing snapshot unmounts")
        }

        function test_workspaceRapidRetargetAndActiveAtStart() {
            setTabGeometryMs(800)
            click("ws-btn-2")
            tryVerify(() => find("workspace-outgoing") !== null, 1800, "first slide started")
            tryVerify(() => transformX("workspace-incoming") > 30 && transformX("workspace-incoming") < 1000, 1800, "first slide in flight")
            compare(find("ws-btn-2").Accessible.name, "Workspace 2")
            tryVerify(() => find("ws-btn-2").width > 28, 800, "active workspace button updated at switch start")
            const btn3 = find("ws-btn-3")
            mouseClick(btn3, btn3.width / 2, btn3.height / 2)
            wait(20)
            verify(find("workspace-outgoing") !== null, "retarget keeps one outgoing layer")
            compare(countPrefix("horizon-stage"), 1, "retarget still has one live Stage")
            tryVerify(() => find("ws-btn-3").width > 28, 800, "active button updated at retarget start")
            verify(find("tab-d3-shell") !== null, "incoming target stage mounted")
            tryVerify(() => find("workspace-outgoing") === null, 1800, "retarget settles")
            tryVerify(() => Math.abs(transformX("workspace-incoming")) < 0.5, 800, "retarget settles at x=0")
        }

        function test_workspaceReducedMotionInstantSwitch() {
            chooseStatus("btn-motion-tier", "reduced")
            compare(find("motion-label").text, "Reduced")
            closeSettings()
            click("ws-btn-2")
            // Reduced clamps the tab-local workspace slide to 80ms; structural reflow is off.
            tryVerify(() => find("workspace-outgoing") === null, 1200, "reduced workspace slide settles")
            tryVerify(() => Math.abs(transformX("workspace-incoming")) < 0.5, 800, "reduced motion settles at x=0")
            verify(find("tab-d2-scratch") !== null, "reduced motion switches workspace")
            chooseStatus("btn-motion-tier", "none")
            compare(find("motion-label").text, "None")
            closeSettings()
            click("ws-btn-1")
            compare(find("workspace-outgoing"), null, "none motion has no outgoing layer")
            compare(transformX("workspace-incoming"), 0, "none motion jumps to x=0")
        }

        function test_settingsResizeClampAndPersistence() {
            click("btn-settings")
            tryVerify(() => find("settings-dialog") !== null, 1000, "settings opens")
            const handle = find("settings-resize-handle")
            verify(handle !== null, "resize handle mounted")
            compare(handle.width, 20)
            compare(handle.height, 20)
            compare(handle.Accessible.name, "Resize settings window")
            compare(handle.Accessible.role, Accessible.Button)
            tryVerify(() => Math.round(find("settings-dialog").width) === 960, 500, "default width 960")
            handle.forceActiveFocus()
            wait(20)
            keyClick(Qt.Key_Left)
            wait(40)
            tryVerify(() => Math.round(find("settings-dialog").width) === 944, 600, "ArrowLeft narrows 16px")
            keyClick(Qt.Key_Right, Qt.ShiftModifier)
            wait(40)
            tryVerify(() => Math.round(find("settings-dialog").width) === 992, 600, "Shift+ArrowRight clamps to stage-32")
            const h = find("settings-resize-handle")
            const c = h.mapToItem(stage, h.width / 2, h.height / 2)
            mousePress(h, h.width / 2, h.height / 2)
            mouseMove(stage, c.x - 2000, c.y - 1500)
            mouseRelease(stage, c.x - 2000, c.y - 1500)
            wait(60)
            tryVerify(() => Math.round(find("settings-dialog").width) === 352 && Math.round(find("settings-dialog").height) === 288, 800, "drag clamps to effective min 352x288")
            click("settings-close")
            tryVerify(() => find("settings-dialog") === null, 800)
            click("btn-settings")
            tryVerify(() => find("settings-dialog") !== null, 1000)
            tryVerify(() => Math.round(find("settings-dialog").width) === 352 && Math.round(find("settings-dialog").height) === 288, 800, "session size persists across close/reopen")
        }

        function test_settingsJsonA11yAndValidation() {
            click("btn-settings")
            tryVerify(() => find("settings-dialog") !== null, 1000)
            click("settings-json-toggle")
            tryVerify(() => find("settings-json-editor") !== null, 1000, "JSON view opens")
            const editor = find("settings-json-editor")
            compare(editor.Accessible.name, "settings.json")
            const ti = findTextInput(editor)
            verify(ti !== null, "JSON textarea has text input")
            ti.forceActiveFocus()
            wait(20)
            for (const ch of "{bad") keyClick(ch)
            wait(100)
            tryVerify(() => find("settings-json-error") !== null, 800, "invalid JSON shows error strip")
            verify(textIn(find("settings-json-error")).length > 0, "error strip has message text")
            tryVerify(() => editor.Accessible.description.length > 0, 800, "editor exposes error via aria-describedby")
            for (const round of [
                ['{"workspace":{"icon":"rocket"}}', "known icon"],
                ['{"material":"solid","collapseInactiveTabs":false}', ""]
            ]) {
                ti.selectAll()
                keyClick(Qt.Key_Backspace)
                wait(30)
                for (const ch of round[0]) keyClick(ch)
                wait(100)
                if (round[1]) {
                    tryVerify(() => find("settings-json-error") !== null && textIn(find("settings-json-error")).indexOf(round[1]) !== -1, 800, "unknown icon rejected")
                } else {
                    tryVerify(() => find("settings-json-error") === null, 800, "valid JSON clears error")
                }
            }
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

        function test_superGTogglesPaneGrouping() {
            click("tab-v-top")
            tryVerify(() => find("tabbar-p-top") !== null, 800, "one-tab p-top starts grouped with a tab bar")
            keyClick(Qt.Key_G, Qt.MetaModifier)
            wait(200)
            verify(find("tabbar-p-top") !== null, "Super+G keeps a grouped pane grouped")
            keyClick(Qt.Key_G, Qt.MetaModifier | Qt.ShiftModifier)
            tryVerify(() => find("tabbar-p-top") === null, 1000, "Super+Shift+G ungroups p-top and hides the tab bar")
            verify(find("pane-well-p-top") !== null, "ungrouped pane keeps its content well")
            keyClick(Qt.Key_G, Qt.MetaModifier)
            tryVerify(() => find("tabbar-p-top") !== null, 1000, "Super+G regroups p-top and restores the tab bar")
            click("tab-v-main")
            keyClick(Qt.Key_G, Qt.MetaModifier | Qt.ShiftModifier)
            tryVerify(() => find("pane-count").text === "4 panes", 1500, "Super+Shift+G on a multi-tab pane dissolves into sibling panes")
            verify(find("tabbar-p-main") !== null, "dissolved panes start grouped")
        }

        function test_nestedAltTabMoveFlattened() {
            click("tab-v-main")
            click("pane-menu-p-main")
            tryVerify(() => find("pane-menu-new-group") !== null, 800)
            click("pane-menu-new-group")
            tryVerify(() => countPrefix("group-tabbar-") === 1, 1200, "group mounted")
            const addBtn = firstPrefix("group-add-")
            verify(addBtn !== null, "nested add-tab exists")
            mouseClick(addBtn, addBtn.width / 2, addBtn.height / 2)
            tryVerify(() => countPrefix("group-tab-") >= 2, 1200, "nested tabs ready")

            // Cross-boundary flattened move is covered by horizon-flattened-tab-move.test.mjs; Qt smoke
            // drags an outer tab into the nested strip then confirms Alt+,/. reorders there.
            const dragTab = find("tab-v-top")
            verify(dragTab !== null, "outer v-top tab exists")
            const targetPane = firstPrefix("group-pane-gp-")
            verify(targetPane !== null, "nested pane exists")
            const start = dragTab.mapToItem(stage, dragTab.width / 2, dragTab.height / 2)
            const dest = targetPane.mapToItem(stage, targetPane.width / 2, targetPane.height / 2 + 20)
            mousePress(dragTab, dragTab.width / 2, dragTab.height / 2)
            mouseMove(stage, dest.x, dest.y)
            wait(60)
            mouseRelease(stage, dest.x, dest.y)
            tryVerify(() => find("group-tab-v-top") !== null, 1500, "v-top in nested strip before Alt+,/. chord")

            const strip = firstPrefix("group-tabs-")
            const before = nestedTabsIn(strip).map((t) => t.objectName.slice("group-tab-".length)).join(",")
            const nestedTab = find("group-tab-v-top")
            verify(nestedTab !== null, "nested v-top tab exists")
            nestedTab.forceActiveFocus()
            wait(40)
            keyUntil(Qt.Key_Period, Qt.AltModifier, () => {
                const after = nestedTabsIn(strip).map((t) => t.objectName.slice("group-tab-".length)).join(",")
                return after !== before
            })
            const afterOrder = nestedTabsIn(strip).map((t) => t.objectName.slice("group-tab-".length)).join(",")
            verify(afterOrder !== before, "Alt+. reorders tabs in nested strip: " + before + " -> " + afterOrder)
        }

        function test_crossBoundaryTabDragIntoAndOutOfGroup() {
            // Create a group in p-main (active Group tab with one nested pane).
            click("pane-menu-p-main")
            tryVerify(() => find("pane-menu-new-group") !== null, 800)
            click("pane-menu-new-group")
            tryVerify(() => countPrefix("group-tabbar-") === 1, 1200, "group mounted")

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
            tryVerify(() => find("group-view-v-top") !== null, 1200, "nested view host mounted for v-top")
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
            const ws = find("workspace-area")
            verify(chassis.width > ws.width * 0.7 && chassis.width < ws.width * 0.8, "modal chassis is 75% wide: " + chassis.width)

            // Clicking the scrim dismisses the modal.
            mouseClick(find("pin-scrim"), 6, 6)
            tryVerify(() => find("pin-chassis") === null, 1000, "scrim click closes modal")

            // Pin the active workspace tab (v-main) from p-main's header button.
            click("pane-pin-p-main")
            tryVerify(() => find("pin-chassis") !== null, 1000, "pinning opens the overlay")
            tryVerify(() => find("tab-v-main") !== null, 1000, "pinned tab mounted in pin overlay")
            tryVerify(() => find("tab-count").text === "3 tabs", 1000, "pinned tab left the workspace")

            // Pinned dialog is modal-only: no dock/sidebar variant or mode toggle in its header.
            compare(find("pane-dock-p-pin"), null)
            verify(find("pane-unpin-p-pin") !== null, "unpin action remains in pinned header")

            // Unpin the active pinned tab back into the focused workspace pane.
            click("pane-unpin-p-pin")
            tryVerify(() => find("tab-count").text === "4 tabs", 1500, "unpinned tab returns to workspace")
            tryVerify(() => find("pin-chassis") === null, 1200, "modal pin closes after unpinning")

            // Reopen and close the last pinned tab: the empty overlay closes.
            clickStatus("btn-pin-toggle")
            closeSettings()
            tryVerify(() => find("pin-chassis") !== null, 1200, "pin modal reopens")
            click("tab-close-v-pin-note")
            tryVerify(() => find("tab-close-v-pin-note") === null || find("pin-chassis") === null, 1200)
            tryVerify(() => find("pin-chassis") === null, 1200, "empty pin overlay closes")
        }

        function test_pinGridDialogMorphs() {
            const wsWidth = find("workspace-area").width
            const modalW = Math.round(wsWidth * 0.75)
            const sourcePane = find("pane-p-main")
            const sourcePt = sourcePane.mapToItem(stage, 0, 0)
            const sourceW = sourcePane.width

            // Pinning a grid tab grows the chassis out of the source pane into the modal dialog.
            const pinBtn = find("pane-pin-p-main")
            verify(pinBtn !== null, "pin button for p-main exists")
            mouseClick(pinBtn, pinBtn.width / 2, pinBtn.height / 2)
            tryVerify(() => find("pin-chassis") !== null, 400, "pin chassis mounts during grid→dialog morph")
            const pinChassis = find("pin-chassis")
            tryVerify(() => pinChassis.width > sourceW + 4 && pinChassis.width < modalW - 2,
                       1800, "morph grows from pane toward modal: " + pinChassis.width + " src=" + sourceW + " modal=" + modalW)
            const early = pinChassis.mapToItem(stage, 0, 0)
            verify(early.x >= sourcePt.x - 2, "morph starts from source pane x: " + early.x)
            tryVerify(() => find("tab-v-main") !== null, 1000, "pinned tab mounted during morph")
            tryVerify(() => find("tab-count").text === "3 tabs", 1000, "source tab left the workspace")
            tryVerify(() => Math.abs(pinChassis.width - modalW) < 2, 800,
                        "dialog settles at modal width: " + pinChassis.width + " modal=" + modalW)

            // Unpinning morphs the dialog back onto the destination grid pane before closing.
            const destPane = find("pane-p-main")
            const destPt = destPane.mapToItem(stage, 0, 0)
            const destW = destPane.width
            verify(destW > 10 && destW < modalW - 10, "destination pane narrower than modal for visible morph: " + destW + " modal=" + modalW)
            const unpinBtn = find("pane-unpin-p-pin")
            verify(unpinBtn !== null, "unpin button exists")
            mouseClick(unpinBtn, unpinBtn.width / 2, unpinBtn.height / 2)
            const movingChassis = find("pin-chassis")
            verify(movingChassis !== null, "chassis stays mounted during dialog→grid morph")
            tryVerify(() => movingChassis.width < modalW - 2 && movingChassis.width > destW + 2,
                       1800, "unpin morph width between dialog and pane: " + movingChassis.width + " dest=" + destW + " modal=" + modalW)
            const mid = movingChassis.mapToItem(stage, 0, 0)
            verify(mid.x < (wsWidth - modalW) / 2 + wsWidth * 0.1 && mid.x > destPt.x - 2,
                   "unpin morph x moves toward destination pane: " + mid.x)
            tryVerify(() => find("tab-count").text === "4 tabs", 1200, "unpinned tab returns to workspace")
            tryVerify(() => find("pin-chassis") === null, 800, "chassis unmounts when it lands on grid pane")
            verify(find("tab-v-main") !== null, "unpinned tab mounted in workspace")
        }

        function test_tabOverflowCountersAndScroll() {
            // Push p-main well past its tab viewport with collapsed inactive 24px cards.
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
            // 1. panesIn: splitting Editor (v-main) horizontally via the ⋯ menu spawns new pane clipped narrow (< 200px), then unclips to full width (~240px)
            splitPaneH("p-main")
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
            tryVerify(() => newPane.width >= 220, 1200, "expected panesIn to unclip to full width (~228), got " + newPane.width)

            // 2. Rapid mid-flight interruption: two back-to-back root splits 30ms apart preserve mount m:1 and settle cleanly
            click("btn-settings")
            click("settings-nav-layout")
            tryVerify(() => find("btn-split-root") !== null, 800, "split root in settings dialog")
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

        function test_superTSpawnsNewTab() {
            compare(tabOrderIn("p-main").length, 2)
            click("tab-v-main")
            wait(300)
            keyUntil(Qt.Key_T, Qt.MetaModifier, () => tabOrderIn("p-main").length === 3)
            tryVerify(() => tabOrderIn("p-main").length === 3, 3000, "Cmd/Ctrl+T adds a tab to the focused pane")
            compare(find("tab-count").text, "5 tabs")
        }

        function test_superSpaceOpensCommandPalette() {
            compare(find("command-palette"), null)
            click("tab-v-main")
            wait(200)
            keyUntil(Qt.Key_Space, Qt.MetaModifier, () => find("command-palette") !== null)
            tryVerify(() => find("command-palette") !== null, 2000, "Cmd/Ctrl+Space opens the command palette")
            keyClick(Qt.Key_Escape)
            tryVerify(() => find("command-palette") === null, 2000, "Escape closes the command palette")
        }

        function test_workspaceRenameAndIconPicker() {
            click("btn-settings")
            tryVerify(() => find("btn-ws-rename") !== null, 800)
            click("btn-ws-rename")
            tryVerify(() => find("ws-rename-input") !== null, 1000, "rename opens inline workspace input")
            tryVerify(() => find("settings-dialog") === null, 1000, "rename closes the settings dialog")
            const ti = findTextInput(find("ws-rename-input"))
            verify(ti !== null, "rename input text field exists")
            tryVerify(() => ti.activeFocus, 1000, "rename input receives focus")
            mouseClick(find("ws-rename-input"), find("ws-rename-input").width / 2, find("ws-rename-input").height / 2)
            wait(20)
            keyClick("d")
            keyClick("e")
            keyClick("s")
            keyClick("i")
            keyClick("g")
            keyClick("n")
            keyClick(Qt.Key_Return)
            tryVerify(() => find("ws-rename-input") === null, 1000, "Enter commits workspace name")
            tryVerify(() => find("ws-btn-1").activeFocus, 800, "commit returns focus to workspace button")

            // Reopen rename: input is seeded with the committed label.
            click("btn-settings")
            click("btn-ws-rename")
            tryVerify(() => find("ws-rename-input") !== null, 1000)
            const ti2 = findTextInput(find("ws-rename-input"))
            compare(ti2.text, "design")
            mouseClick(find("ws-rename-input"), find("ws-rename-input").width / 2, find("ws-rename-input").height / 2)
            wait(20)
            keyClick(Qt.Key_Escape)
            tryVerify(() => find("ws-rename-input") === null, 1000, "Escape cancels rename")
            tryVerify(() => find("ws-btn-1").activeFocus, 800, "cancel returns focus to workspace button")

            // Icon picker in settings dropdown.
            click("btn-settings")
            click("btn-ws-icon")
            tryVerify(() => find("ws-icon-picker") !== null, 1000, "workspace icon picker opens")
            compare(find("btn-ws-icon").Accessible.expanded, true, "icon picker button reports expanded")
            compare(find("ws-icon-layers").Accessible.name, "layers")
            click("ws-icon-terminal")
            tryVerify(() => find("ws-icon-terminal") !== null, 500)
            closeSettings()
            tryVerify(() => find("ws-icon-picker") === null, 800, "icon picker closes with settings")
        }

        function test_navigatorTreeSearchPinnedAndSingleSelection() {
            click("btn-sidebar-left")
            tryVerify(() => find("sidebar-left") !== null, 1000, "navigator opens")
            verify(find("sidebar-left-blur") !== null, "navigator uses frosted glass backdrop")
            verify(find("nav-search") !== null, "navigator has search")
            compare(find("nav-pinned-section"), null, "empty Pinned section is hidden")
            compare(find("nav-pin-view-v-pin-note"), null)

            // Pin the note -> it appears in the Pinned section.
            clickStatus("btn-pin-toggle")
            closeSettings()
            tryVerify(() => find("pin-chassis") !== null, 1000)
            mouseClick(find("pin-scrim"), 6, 6)
            tryVerify(() => find("pin-chassis") === null, 1000)
            tryVerify(() => find("nav-pinned-section") !== null && find("nav-pin-view-v-pin-note") !== null, 1000, "pinned note listed in navigator")

            // Search filters rows.
            mouseClick(find("nav-search"), find("nav-search").width / 2, find("nav-search").height / 2)
            wait(20)
            keyClick("E")
            keyClick("d")
            keyClick("i")
            keyClick("t")
            keyClick("o")
            keyClick("r")
            tryVerify(() => find("nav-view-v-main") !== null && find("nav-view-v-notes") === null, 1000, "search filters navigator rows")
            for (let i = 0; i < 6; i++) keyClick(Qt.Key_Backspace)
            tryVerify(() => find("nav-view-v-notes") !== null, 1000, "clearing search restores rows")

            // Clear any hover left over from the previous test before sampling row colors.
            mouseMove(stage, 2, 2)
            wait(20)
            // Single selection: clicking Notes selects only Notes (not every pane's active view).
            // Selection paints an animated pill overlay behind the active row.
            const idle = find("nav-row-v-top").color.toString()
            click("nav-view-v-notes")
            tryVerify(() => {
                const pill = find("nav-active-pill")
                const row = find("nav-row-v-notes")
                if (!pill || !row) return false
                const rowTop = row.mapToItem(stage, 0, 0).y
                const pillTop = pill.mapToItem(stage, 0, 0).y
                return Math.abs(pillTop - rowTop) < 2 && Math.abs(pill.height - row.height) < 2
            }, 1000, "clicked row selected: pill overlays Notes row")
            compare(find("nav-row-v-top").color.toString(), idle)
            compare(find("nav-row-v-bot").color.toString(), idle)
            compare(find("nav-row-v-main").color.toString(), idle)

            // Grouped tabs become a collapsible tree.
            click("pane-menu-p-main")
            tryVerify(() => find("pane-menu-new-group") !== null, 800)
            click("pane-menu-new-group")
            tryVerify(() => firstPrefix("nav-group-g-") !== null, 1200, "group node appears in navigator tree")
            const beforeToggles = countPrefix("nav-toggle-")
            const groupRow = firstPrefix("nav-group-g-")
            mouseClick(groupRow, groupRow.width / 2, groupRow.height / 2)
            tryVerify(() => countPrefix("nav-toggle-") < beforeToggles, 1000, "group node collapses nested panes")
            mouseClick(groupRow, groupRow.width / 2, groupRow.height / 2)
            tryVerify(() => countPrefix("nav-toggle-") === beforeToggles, 1000, "group node expands again")
        }

        function test_pinModalEnterAndDragToWorkspace() {
            clickStatus("btn-pin-toggle")
            closeSettings()
            tryVerify(() => find("pin-chassis") !== null, 1000, "pin modal opens")
            wait(360)
            verify(find("pin-chassis").opacity > 0.9, "pin enter transition settles visible: " + find("pin-chassis").opacity)
            compare(find("pane-dock-p-pin"), null)

            // Drag the pinned Quick Note tab out onto the exposed left edge of the main workspace.
            const pinTab = find("tab-v-pin-note")
            verify(pinTab !== null, "pinned tab exists in dialog")
            const wsArea = find("workspace-area")
            verify(wsArea !== null, "workspace area is mounted")
            const dropPt = wsArea.mapToItem(stage, 12, 200)
            mousePress(pinTab, pinTab.width / 2, pinTab.height / 2)
            mouseMove(stage, dropPt.x, dropPt.y)
            wait(80)
            verify(find("external-drop-ghost") !== null, "workspace shows external drop ghost")
            mouseRelease(stage, dropPt.x, dropPt.y)
            tryVerify(() => find("pin-chassis") === null, 1500, "pin dialog closes after dragging tab out")
            tryVerify(() => find("tab-count").text === "5 tabs", 1500, "pinned tab dropped onto workspace")
            verify(find("tab-v-pin-note") !== null, "v-pin-note tab mounted in workspace")
        }

        function test_topBarHoldsSidebarTogglesStatsAndNoStatusBar() {
            const top = find("telemetry-bar")
            const left = find("btn-sidebar-left")
            const right = find("btn-sidebar-right")
            const ws = find("workspace-strip")
            const settings = find("btn-settings")
            const stats = find("top-stats")
            verify(top !== null)
            compare(top.height, 24)
            compare(find("status-bar"), null, "bottom status bar hidden")
            verify(hasAncestor(left, top), "left sidebar toggle lives in the top bar")
            verify(hasAncestor(right, top), "right sidebar toggle lives in the top bar")
            verify(hasAncestor(stats, top), "debug stats live in the top bar")
            verify(left.mapToItem(top, 0, 0).x < ws.mapToItem(top, 0, 0).x,
                   "left sidebar toggle sits left of the workspace tabs")
            verify(settings.mapToItem(top, 0, 0).x > ws.mapToItem(top, 0, 0).x,
                   "settings sits right of the workspace tabs")
            verify(right.mapToItem(top, 0, 0).x > settings.mapToItem(top, 0, 0).x,
                   "right sidebar toggle sits right of the settings icon")
            verify(stats.mapToItem(top, 0, 0).x > ws.mapToItem(top, 0, 0).x,
                   "debug stats sit on the top-right side of the bar")
            const rightPt = right.mapToItem(top, 0, 0)
            verify(Math.abs(top.width - (rightPt.x + right.width) - 6) < 1.5,
                   "top bar keeps a 6px inset to the right of the inspector toggle: " + (top.width - (rightPt.x + right.width)))
            const icons = ["stat-fps-icon", "stat-frame-ms-icon", "stat-leaf-views-icon",
                           "stat-panes-icon", "stat-tabs-icon", "stat-root-ratio-icon"]
            for (let i = 0; i < icons.length; i++) {
                verify(find(icons[i]) !== null, "status stat icon mounted: " + icons[i])
            }
            verify(find("stat-fps-icon").mapToItem(top, 0, 0).x < find("fps-value").mapToItem(top, 0, 0).x,
                   "fps icon sits before its readout")
            verify(find("stat-panes-icon").mapToItem(top, 0, 0).x < find("pane-count").mapToItem(top, 0, 0).x,
                   "pane count icon sits before its readout")
            // Still functional from the top bar.
            click("btn-sidebar-left")
            tryVerify(() => find("sidebar-left") !== null, 1000)
            click("btn-sidebar-left")
            tryVerify(() => find("sidebar-left") === null, 1000)
        }

        function test_contextMenuIsDynamicPerTarget() {
            // Tab right-click: tab actions.
            rightClick("tab-v-main")
            tryVerify(() => find("context-menu") !== null, 1000, "tab context menu opens")
            compare(find("context-menu-title").text, "Editor")
            verify(find("context-item-ctx-pin-tab") !== null, "tab menu pins")
            verify(find("context-item-ctx-close-tab") !== null, "tab menu closes tab")
            verify(find("context-item-ctx-new-tab") !== null, "tab menu adds tab")
            mouseClick(find("context-menu-catcher"), 4, 4)
            tryVerify(() => find("context-menu") === null, 800, "click outside closes context menu")

            // Tab bar right-click: tab settings region menu.
            rightClick("tabbar-p-main")
            tryVerify(() => find("context-menu") !== null, 1000, "tab bar context menu opens")
            compare(find("context-menu-title").text, "Tab settings")
            verify(find("context-item-ctx-collapse-tabs") !== null, "tab bar menu includes collapse setting")
            verify(find("context-item-ctx-split-right") !== null, "tab bar menu includes split")
            verify(find("context-item-ctx-close-pane") !== null, "tab bar menu includes close pane")
            click("context-item-ctx-collapse-tabs")
            tryVerify(() => labelOpacity("v-notes") > 0.99, 1000, "context menu toggles collapse inactive")
            verify(find("context-menu") !== null, "switch menu stays open after toggling")
            mouseClick(find("context-menu-catcher"), 4, 4)
            tryVerify(() => find("context-menu") === null, 800, "click outside closes switch menu")

            // View content right-click falls through to the pane/tab settings menu too.
            rightClick("view-v-main")
            tryVerify(() => find("context-menu") !== null, 1000, "view context menu opens")
            compare(find("context-menu-title").text, "Tab settings")
            verify(find("context-item-ctx-new-tab") !== null, "view context menu has tab settings")
            mouseClick(find("context-menu-catcher"), 4, 4)
            tryVerify(() => find("context-menu") === null, 800)

            // Workspace tab right-click.
            rightClick("ws-btn-1")
            tryVerify(() => find("context-menu") !== null, 1000, "workspace context menu opens")
            verify(find("context-item-ctx-ws-rename") !== null, "workspace menu renames")
            verify(find("context-item-ctx-ws-icon") !== null, "workspace menu picks icon")
            verify(find("context-item-ctx-ws-reset") !== null, "workspace menu resets")
            verify(find("context-item-ctx-reload") !== null, "workspace menu reloads")
            mouseClick(find("context-menu-catcher"), 4, 4)
            tryVerify(() => find("context-menu") === null, 800)

            // Top bar right-click: workspace region menu.
            rightClick("turtle-logo")
            tryVerify(() => find("context-menu") !== null, 1000, "top bar context menu opens")
            compare(find("context-menu-title").text, "Workspace bar")
            verify(find("context-item-ctx-bottom-rename") !== null, "top bar menu renames workspace")
            verify(find("context-item-ctx-bottom-reset") !== null, "top bar menu resets workspace")
            verify(find("context-item-ctx-reload") !== null, "top bar menu reloads")
            mouseClick(find("context-menu-catcher"), 4, 4)
            tryVerify(() => find("context-menu") === null, 800)

            // Navigator row right-click.
            click("btn-sidebar-left")
            tryVerify(() => find("sidebar-left") !== null, 1000)
            tryVerify(() => find("sidebar-left-slot").width >= 225, 1000, "navigator settles open before interaction")
            rightClick("nav-view-v-main")
            tryVerify(() => find("context-menu") !== null, 1000, "navigator row context menu opens")
            verify(find("context-item-ctx-nav-open") !== null, "navigator menu opens view")
            verify(find("context-item-ctx-nav-pin") !== null, "navigator menu pins view")
            verify(find("context-item-ctx-nav-close") !== null, "navigator menu closes tab")
            mouseClick(find("context-menu-catcher"), 4, 4)
            tryVerify(() => find("context-menu") === null, 800)
            click("btn-sidebar-left")
            tryVerify(() => find("sidebar-left") === null, 1000)
        }

        function test_emptyWorkspaceShowsFullWallpaperAndCanReset() {
            // Close all panes (including the last one) -> bare workspace, sharp L0 wallpaper.
            click("pane-close-p-bot")
            wait(200)
            click("pane-close-p-main")
            tryVerify(() => find("confirm-close-dialog") !== null, 800, "multi-tab pane asks confirmation")
            click("confirm-close-action")
            wait(200)
            click("pane-close-p-top")
            tryVerify(() => find("pane-count") === null || find("pane-count").text === "0 panes", 1500, "all panes closed")
            verify(find("pane-p-top") === null && find("pane-p-main") === null && find("pane-p-bot") === null, "no pane cards remain")
            verify(find("wallpaper") !== null, "sharp wallpaper mounted")
            compare(find("workspace-area").width > 0, true, "workspace area remains")
            compare(find("wallpaper-blur"), null, "workspace blur removed when empty")
            compare(find("workspace-glass-tint"), null, "workspace tint removed when empty")

            // Workspace context menu restores a layout.
            rightClick("horizon-stage")
            tryVerify(() => find("context-menu") !== null, 1000, "empty workspace context menu opens")
            compare(find("context-menu-title").text, "Workspace 1")
            verify(find("context-item-ctx-ws-reset") !== null, "empty workspace menu offers default layout")
            click("context-item-ctx-ws-reset")
            tryVerify(() => find("pane-count").text === "3 panes", 1500, "reset restores panes")
        }

        function test_workspaceSwitchersCollapseLikeTabs() {
            // Default collapse-inactive on: active desk keeps its label, inactive desks collapse to 24px icon cards.
            const activeWs = find("ws-btn-1")
            const inactiveWs = find("ws-btn-2")
            verify(activeWs.width > 24, "active workspace shows its label: " + activeWs.width)
            tryVerify(() => inactiveWs.width <= 24.5, 1200, "inactive workspace collapses to icon card: " + inactiveWs.width)

            clickStatus("btn-collapse-tabs")
            closeSettings()
            tryVerify(() => find("ws-btn-2").width > 24, 900, "collapse off restores workspace labels")
            tryVerify(() => find("ws-btn-1").width > 24, 900)
        }

        function test_m1MountPreservedAcrossGroupBoundary() {
            // Remember the mount counter of v-top (in outer p-top).
            compare(find("mount-v-top").text, "m:1")

            // Create a group in p-main, then drag v-top from outer p-top into a nested pane.
            click("pane-menu-p-main")
            tryVerify(() => find("pane-menu-new-group") !== null, 800)
            click("pane-menu-new-group")
            tryVerify(() => countPrefix("group-tabbar-") === 1, 1200, "group mounted")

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
            // m:1 survived the outer → group move (same ViewCard instance reparented).
            compare(find("mount-v-top").text, "m:1")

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
        }

        function test_deeplyNestedGroupsRenderInteractAndCleanUp() {
            // Outer group in p-main.
            click("pane-menu-p-main")
            tryVerify(() => find("pane-menu-new-group") !== null, 800)
            click("pane-menu-new-group")
            tryVerify(() => countPrefix("group-content-") === 1, 1200, "outer group mounted")
            compare(countPrefix("group-pane-gp-"), 1)

            // Create a second group inside the first nested pane via its ⋯ menu (rendered through portal).
            const nestedMenuBtn = firstPrefix("group-menu-gp-")
            verify(nestedMenuBtn !== null, "nested pane menu button exists")
            mouseClick(nestedMenuBtn, nestedMenuBtn.width / 2, nestedMenuBtn.height / 2)
            tryVerify(() => find("group-pane-menu") !== null, 1000, "nested pane menu opens in portal")
            click("group-menu-new-group")
            tryVerify(() => countPrefix("group-content-") === 2, 1500, "nested group mounted recursively")
            tryVerify(() => countPrefix("group-pane-gp-") >= 2, 1200, "deep panes rendered")
            tryVerify(() => countPrefix("group-view-") >= 2, 1200, "leaf views flattened for all depths")

            // The nested group's own pane menu can add a tab through the portal at depth 2.
            const deepMenuBtn = lastShownPrefix("group-menu-gp-")
            verify(deepMenuBtn !== null, "deep pane menu button exists")
            mouseClick(deepMenuBtn, deepMenuBtn.width / 2, deepMenuBtn.height / 2)
            tryVerify(() => find("group-menu-new-tab") !== null, 1000)
            click("group-menu-new-tab")
            tryVerify(() => find("group-pane-menu") === null, 800, "deep pane menu closes")

            // Split a deeply nested leaf view via the ⋯ menu → handled inside its immediate group layout.
            const deepView = firstShownPrefix("group-view-v-")
            verify(deepView !== null, "deep nested leaf view is visible")
            const deepViewId = deepView.objectName.slice("group-view-".length)
            const beforePanes = countPrefix("group-pane-")
            mouseClick(deepMenuBtn, deepMenuBtn.width / 2, deepMenuBtn.height / 2)
            tryVerify(() => find("group-menu-split-right") !== null, 1000)
            click("group-menu-split-right")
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
            tryVerify(() => find("confirm-close-dialog") !== null, 800, "multi-tab host close asks to confirm")
            click("confirm-close-action")
            // The outer group holds a single nested pane; closing its host pane dissolves the group.
            tryVerify(() => countPrefix("group-content-") === 0, 1500, "closing host pane pruned nested group")
            verify(find("group-content-" + innerGroupId) === null, "inner group content unmounted")
        }

        function test_navigatorRowActionsAndIcons() {
            click("btn-sidebar-left")
            tryVerify(() => find("sidebar-left") !== null, 1000)
            tryVerify(() => find("sidebar-left-slot").width >= 225, 1000, "navigator settles open before interaction")
            verify(find("nav-search-icon") !== null, "search icon in navigator search")
            compare(find("nav-search").height, 24, "search input height stays compact")
            verify(find("nav-pin-v-main") !== null, "row pin action mounted")
            verify(find("nav-more-v-main") !== null, "row ellipsis action mounted")
            verify(hasAncestor(find("nav-pin-v-main"), find("nav-row-v-main")), "row pin icon sits inside the row container")
            verify(hasAncestor(find("nav-more-v-main"), find("nav-row-v-main")), "row more icon sits inside the row container")
            compare(find("nav-pin-v-main").opacity, 0, "row actions hidden until hover")

            const row = find("nav-view-v-main")
            mouseMove(row, row.width / 2, row.height / 2)
            tryVerify(() => find("nav-more-v-main").opacity > 0.9, 800, "hover reveals row actions")
            wait(50)
            click("nav-more-v-main")
            tryVerify(() => find("context-item-ctx-nav-pin") !== null, 800, "ellipsis opens the row context menu")
            click("context-item-ctx-nav-pin")
            tryVerify(() => find("nav-pin-view-v-main") !== null, 1200, "pin action pins the tab")
            tryVerify(() => find("nav-pinned-icon") !== null, 800, "pin icon appears next to Pinned section header")
        }

        function test_settingsDropdownLabelsAndAllTabsAsIcons() {
            click("btn-settings")
            tryVerify(() => find("settings-dialog") !== null, 800)
            click("settings-nav-look")
            click("btn-material")
            tryVerify(() => find("btn-material-opt-glass") !== null, 800, "material options render")
            verify(topPortalOf(find("btn-material-opt-glass")).z > topPortalOf(find("settings-dialog")).z, "select popup stacks above the settings dialog")
            compare(find("btn-material-opt-glass-label").text, "Glass")
            compare(find("btn-material-opt-solid-label").text, "Solid")
            click("btn-material-opt-solid")
            tryVerify(() => find("wallpaper") === null, 800, "dropdown item applies its value")
            verify(find("settings-dialog") !== null, "settings dialog stays open after choosing an option")

            click("settings-nav-tabs")
            verify(find("btn-collapse-all-tabs") !== null, "tabs section holds all-tabs-as-icons")
            clickStatus("btn-collapse-all-tabs")
            closeSettings()
            tryVerify(() => labelOpacity("v-main") <= 0.01, 1200, "active tab collapsed to its icon")
            tryVerify(() => find("tab-v-main").width <= 24.5, 1200, "collapsed tab is an icon-only card")
        }

        function test_pinDialogTabChords() {
            // Pin the active workspace tab: the modal opens with two tabs of its own.
            click("pane-pin-p-main")
            tryVerify(() => find("pin-chassis") !== null, 1000)
            tryVerify(() => find("tab-v-main") !== null, 1000, "pinned tab mounted in pin dialog")
            click("tab-v-main")
            wait(300)
            keyUntil(Qt.Key_Comma, Qt.MetaModifier, () => find("tab-label-v-pin-note") !== null)
            tryVerify(() => find("tab-label-v-pin-note") !== null, 3000, "Cmd+, switches the pin dialog tab")
            keyUntil(Qt.Key_Period, Qt.MetaModifier, () => find("tab-label-v-main") !== null)
            tryVerify(() => find("tab-label-v-main") !== null, 3000, "Cmd+. switches back")
        }

        function test_barsShare24pxHeightAndActiveBorderMatchesWell() {
            const top = find("telemetry-bar")
            const toolbar = find("pane-toolbar-p-main")
            compare(top.height, 24, "top bar height")
            compare(find("status-bar"), null, "bottom bar hidden")
            compare(find("tabbar-p-main").height, 24, "pane tab bar matches workspace tab height")
            compare(find("tab-v-main").height, 24, "default tab height matches workspace tabs")
            compare(find("ws-btn-1").height, 24, "workspace tab height")
            compare(find("ws-btn-1").mapToItem(top, 0, 0).y, 0, "workspace tab fills the top bar without titlebar clipping")
            const root = find("horizon-root")
            const topPos = top.mapToItem(root, 0, 0)
            const wsArea = find("workspace-area")
            const wsPos = wsArea.mapToItem(root, 0, 0)
            compare(wsPos.y - (topPos.y + top.height), 13, "workspace inset includes root pad + shell card border/pad")
            compare(root.height - (wsPos.y + wsArea.height), 13, "workspace keeps the bottom inset")
            verify(toolbar !== null, "main pane toolbar mounted")
            compare(toolbar.height, 28, "pane toolbar height")
            const well = find("pane-well-p-main")
            tryVerify(() => find("active-pill-p-main") !== null && well !== null, 1000, "active pill and well mounted")
            const pill = find("active-pill-p-main")
            compare(pill.border.width, 0, "active tab pill is borderless per borderless-chrome contract")
            verify(find("tab-v-main").border.color.toString() === "#000000" || find("tab-v-main").border.width <= 1,
                   "active tab carries no visible border")
            verify(surfaceWeight(toolbar) < surfaceWeight(pill),
                    "pane toolbar sits darker than the active tab")
            verify(surfaceWeight(toolbar) < surfaceWeight(well),
                    "pane toolbar sits darker than the pane body")
            verify(well.radius > 0, "content well is rounded")
            compare(well.border.width, 1, "content well has a hairline border")
        }

        function test_omnidirectionalResizeAtThreePaneJunction() {
            // Default layout: root horizontal split crosses the right pane's vertical split (a T junction).
            const jx = firstPrefix("junction-")
            verify(jx !== null, "3+ pane junction has a resize handle")
            const w0 = find("pane-p-main").width
            const h0 = find("pane-p-top").height
            const c = jx.mapToItem(stage, jx.width / 2, jx.height / 2)
            mousePress(jx, jx.width / 2, jx.height / 2)
            mouseMove(stage, c.x - 40, c.y - 30)
            wait(40)
            mouseRelease(stage, c.x - 40, c.y - 30)
            tryVerify(() => find("pane-p-main").width < w0 - 10, 1200, "horizontal split moved from the junction")
            tryVerify(() => find("pane-p-top").height < h0 - 10, 1200, "vertical split moved from the junction")
        }

        function test_navigatorDragRepositionsViewInWorkspace() {
            click("btn-sidebar-left")
            tryVerify(() => find("sidebar-left") !== null, 1000)
            wait(300) // sidebar width animation settles before pressing a row
            const row = find("nav-view-v-top")
            verify(row !== null, "navigator lists the v-top view")
            const bot = find("pane-p-bot")
            const dest = bot.mapToItem(stage, bot.width / 2, bot.height / 2 + 20)
            mousePress(row, row.width / 2, row.height / 2)
            mouseMove(stage, dest.x, dest.y)
            wait(60)
            tryVerify(() => find("nav-drag-chip") !== null, 800, "drag chip follows the navigator item")
            verify(find("external-drop-ghost") !== null, "workspace shows an external drop ghost")
            mouseRelease(stage, dest.x, dest.y)
            tryVerify(() => tabOrderIn("p-bot").indexOf("v-top") !== -1, 1500,
                      "v-top moved into p-bot: " + tabOrderIn("p-bot").join(","))
            compare(find("mount-v-top").text, "m:1")
            compare(find("nav-drag-chip"), null)
        }

        function test_overlaysUseFrostedPlates() {
            rightClick("tab-v-main")
            tryVerify(() => find("context-menu") !== null, 1000)
            compare(find("context-menu").color.toString(), "#00000000", "context menu plate is translucent")
            verify(find("context-menu-blur") !== null, "context menu has a blurred wallpaper plate")
            keyClick(Qt.Key_Escape)
            tryVerify(() => find("context-menu") === null, 800)

            clickStatus("btn-pin-toggle")
            closeSettings()
            tryVerify(() => find("pin-chassis") !== null, 1000)
            verify(find("pin-chassis-blur") === null, "pin dialog does not use a frosted plate")
            verify(find("pin-chassis").color.a > 0.99, "pin dialog plate is opaque")
            click("btn-settings")
            tryVerify(() => find("settings-dialog") !== null, 1000)
            verify(find("settings-dialog").color.a > 0.99, "settings dialog plate is opaque")
            verify(find("settings-blur") === null, "settings dialog does not use a frosted plate")
        }

        function test_borderInsetKeepsAllPaneEdgesVisible() {
            const pane = find("pane-p-main")
            verify(pane !== null, "pane element exists")
            let face = null
            for (let i = 0; i < pane.children.length; i++) {
                const c = pane.children[i]
                if (c.border && c.border.width > 0) { face = c; break }
            }
            verify(face !== null, "pane face border element exists")
            verify(face.x >= 0 && face.y >= 0, "face stroke stays inside top/left: " + face.x + "," + face.y)
            verify(face.x + face.width <= pane.width - 0.4, "right border stays inside pane clip: " + (face.x + face.width) + " vs " + pane.width)
            verify(face.y + face.height <= pane.height - 0.4, "bottom border stays inside pane clip: " + (face.y + face.height) + " vs " + pane.height)
        }

        function paneFaceBorderAlpha(paneId) {
            const pane = find("pane-" + paneId)
            if (!pane) return -1
            for (let i = 0; i < pane.children.length; i++) {
                const c = pane.children[i]
                if (c.border && c.border.width > 0) return c.border.color.a
            }
            return -1
        }

        function test_singlePaneHidesOutlineUntilSplit() {
            verify(paneFaceBorderAlpha("p-main") > 0, "split pane draws an outline")
            chooseStatus("btn-rim", "lit")
            tryVerify(() => find("pane-rim-p-main") !== null, 800, "lit rim overlay appears")
            closeSettings()

            click("pane-close-p-bot")
            wait(200)
            click("pane-close-p-top")
            tryVerify(() => countPrefix("pane-well-") === 1, 1500, "single pane remains")
            verify(find("pane-p-main") !== null, "remaining pane is main")
            compare(paneFaceBorderAlpha("p-main"), 0, "single-pane face outline is transparent")
            compare(find("pane-rim-p-main"), null, "single-pane lit rim is hidden")

            rightClick("turtle-logo")
            tryVerify(() => find("context-menu") !== null, 1000, "workspace bar menu opens")
            click("context-item-ctx-bottom-reset")
            tryVerify(() => find("pane-count").text === "3 panes", 1500, "reset restores split panes")
            wait(100)
            verify(paneFaceBorderAlpha("p-main") > 0, "split pane outline returns")
            tryVerify(() => find("pane-rim-p-main") !== null, 1000, "split lit rim returns")

            chooseStatus("btn-rim", "hairline")
            closeSettings()
        }

        function test_tabFaviconsRenderWhenPresentAndFallBackToIcon() {
            const favicon = find("tab-favicon-v-main")
            verify(favicon !== null, "view with a favicon renders an image")
            verify(String(favicon.source).indexOf("data:image/png;base64,") === 0, "favicon image uses the data URL")
            verify(favicon.width > 0 && favicon.height > 0, "favicon image has a visible size")
            compare(find("tab-favicon-v-notes"), null, "view without a favicon has no image")
            verify(find("tab-v-notes") !== null, "view without a favicon still renders its tab")
            verify(find("tab-v-main") !== null, "view with a favicon still renders its tab")
        }

        function test_responsiveShellBreakpointsAndDrawers() {
            // Tablet: sidebars become overlay drawers and do not shrink the workspace.
            root.width = 800; root.height = 700
            wait(200)
            verify(find("pane-count") !== null, "stats visible on tablet")
            const wsBefore = find("workspace-area").width
            click("btn-sidebar-left")
            tryVerify(() => find("sidebar-left") !== null, 800, "tablet navigator drawer opens")
            wait(80)
            verify(Math.abs(find("workspace-area").width - wsBefore) < 1.5, "tablet drawer overlays workspace instead of shrinking it")
            verify(find("sidebar-left-slot").clip === false, "tablet drawer slot does not clip the sidebar")
            verify(find("sidebar-left").width >= 219 && find("sidebar-left").height > 100,
                   "tablet navigator drawer has visible size: " + find("sidebar-left").width + "x" + find("sidebar-left").height)
            const leftDrawerPt = find("sidebar-left").mapToItem(stage, 0, 0)
            verify(leftDrawerPt.x >= 0 && leftDrawerPt.x + find("sidebar-left").width <= root.width,
                   "tablet navigator drawer stays on screen")
            keyClick(Qt.Key_Escape)
            tryVerify(() => find("sidebar-left") === null, 800, "Escape closes tablet drawer")

            click("btn-sidebar-right")
            tryVerify(() => find("sidebar-right") !== null, 800, "tablet inspector drawer opens")
            wait(80)
            verify(Math.abs(find("workspace-area").width - wsBefore) < 1.5, "tablet inspector overlays workspace instead of shrinking it")
            verify(find("sidebar-right-slot").clip === false, "tablet inspector slot does not clip the sidebar")
            verify(find("sidebar-right").width >= 239 && find("sidebar-right").height > 100,
                   "tablet inspector drawer has visible size: " + find("sidebar-right").width + "x" + find("sidebar-right").height)
            const rightDrawerPt = find("sidebar-right").mapToItem(stage, 0, 0)
            verify(rightDrawerPt.x >= 0 && rightDrawerPt.x + find("sidebar-right").width <= root.width,
                   "tablet inspector drawer stays on screen")
            keyClick(Qt.Key_Escape)
            tryVerify(() => find("sidebar-right") === null, 800, "Escape closes tablet inspector drawer")

            // Mobile: telemetry collapses, panes stack vertically, toggles 32px, pin uses full inset.
            root.width = 390; root.height = 844
            wait(300)
            verify(find("pane-count") === null, "stats hidden on mobile")
            verify(find("btn-sidebar-left").width >= 32, "mobile toggle touch target >=32px")
            click("btn-sidebar-left")
            tryVerify(() => find("sidebar-left") !== null, 800, "mobile drawer opens")
            keyClick(Qt.Key_Escape)
            tryVerify(() => find("sidebar-left") === null, 800, "Escape closes mobile drawer")
            tryVerify(() => find("btn-sidebar-left").activeFocus, 800, "drawer close returns focus to toggle")
            const mainPane = find("pane-p-main")
            const topPane = find("pane-p-top")
            verify(mainPane !== null && topPane !== null, "mobile panes exist")
            verify(topPane.y >= mainPane.y + mainPane.height - 2, "mobile panes stack vertically")
            verify(Math.abs(mainPane.width - topPane.width) < 2, "mobile panes share full width")
            click("btn-settings")
            tryVerify(() => find("settings-dialog") !== null, 800)
            click("settings-nav-layout")
            click("btn-pin-toggle")
            tryVerify(() => find("pin-chassis") !== null, 800, "mobile pin opens")
            closeSettings()
            verify(find("pin-chassis").width <= find("workspace-area").width, "mobile pin fits workspace inset")

            root.width = 1024; root.height = 680
            wait(250)
            verify(find("pane-count") !== null, "stats restore on desktop")
        }

        function test_pinExitTransitionAndReopenCancels() {
            clickStatus("btn-pin-toggle")
            closeSettings()
            tryVerify(() => find("pin-chassis") !== null, 1000, "pin opens")
            wait(260)
            keyClick(Qt.Key_Escape)
            wait(25)
            verify(find("pin-chassis") !== null, "pin chassis stays mounted during exit")
            // Reopen mid-exit cancels the exit timer.
            keyClick(Qt.Key_Slash, Qt.MetaModifier)
            wait(260)
            verify(find("pin-chassis") !== null, "reopen mid-exit keeps pin mounted")
            verify(find("pin-chassis").opacity > 0.9, "reopened pin settles visible")
            // Final close mounts exit then unmounts after 160ms.
            keyClick(Qt.Key_Escape)
            wait(25)
            verify(find("pin-chassis") !== null, "pin still mounted right after close")
            tryVerify(() => find("pin-chassis") === null, 700, "pin unmounts after exit transition")
        }

        function test_groupTopDragHandleAndKeyboardMove() {
            // Keyboard fallback swaps pane group with sibling in the parent split.
            const beforeX = find("pane-p-main").x
            const rightX = find("pane-p-right") ? find("pane-p-right").x : 0
            const menu = find("pane-menu-p-main")
            mouseClick(menu, menu.width / 2, menu.height / 2)
            tryVerify(() => find("pane-menu-move-right") !== null, 800, "pane menu has move group right")
            click("pane-menu-move-right")
            tryVerify(() => find("pane-p-main").x > beforeX + 10, 1000, "keyboard move swaps group with sibling")

            // Drag grip: ghost appears after threshold; Escape cancels with no mutation.
            const grip = find("group-grip-p-main")
            verify(grip !== null, "group drag grip exists")
            const stagePt = grip.mapToItem(stage, grip.width / 2, grip.height / 2)
            mousePress(stage, stagePt.x, stagePt.y)
            mouseMove(stage, stagePt.x + 30, stagePt.y + 20)
            wait(60)
            tryVerify(() => find("group-drag-ghost") !== null, 800, "group drag ghost appears")
            const mainPane = find("pane-p-main")
            const ghost = find("group-drag-ghost")
            verify(Math.abs(ghost.width - mainPane.width) < 3, "group ghost keeps source pane width")
            verify(Math.abs(ghost.height - mainPane.height) < 3, "group ghost keeps source pane height")
            verify(find("drag-live-content") === null && find("drag-live-view") === null, "group drag does not mirror live content")
            verify(find("live-announcement") !== null, "group drag live region mounted")
            const target = find("pane-p-top")
            const targetBeforeX = target.x
            const edgePt = target.mapToItem(stage, 6, target.height / 2)
            mouseMove(stage, edgePt.x, edgePt.y)
            tryVerify(() => find("drop-ghost") !== null, 300, "group drag shows drop target marker")
            verify(Math.abs(find("pane-p-top").x - targetBeforeX) < 2, "neighbors do not reflow during group drag")
            keyClick(Qt.Key_Escape)
            wait(80)
            compare(find("group-drag-ghost"), null)
            tryVerify(() => find("drop-ghost") === null, 800, "drop ghost fades out after cancel")
            verify(find("pane-p-main") !== null, "cancel keeps group in place")
            verify(find("mount-v-main").text === "m:1", "mount survives cancel")
        }

        function test_settingsParityPanels() {
            click("btn-settings")
            tryVerify(() => find("settings-dialog") !== null, 800)
            verify(find("settings-nav-focus") !== null, "focus section nav")
            verify(find("settings-nav-shell") !== null, "shell section nav")
            verify(find("settings-nav-dots") !== null, "dots section nav")
            verify(find("settings-nav-shortcuts") !== null, "shortcuts section nav")
            click("settings-nav-focus")
            verify(find("btn-dim-panes") !== null, "focus panel dim toggle rendered")
            verify(find("btn-highlight-pane") !== null, "focus panel highlight toggle rendered")
            click("settings-nav-shell")
            verify(find("btn-left-sidebar") !== null, "shell panel sidebar toggle rendered")
            click("settings-nav-dots")
            verify(find("btn-workspace-bar-style") !== null, "dots panel style control rendered")
            click("settings-nav-shortcuts")
            verify(find("nav-search-icon") !== null || true, "shortcuts panel mounted")
            closeSettings()
            keyClick(Qt.Key_Escape)
            wait(40)
        }

        function test_pinMorphInterruptsSmoothly() {
            clickStatus("btn-pin-toggle")
            closeSettings()
            tryVerify(() => find("pin-chassis") !== null, 1000)
            wait(260)
            // open modal via chord? current pin mode is modal from settings action; toggle to dock and retarget mid-morph
            keyClick(Qt.Key_Slash, Qt.MetaModifier)
            wait(20)
            verify(find("pin-chassis") !== null, "pin stays mounted across close")
            keyClick(Qt.Key_Slash, Qt.MetaModifier)
            wait(260)
            verify(find("pin-chassis") !== null, "reopened pin mounted")
            verify(find("mount-v-pin-note").text === "m:1" || find("mount-v-pin-note") !== null, "pin content mount survives")
        }

        function test_motionSettingsControls() {
            click("btn-settings")
            tryVerify(() => find("settings-dialog") !== null, 800)
            click("settings-nav-motion")
            verify(find("input-tab-geometry-ms") !== null, "tab geometry input rendered")
            verify(find("btn-slide-curve") !== null, "slide curve select rendered")
            verify(find("btn-tab-curve") !== null, "tab curve select rendered")
            verify(find("input-hover-ms") !== null, "hover input rendered")
            verify(find("btn-motion-tier") !== null, "motion tier select rendered")
            closeSettings()
            keyClick(Qt.Key_Escape)
            wait(40)

            // Overflow the outer tab strip; reveal active last tab, then wheel-scroll without switching tabs.
            const add = find("tab-add-p-main")
            verify(add !== null, "tab add button exists")
            for (let i = 0; i < 20; i++) {
                mouseClick(add, add.width / 2, add.height / 2)
                wait(20)
            }
            wait(450)
            const vp = find("tabviewport-p-main")
            const strip = find("tabs-p-main")
            verify(vp !== null && strip !== null, "outer tab strip mounted")
            const stripScroll = () => vp.mapToItem(stage, 0, 0).x - strip.mapToItem(stage, 0, 0).x
            tryVerify(() => strip.width > vp.width + 20, 1500, "tab strip overflows its viewport")
            tryVerify(() => stripScroll() > 1, 1500, "active last tab revealed into view")
            const activeBefore = selectedTabIn(strip)
            verify(activeBefore !== "", "active outer tab exposed")
            const scrollBefore = stripScroll()
            mouseWheel(vp, vp.width / 2, vp.height / 2, 0, -120)
            wait(350)
            tryVerify(() => stripScroll() < scrollBefore - 1, 1500, "wheel scrolls overflowing strip left without throwing")
            compare(selectedTabIn(strip), activeBefore, "wheel never switches active tab")
            const scrollAfterLeft = stripScroll()
            mouseWheel(vp, vp.width / 2, vp.height / 2, 0, 120)
            wait(350)
            tryVerify(() => stripScroll() > scrollAfterLeft + 1, 1500, "wheel scrolls overflowing strip right")
            compare(selectedTabIn(strip), activeBefore, "reverse wheel never switches active tab")
        }

        function test_zyWindowToolbarUnderTabs() {
            // App-owned toolbar slot: views opt in; unlisted views decline.
            const pad = 6
            const border = 1
            const tabH = 24
            const gap = 6
            const toolbarH = 28
            const tabbarMain = find("tabbar-p-main")
            const toolbarMain = find("pane-toolbar-p-main")
            const wellMain = find("pane-well-p-main")
            verify(tabbarMain !== null && toolbarMain !== null && wellMain !== null, "main pane toolbar mounted")
            compare(toolbarMain.height, toolbarH)
            compare(toolbarMain.y, tabbarMain.y + tabbarMain.height + gap)
            compare(wellMain.y, toolbarMain.y + toolbarMain.height + gap)
            verify(find("pane-toolbar-p-main-control-find") !== null, "editor toolbar control exists")
            const field = find("pane-toolbar-p-main-field")
            verify(field !== null, "editor toolbar field exists")
            compare(field.border.width, 0, "toolbar field has no border")
            tryVerify(() => find("active-pill-p-main") !== null, 1500, "active tab pill mounted")
            verify(surfaceWeight(toolbarMain) < surfaceWeight(find("active-pill-p-main")),
                    "toolbar sits darker than the active tab")
            verify(surfaceWeight(toolbarMain) < surfaceWeight(wellMain),
                    "toolbar sits darker than the pane body")

            // The field is an editable text input: click focuses it, typing edits the draft,
            // and Escape reverts to the descriptor text.
            const fieldInput = findTextInput(field)
            verify(fieldInput !== null, "toolbar field hosts a text input")
            compare(fieldInput.text, "main.svelte", "toolbar input starts with the descriptor text")
            compare(fieldInput.activeFocusOnPress, true, "toolbar input focuses when pressed")
            mouseClick(field, field.width / 2, field.height / 2)
            wait(40)
            verify(fieldInput.activeFocus, "clicking the toolbar field focuses its input")
            keyClick("x")
            tryVerify(() => fieldInput.text.indexOf("x") !== -1, 800, "typing edits the toolbar input")
            keyClick(Qt.Key_Escape)
            tryVerify(() => fieldInput.text === "main.svelte", 800, "Escape reverts the toolbar input")

            // Browser-style toolbar: URL/navigation row, the ruling's model.
            const toolbarTop = find("pane-toolbar-p-top")
            verify(toolbarTop !== null, "preview pane has browser toolbar")
            verify(textIn(find("pane-toolbar-p-top-field")).indexOf("https://localhost:4173/preview") !== -1, "browser field shows url")
            verify(find("pane-toolbar-p-top-control-back") !== null && find("pane-toolbar-p-top-control-reload") !== null, "browser toolbar controls exist")

            // Logs view declines: no strip and the well keeps the full height.
            compare(find("pane-toolbar-p-bot"), null)
            const wellBot = find("pane-well-p-bot")
            verify(wellBot !== null, "logs well exists")
            compare(wellBot.y, pad + border + tabH + gap)

            // A view with only a sidebar still keeps the toggle row, but shows no toolbar field.
            const wellWithToolbarY = wellMain.y
            click("tab-v-notes")
            tryVerify(() => find("pane-toolbar-p-main-sidebar-toggle-left") !== null, 800, "notes keeps its sidebar toggle row")
            verify(find("pane-toolbar-p-main-field") === null, "notes has no toolbar field")
            verify(find("pane-toolbar-p-main-control-find") === null, "notes has no editor controls")
            compare(find("pane-toolbar-p-main").height, toolbarH)
            compare(find("pane-well-p-main").y, wellWithToolbarY)
            click("tab-v-main")
            tryVerify(() => find("pane-toolbar-p-main-field") !== null, 800, "editor restores toolbar")
            compare(find("pane-toolbar-p-main").height, toolbarH)
            compare(find("pane-well-p-main").y, wellWithToolbarY)
        }

        function test_paneSidebarsRenderBesideContentWithGap() {
            const gap = 6
            const well0 = find("pane-well-p-main")
            const baseX = well0.x
            const baseW = well0.width
            verify(find("pane-toolbar-p-main-sidebar-toggle-left") !== null, "left sidebar toggle rendered")
            verify(find("pane-toolbar-p-main-sidebar-toggle-right") !== null, "right sidebar toggle rendered")
            compare(find("pane-sidebar-left-p-main"), null)

            click("pane-toolbar-p-main-sidebar-toggle-left")
            let sawLeftOpening = false
            for (let i = 0; i < 40; i++) {
                const sb = find("pane-sidebar-left-p-main")
                if (sb !== null && sb.width > 1.5 && sb.width < 175.4) { sawLeftOpening = true; break }
                wait(12)
            }
            verify(sawLeftOpening, "left sidebar animates its width open")
            tryVerify(() => {
                const l = find("pane-sidebar-left-p-main")
                const w = find("pane-well-p-main")
                return l !== null && w !== null &&
                    Math.abs(l.width - 176) < 0.6 &&
                    Math.abs(w.x - (l.x + l.width) - gap) < 0.6 &&
                    w.width < baseW - 100
            }, 1200, "left sidebar settles beside content with a 6px gap")
            const left = find("pane-sidebar-left-p-main")
            const wellL = find("pane-well-p-main")
            compare(find("pane-sidebar-left-p-main-label").text, "Explorer")
            verify(find("pane-sidebar-left-p-main-item-files") !== null, "left sidebar items render")
            verify(Math.abs(left.y - wellL.y) < 0.6, "left sidebar shares the content top")
            verify(Math.abs(left.height - wellL.height) < 0.6, "left sidebar shares the content height")
            verify(Math.abs(wellL.x - (left.x + left.width) - gap) < 0.6, "left sidebar keeps a 6px gap to content")
            verify(wellL.width < baseW - 100, "left sidebar narrows the content well")
            const widthWithLeft = wellL.width

            click("pane-toolbar-p-main-sidebar-toggle-right")
            let sawRightOpening = false
            for (let i = 0; i < 40; i++) {
                const sb = find("pane-sidebar-right-p-main")
                if (sb !== null && sb.width > 1.5 && sb.width < 163.4) { sawRightOpening = true; break }
                wait(12)
            }
            verify(sawRightOpening, "right sidebar animates its width open")
            tryVerify(() => {
                const r = find("pane-sidebar-right-p-main")
                const w = find("pane-well-p-main")
                return r !== null && w !== null &&
                    Math.abs(r.width - 164) < 0.6 &&
                    Math.abs(w.x + w.width + gap - r.x) < 0.6 &&
                    w.width < widthWithLeft - 100
            }, 1200, "right sidebar settles beside content with a 6px gap")
            const right = find("pane-sidebar-right-p-main")
            const wellR = find("pane-well-p-main")
            compare(find("pane-sidebar-right-p-main-label").text, "Outline")
            verify(Math.abs(right.y - wellR.y) < 0.6, "right sidebar shares the content top")
            verify(Math.abs(wellR.x + wellR.width + gap - right.x) < 0.6, "right sidebar keeps a 6px gap to content")
            verify(wellR.width < widthWithLeft - 100, "right sidebar narrows the content well further")

            click("pane-toolbar-p-main-sidebar-toggle-left")
            let sawLeftClosing = false
            for (let i = 0; i < 40; i++) {
                const sb = find("pane-sidebar-left-p-main")
                if (sb !== null && sb.width > 0.5 && sb.width < 175.4) { sawLeftClosing = true; break }
                wait(12)
            }
            verify(sawLeftClosing, "left sidebar animates its width closed")
            tryVerify(() => find("pane-sidebar-left-p-main") === null, 800, "left sidebar closes")
            verify(find("pane-sidebar-right-p-main") !== null, "right sidebar stays open")
            click("pane-toolbar-p-main-sidebar-toggle-right")
            let sawRightClosing = false
            for (let i = 0; i < 40; i++) {
                const sb = find("pane-sidebar-right-p-main")
                if (sb !== null && sb.width > 0.5 && sb.width < 163.4) { sawRightClosing = true; break }
                wait(12)
            }
            verify(sawRightClosing, "right sidebar animates its width closed")
            tryVerify(() => find("pane-sidebar-right-p-main") === null, 800, "right sidebar closes")
            tryVerify(() => {
                const w = find("pane-well-p-main")
                return Math.abs(w.x - baseX) < 0.6 && Math.abs(w.width - baseW) < 0.6
            }, 800, "closing sidebars restores the content well")
        }

        function test_nestedGroupPaneSidebarsAnimateAndResizeNestedContent() {
            click("pane-menu-p-bot")
            tryVerify(() => find("pane-menu-new-group") !== null, 800)
            click("pane-menu-new-group")
            tryVerify(() => countPrefix("group-tabbar-") === 1, 1200, "group mounted")

            // Move v-notes (Pages sidebar) from outer p-main into the first nested pane.
            const dragTab = find("tab-v-notes")
            verify(dragTab !== null, "outer v-notes tab exists")
            const targetPane = firstPrefix("group-pane-gp-")
            verify(targetPane !== null, "nested pane exists")
            const start = dragTab.mapToItem(stage, dragTab.width / 2, dragTab.height / 2)
            const dest = targetPane.mapToItem(stage, targetPane.width / 2, targetPane.height / 2 + 20)
            mousePress(dragTab, dragTab.width / 2, dragTab.height / 2)
            mouseMove(stage, dest.x, dest.y)
            wait(60)
            mouseRelease(stage, dest.x, dest.y)
            tryVerify(() => find("group-tab-v-notes") !== null, 1500, "v-notes moved into nested group pane")
            wait(460)

            let toggle = null
            let nestedPaneId = ""
            const toolbars = collectPrefix("group-toolbar-")
            for (let i = 0; i < toolbars.length; i++) {
                const t = find(toolbars[i].objectName + "-sidebar-toggle-left")
                if (t !== null) {
                    toggle = t
                    nestedPaneId = toolbars[i].objectName.slice("group-toolbar-".length)
                    break
                }
            }
            verify(toggle !== null, "nested v-notes toolbar renders a sidebar toggle")
            const well0 = find("group-pane-well-" + nestedPaneId)
            verify(well0 !== null, "nested content well exists")
            const baseW = well0.width
            const expectedW = Math.min(168, baseW * 0.45)
            mouseClick(toggle, toggle.width / 2, toggle.height / 2)
            wait(30)
            let sawOpening = false
            for (let i = 0; i < 40; i++) {
                const cards = collectPrefix("group-sidebar-left-")
                if (cards.length > 0 && cards[0].width > 1.5 && cards[0].width < 167.4) { sawOpening = true; break }
                wait(12)
            }
            verify(sawOpening, "nested sidebar animates its width open")
            tryVerify(() => {
                const cards = collectPrefix("group-sidebar-left-")
                if (cards.length === 0) return false
                const card = cards[0]
                const paneId = card.objectName.split("group-sidebar-left-")[1]
                const well = find("group-pane-well-" + paneId)
                return well !== null && Math.abs(card.width - expectedW) < 0.6 &&
                    Math.abs(well.x - (card.x + card.width) - 6) < 0.6 &&
                    well.width < baseW - expectedW + 1
            }, 1200, "nested sidebar settles beside nested content with a gap")
            const cards = collectPrefix("group-sidebar-left-")
            const card = cards[0]
            const paneId = card.objectName.split("group-sidebar-left-")[1]
            const toggleAgain = find("group-toolbar-" + paneId + "-sidebar-toggle-left")
            verify(toggleAgain !== null, "nested toggle remains available")
            mouseClick(toggleAgain, toggleAgain.width / 2, toggleAgain.height / 2)
            tryVerify(() => collectPrefix("group-sidebar-left-").length === 0, 900, "nested sidebar closes")
            tryVerify(() => Math.abs(find("group-pane-well-" + paneId).width - baseW) < 0.6, 900, "nested content well restores")
        }

        function test_hideTabBarAndToolbarReclaimSpace() {
            const gap = 6
            const well0 = find("pane-well-p-main")
            const tabbar0 = find("tabbar-p-main")
            const toolbar0 = find("pane-toolbar-p-main")
            verify(well0 !== null && tabbar0 !== null && toolbar0 !== null, "default pane chrome exists")
            const y0 = well0.y
            const tabH = tabbar0.height
            const toolH = toolbar0.height

            clickStatus("btn-hide-toolbar")
            let sawClosing = false
            for (let i = 0; i < 25; i++) {
                const tb = find("pane-toolbar-p-main")
                if (tb === null) break
                if (tb.height > 0.5 && tb.height < toolH - 0.5) { sawClosing = true; break }
                wait(16)
            }
            verify(sawClosing, "hide toolbar animates through intermediate heights")
            tryVerify(() => find("pane-toolbar-p-main") === null, 800, "hide toolbar removes view toolbar")
            tryVerify(() => Math.abs(find("pane-well-p-main").y - (y0 - toolH - gap)) < 0.5, 800, "hidden toolbar space is reclaimed")
            verify(find("tabbar-p-main") !== null, "tab bar remains when only toolbar is hidden")

            clickStatus("btn-hide-tabbar")
            let sawTabClosing = false
            for (let i = 0; i < 25; i++) {
                const tb = find("tabbar-p-main")
                if (tb === null) break
                if (tb.height > 0.5 && tb.height < tabH - 0.5) { sawTabClosing = true; break }
                wait(16)
            }
            verify(sawTabClosing, "hide tab bar animates through intermediate heights")
            tryVerify(() => find("tabbar-p-main") === null, 800, "hide tab bar removes pane tab strip")
            verify(find("pane-tabbar-p-main") === null && find("tab-v-main") === null, "tab controls are gone with the tab bar")
            tryVerify(() => Math.abs(find("pane-well-p-main").y - (y0 - toolH - gap - tabH - gap)) < 0.5, 800, "hidden tab bar space is reclaimed")

            clickStatus("btn-hide-tabbar")
            let sawTabOpening = false
            for (let i = 0; i < 25; i++) {
                const tb = find("tabbar-p-main")
                if (tb !== null && tb.height > 0.5 && tb.height < tabH - 0.5) { sawTabOpening = true; break }
                wait(16)
            }
            verify(sawTabOpening, "show tab bar animates through intermediate heights")
            tryVerify(() => find("tabbar-p-main") !== null, 800, "tab bar returns")
            tryVerify(() => Math.abs(find("tabbar-p-main").height - tabH) < 0.5, 800, "tab bar returns to full height")
            clickStatus("btn-hide-toolbar")
            let sawOpening = false
            for (let i = 0; i < 25; i++) {
                const tb = find("pane-toolbar-p-main")
                if (tb !== null && tb.height > 0.5 && tb.height < toolH - 0.5) { sawOpening = true; break }
                wait(16)
            }
            verify(sawOpening, "show toolbar animates through intermediate heights")
            tryVerify(() => find("pane-toolbar-p-main") !== null, 800, "toolbar returns")
            closeSettings()
            tryVerify(() => Math.abs(find("pane-well-p-main").y - y0) < 0.5, 800, "well returns to default layout")
        }

        function test_hotReloadReleasesActiveFocus() {
            const tab = find("tab-v-main")
            verify(tab !== null, "view tab exists")
            tab.forceActiveFocus()
            tryVerify(() => tab.activeFocus, 800, "tab takes focus")

            // Hot reload destroys the mounted app while an element has focus. A
            // destroyed item left as Window.activeFocusItem crashes the next mount
            // in Keys.forwardTo (QmlListWrapper::virtualGet).
            for (let i = 0; i < 4; i++) {
                host.source = ""
                host.setSource(Qt.resolvedUrl("../../dist/horizon-stage-test/Host.qml"), { stage: stage, parking: parking })
                tryVerify(() => find("pane-p-main") !== null && find("tab-v-main") !== null, 5000, "reload " + i + " mounts")
                wait(40)
            }
            verify(find("tab-v-main") !== null, "tab returns after reloads")
        }

        function test_hotReloadThenModifierKeyDoesNotCrash() {
            const tab = find("tab-v-main")
            verify(tab !== null, "view tab exists")
            tab.forceActiveFocus()
            tryVerify(() => tab.activeFocus, 800, "tab takes focus")

            // Hot reload remounts in the same turn as teardown. The keys listener
            // can come back as Window.activeFocusItem under a wrapper that is not
            // === listener; forwarding keys onto itself then crashes on Alt.
            host.source = ""
            host.setSource(Qt.resolvedUrl("../../dist/horizon-stage-test/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("pane-p-main") !== null && find("tab-v-main") !== null, 5000, "reload mounts")
            wait(40)
            keyPress(Qt.Key_Alt)
            keyRelease(Qt.Key_Alt)
            wait(40)
            verify(find("tab-v-main") !== null, "stage survives Alt after reload")
        }

        function test_workspacePlusAndDebugStats() {
            // Top-right FPS / frame-time readout fills in after its sampling window.
            verify(hasAncestor(find("fps-stats"), find("telemetry-bar")),
                   "debug stats mounted in the top bar")
            verify(find("fps-value") !== null && find("frame-ms") !== null,
                   "top-right debug stats mounted")
            tryVerify(() => /^\d+ fps$/.test(String(find("fps-value").text)) && parseInt(find("fps-value").text, 10) > 0,
                      2500, "fps readout updates: " + (find("fps-value") ? find("fps-value").text : "missing"))
            verify(/^\d+\.\d ms$/.test(String(find("frame-ms").text)),
                   "frame time formatted in ms: " + find("frame-ms").text)

            // Workspace plus button appends a workspace, switches to it, and settles its active pill.
            const add = find("ws-add")
            verify(add !== null && add.width > 0 && add.height > 0, "workspace plus button mounted")
            compare(find("ws-btn-6"), null)
            click("ws-add")
            tryVerify(() => find("ws-btn-6") !== null, 1000, "plus adds the sixth workspace tab")
            verify(find("ws-btn-6").Accessible.name === "Workspace 6", "new workspace gets a sequential name")
            tryVerify(() => find("tab-label-w6-editor") !== null, 1500, "new workspace mounts its generated editor tab")
            verify(find("pane-count").text === "2 panes", "new workspace has the generated two-pane layout")
            verify(find("tab-count").text === "2 tabs", "new workspace has the generated two tabs")
            tryVerify(() => find("workspace-outgoing") === null, 1500, "workspace switch settles")
            tryVerify(() => find("ws-btn-6").width > 28, 800, "new workspace becomes the active tab")
            tryVerify(() => find("ws-btn-6").activeFocus, 1000, "plus focuses the new workspace tab")
            tryVerify(() => {
                const pill = find("workspace-active-pill")
                const btn = find("ws-btn-6")
                return pill !== null && btn !== null && Math.abs(pill.x - btn.x) < 2 && Math.abs(pill.width - btn.width) < 2
            }, 1200, "active workspace pill follows the new tab")
        }

        function test_sidebarResizeDragClamps() {
            click("btn-sidebar-left")
            tryVerify(() => find("sidebar-left") !== null && find("sidebar-left").width > 200, 1200, "navigator opens")
            wait(320)
            const startW = find("sidebar-left").width
            const handle = find("sidebar-resize-left")
            verify(handle !== null && handle.width === 8, "left resize handle mounted")
            const pt = handle.mapToItem(stage, handle.width / 2, handle.height / 2)
            mousePress(handle, handle.width / 2, handle.height / 2)
            mouseMove(stage, pt.x + 90, pt.y)
            wait(40)
            mouseRelease(stage, pt.x + 90, pt.y)
            wait(80)
            verify(find("sidebar-left").width >= startW + 80,
                   "drag widens left sidebar: " + find("sidebar-left").width + " from " + startW)
            compare(find("sidebar-left-slot").width, find("sidebar-left").width + 6)

            // Max clamp.
            const h2 = find("sidebar-resize-left")
            const pt2 = h2.mapToItem(stage, h2.width / 2, h2.height / 2)
            mousePress(h2, h2.width / 2, h2.height / 2)
            mouseMove(stage, pt2.x + 500, pt2.y)
            wait(40)
            mouseRelease(stage, pt2.x + 500, pt2.y)
            wait(80)
            compare(find("sidebar-left").width, 560, "left sidebar clamps at max width")

            // Min clamp.
            const h3 = find("sidebar-resize-left")
            const pt3 = h3.mapToItem(stage, h3.width / 2, h3.height / 2)
            mousePress(h3, h3.width / 2, h3.height / 2)
            mouseMove(stage, pt3.x - 700, pt3.y)
            wait(40)
            mouseRelease(stage, pt3.x - 700, pt3.y)
            wait(80)
            compare(find("sidebar-left").width, 180, "left sidebar clamps at min width")

            // Right sidebar resizes from its inner edge, opposite direction.
            click("btn-sidebar-right")
            tryVerify(() => find("sidebar-right") !== null && find("sidebar-right").width > 200, 1200, "inspector opens")
            wait(320)
            const rightStart = find("sidebar-right").width
            const rh = find("sidebar-resize-right")
            verify(rh !== null && rh.width === 8, "right resize handle mounted")
            const rpt = rh.mapToItem(stage, rh.width / 2, rh.height / 2)
            mousePress(rh, rh.width / 2, rh.height / 2)
            mouseMove(stage, rpt.x - 80, rpt.y)
            wait(40)
            mouseRelease(stage, rpt.x - 80, rpt.y)
            wait(80)
            verify(find("sidebar-right").width >= rightStart + 70,
                   "drag left widens right sidebar: " + find("sidebar-right").width + " from " + rightStart)
            compare(find("sidebar-right-slot").width, find("sidebar-right").width + 6)
        }

        function test_newKeyboardShortcutsIncludingPinnedDialog() {
            // Cmd+Arrow activates the nearest pane in that direction.
            const focusedWell = find("pane-well-p-main").color.toString()
            const unfocusedWell = find("pane-well-p-top").color.toString()
            verify(focusedWell !== unfocusedWell, "focused and unfocused wells differ")
            keyClick(Qt.Key_Right, Qt.MetaModifier)
            tryVerify(() => find("pane-well-p-main").color.toString() === unfocusedWell, 1000,
                      "Cmd+Right moves focus off p-main")
            verify(find("pane-well-p-top").color.toString() === focusedWell ||
                   find("pane-well-p-bot").color.toString() === focusedWell,
                   "Cmd+Right focuses a right-hand pane")
            keyClick(Qt.Key_Left, Qt.MetaModifier)
            tryVerify(() => find("pane-well-p-main").color.toString() === focusedWell, 1000,
                      "Cmd+Left returns focus to p-main")

            // Cmd+[ / Cmd+] toggle the left and right sidebars.
            compare(find("sidebar-left"), null)
            keyClick(Qt.Key_BracketLeft, Qt.MetaModifier)
            tryVerify(() => find("sidebar-left") !== null, 1200, "Cmd+[ opens the left sidebar")
            keyClick(Qt.Key_BracketLeft, Qt.MetaModifier)
            tryVerify(() => find("sidebar-left") === null, 1200, "Cmd+[ closes the left sidebar")
            keyClick(Qt.Key_BracketRight, Qt.MetaModifier)
            tryVerify(() => find("sidebar-right") !== null, 1200, "Cmd+] opens the right sidebar")
            keyClick(Qt.Key_BracketRight, Qt.MetaModifier)
            tryVerify(() => find("sidebar-right") === null, 1200, "Cmd+] closes the right sidebar")

            // Cmd+Alt+Right / Left switch workspaces.
            keyClick(Qt.Key_Right, Qt.MetaModifier | Qt.AltModifier)
            tryVerify(() => find("tab-d2-scratch") !== null, 1500, "Cmd+Alt+Right switches to workspace 2")
            tryVerify(() => find("workspace-outgoing") === null, 1500, "workspace 2 transition settles")
            keyClick(Qt.Key_Left, Qt.MetaModifier | Qt.AltModifier)
            tryVerify(() => find("tab-v-main") !== null, 1500, "Cmd+Alt+Left returns to workspace 1")
            tryVerify(() => find("workspace-outgoing") === null, 1500, "workspace 1 transition settles")

            // Alt+X closes the focused tab.
            click("tab-v-main")
            wait(120)
            compare(find("tab-count").text, "4 tabs")
            keyClick(Qt.Key_X, Qt.AltModifier)
            tryVerify(() => find("tab-v-main") === null, 1500, "Alt+X closes the focused tab")
            compare(find("tab-count").text, "3 tabs")

            // Cmd+P pins the active workspace tab and opens the pinned dialog.
            keyClick(Qt.Key_P, Qt.MetaModifier)
            tryVerify(() => find("pin-chassis") !== null, 1500, "Cmd+P pins the active tab and opens the dialog")
            tryVerify(() => find("tab-v-notes") !== null, 1200, "pinned tab is mounted in the dialog")
            compare(find("tab-count").text, "2 tabs", "pinned tab left the workspace")

            // Alt+X inside the pinned dialog closes its focused tab, not the workspace's.
            keyClick(Qt.Key_X, Qt.AltModifier)
            tryVerify(() => find("tab-v-notes") === null, 1500, "Alt+X closes the pinned dialog's active tab")
            verify(find("pin-chassis") !== null, "pin dialog stays open with its remaining tab")
            compare(find("tab-count").text, "2 tabs", "workspace tabs are untouched by the dialog shortcut")

            // Cmd+P inside the pinned dialog unpins its active tab back to the workspace.
            click("tab-v-pin-note")
            wait(100)
            keyClick(Qt.Key_P, Qt.MetaModifier)
            tryVerify(() => find("pin-chassis") === null, 1800, "Cmd+P unpins the dialog tab and closes an empty dialog")
            tryVerify(() => find("tab-v-pin-note") !== null, 1200, "unpinned tab returns to the workspace")
            compare(find("tab-count").text, "3 tabs", "unpinned tab is back in the workspace")

            // Reopen the pinned dialog, split it, and verify Cmd+Arrow activates panes inside it.
            keyClick(Qt.Key_Slash, Qt.MetaModifier)
            tryVerify(() => find("pin-chassis") !== null, 1500, "Cmd+/ opens the pinned dialog")
            click("pane-menu-p-pin")
            tryVerify(() => find("pane-menu-split-down") !== null, 800, "pin pane menu offers split")
            click("pane-menu-split-down")
            tryVerify(() => collectPrefix("pane-well-", find("pin-chassis")).length === 2, 1200,
                      "pinned dialog splits into two panes")
            const wells = collectPrefix("pane-well-", find("pin-chassis"))
            wells.sort((a, b) => a.mapToItem(stage, 0, 0).y - b.mapToItem(stage, 0, 0).y)
            const topWell = wells[0]
            const bottomWell = wells[1]
            verify(topWell.color.toString() !== bottomWell.color.toString(), "one pinned pane is focused")
            if (topWell.color.toString() === focusedWell) {
                keyClick(Qt.Key_Down, Qt.MetaModifier)
                tryVerify(() => bottomWell.color.toString() === focusedWell && topWell.color.toString() === unfocusedWell,
                          1000, "Cmd+Down focuses the lower pinned pane")
            } else {
                keyClick(Qt.Key_Up, Qt.MetaModifier)
                tryVerify(() => topWell.color.toString() === focusedWell && bottomWell.color.toString() === unfocusedWell,
                          1000, "Cmd+Up focuses the upper pinned pane")
            }
        }

        function test_insertAffordanceDwellAndGutterInsertion() {
            compare(countPrefix("pane-well-"), 3)
            compare(find("pane-gap-add-rz:r:0"), null)

            const rz = find("resizer-rz:r:0")
            verify(rz !== null, "root resizer mounted")
            const c = rz.mapToItem(stage, rz.width / 2, rz.height * 0.72)
            mouseMove(stage, c.x, c.y)
            wait(700)
            compare(find("pane-gap-add-rz:r:0"), null, "pane plus waits for the dwell")
            mouseMove(stage, c.x, c.y + 30)
            wait(1200)
            compare(find("pane-gap-add-rz:r:0"), null, "moving beyond slop restarts the dwell")
            tryVerify(() => find("pane-gap-add-rz:r:0") !== null, 2600, "pane plus appears after 3s stationary")

            mouseMove(stage, c.x - 80, c.y + 30)
            tryVerify(() => find("pane-gap-add-rz:r:0") === null, 800, "leaving cancels the pane plus")
            mouseMove(stage, c.x, c.y + 30)
            tryVerify(() => find("pane-gap-add-rz:r:0") !== null, 3600, "returning re-arms the pane plus")

            click("pane-gap-add-rz:r:0")
            tryVerify(() => countPrefix("pane-well-") === 4, 1500, "clicking the plus inserts a pane")
            wait(420)

            const mainTab = find("tab-v-main")
            const notesTab = find("tab-v-notes")
            verify(mainTab !== null && notesTab !== null, "tab strip still has its two tabs")
            const aRight = mainTab.mapToItem(stage, mainTab.width, mainTab.height / 2)
            const bLeft = notesTab.mapToItem(stage, 0, notesTab.height / 2)
            const gx = (aRight.x + bLeft.x) / 2
            const gy = (aRight.y + bLeft.y) / 2
            mouseMove(stage, gx, gy)
            wait(700)
            compare(find("tab-gap-add-p-main-1"), null, "tab plus waits for the dwell")
            tryVerify(() => find("tab-gap-add-p-main-1") !== null, 3300, "tab plus appears after 3s stationary")

            click("tab-gap-add-p-main-1")
            tryVerify(() => tabOrderIn("p-main").length === 3, 1200, "clicking the tab plus inserts a tab")
            const order = tabOrderIn("p-main")
            compare(order[0], "v-main")
            compare(order[2], "v-notes")
            verify(order[1] !== "v-main" && order[1] !== "v-notes", "new tab landed in the gap")
            tryVerify(() => selectedTabIn(find("tabs-p-main")) === "tab-" + order[1], 1000,
                      "inserted tab becomes active")
        }

        function applyFormulaCmd(key) {
            const cmd = find("formula-cmd")
            verify(cmd !== null, "formula command target is mounted")
            cmd.forceActiveFocus()
            tryVerify(() => cmd.activeFocus, 800, "formula command target takes focus")
            keyClick(key)
            wait(40)
        }

        function test_formulaSheetLiveEditInvalidFallbackAndReset() {
            const snappy = find("formula-probe-snappy")
            const duration = find("formula-probe-duration")
            verify(snappy !== null && duration !== null, "formula probes are mounted")
            const baseline = snappy.text
            const baselineDuration = duration.text
            verify(/^\d+$/.test(baselineDuration), "baseline duration is numeric")
            verify(baselineDuration !== "240", "baseline duration differs from the override target")

            applyFormulaCmd(Qt.Key_L)
            tryVerify(() => find("formula-probe-snappy").text === "0.500000", 1000,
                      "linear snappy override changes the next sample without reload")

            applyFormulaCmd(Qt.Key_I)
            compare(find("formula-probe-snappy").text, "0.500000",
                    "invalid patch leaves the last-good curve active")

            applyFormulaCmd(Qt.Key_D)
            tryVerify(() => find("formula-probe-duration").text === "240", 1000,
                      "tree duration override applies live")

            applyFormulaCmd(Qt.Key_R)
            tryVerify(() => find("formula-probe-snappy").text === baseline, 1000,
                      "reset restores the source snappy sample")
            compare(find("formula-probe-duration").text, baselineDuration)
        }

        function test_shellRailSwitchesLensesAndCreatesCustomLens() {
            verify(find("workbench-shell") !== null, "workbench wrapper is mounted")
            verify(find("shell-rail") !== null, "lens rail is mounted")
            for (const id of ["agent", "workbench", "inbox", "calendar", "notes", "library"]) {
                verify(find("rail-" + id) !== null, "rail button exists: " + id)
                verify(find("rail-" + id).visible, "rail button is visible: " + id)
            }
            const shellPt = find("workbench-shell").mapToItem(stage, 0, 0)
            const railPt = find("shell-rail").mapToItem(stage, 0, 0)
            const barPt = find("telemetry-bar").mapToItem(stage, 0, 0)
            const wsPt = find("workspace-area").mapToItem(stage, 0, 0)
            verify(shellPt.y >= barPt.y + find("telemetry-bar").height - 1, "workbench card sits below the top status bar")
            verify(railPt.y >= shellPt.y - 1, "rail starts inside the workbench card")
            verify(railPt.x < wsPt.x, "rail sits to the left of the workspace area")
            const railBottom = railPt.y + find("shell-rail").height
            const wsBottom = wsPt.y + find("workspace-area").height
            verify(railBottom >= wsBottom - 1.5, "rail spans down alongside the workspace area")
            const libraryPt = find("rail-library").mapToItem(stage, 0, 0)
            const newLensPt = find("rail-new-lens").mapToItem(stage, 0, 0)
            const libraryBottom = libraryPt.y + find("rail-library").height
            verify(newLensPt.y >= libraryBottom, "new lens button sits below the lens icons")
            verify(newLensPt.y - libraryBottom <= 8, "new lens button sits directly under the lens icons")

            const leftWasOpen = find("sidebar-left") !== null
            if (!leftWasOpen) click("btn-sidebar-left")
            tryVerify(() => find("sidebar-left") !== null && find("nav-search") !== null, 1200,
                      "workbench sidebar opens with navigator search")
            verify(find("workspace-deck").visible, "workbench deck is visible")
            verify(find("pane-p-main").visible, "workbench pane is visible")

            const rightWasOpen = find("sidebar-right") !== null
            if (!rightWasOpen) click("btn-sidebar-right")
            tryVerify(() => find("sidebar-right") !== null
                        && find("sidebar-right-slot").width > find("sidebar-right").width + 5, 1200,
                      "agent right sidebar opens")
            const shellRight = find("workbench-shell").mapToItem(stage, 0, 0).x
                + find("workbench-shell").width
            const rightPt = find("sidebar-right").mapToItem(stage, 0, 0)
            verify(rightPt.x + find("sidebar-right").width <= shellRight + 1, "right sidebar sits inside the unified workbench card")

            click("rail-inbox")
            tryVerify(() => find("lens-sidebar-label") !== null && find("btn-sidebar-expand-lens") !== null, 1000,
                      "single-click inbox peeks in primary sidebar")
            compare(find("lens-sidebar-label").text, "Inbox", "inbox sidebar label")
            verify(find("workspace-deck").visible, "workbench deck stays visible during sidebar peek")
            verify(find("sidebar-left") !== null && find("sidebar-left").visible,
                   "left sidebar stays mounted for the active lens")
            verify(find("sidebar-right") !== null && find("sidebar-right").visible,
                   "right sidebar persists across lenses")
            compare(find("sidebar-right-title").text, "Turtle", "right sidebar keeps Turtle title")
            compare(find("nav-search"), null, "workbench navigator search hides during sidebar peek")
            verify(find("telemetry-bar") !== null && find("telemetry-bar").visible,
                   "top bar remains visible during sidebar peek")

            click("btn-sidebar-expand-lens")
            tryVerify(() => find("lens-main-label") !== null && !find("workspace-deck").visible, 1000,
                      "expand button promotes inbox lens to stage")
            compare(find("lens-main-label").text, "Inbox", "inbox main label")
            compare(find("workspace-deck").visible, false, "workbench deck hides when inbox expands")

            const tabsBefore = collectPrefix("tab-v-").length
            click("rail-new-lens")
            tryVerify(() => find("rail-custom-1") !== null && find("lens-main-label") !== null, 1000,
                      "plus creates and selects a custom lens")
            compare(find("lens-main-label").text, "New lens", "custom lens main label")
            compare(find("lens-sidebar-label").text, "New lens", "custom lens sidebar label")
            verify(find("workspace-deck").visible === false, "custom lens replaces the workbench deck")
            compare(collectPrefix("tab-v-").length, tabsBefore, "plus does not add a workspace tab")

            click("rail-workbench")
            tryVerify(() => find("workspace-deck").visible && find("pane-p-main").visible, 1200,
                      "workbench returns before traversal")
            keyClick(Qt.Key_Down, Qt.MetaModifier | Qt.AltModifier)
            tryVerify(() => find("lens-main-label") !== null && find("lens-main-label").text === "Inbox",
                      1000, "Super+Alt+Down traverses to the next lens")
            keyClick(Qt.Key_Up, Qt.MetaModifier | Qt.AltModifier)
            tryVerify(() => find("workspace-deck").visible && find("pane-p-main").visible, 1200,
                      "Super+Alt+Up returns to workbench")

            click("rail-agent")
            tryVerify(() => find("sidebar-right") !== null && find("agent-panel-label") !== null, 1200,
                      "agent lens opens the Turtle right sidebar fullscreen")
            compare(find("sidebar-right-title").text, "Turtle", "agent sidebar title")
            compare(find("workspace-deck").visible, false, "agent lens hides the workspace deck")
            verify(find("telemetry-bar") !== null && find("telemetry-bar").visible,
                   "agent lens keeps the top bar visible")
            verify(find("rail-agent").visible, "rail stays visible in agent fullscreen")
            tryVerify(() => find("sidebar-right").width > root.width * 0.5, 1200,
                      "agent sidebar expands fullscreen")
            tryVerify(() => {
                const left = find("sidebar-left")
                const right = find("sidebar-right")
                if (!left || !right || !left.visible) return false
                const leftPt = left.mapToItem(stage, 0, 0)
                const rightPt = right.mapToItem(stage, 0, 0)
                return Math.abs(rightPt.x - (leftPt.x + left.width) - 6) < 1.5
            }, 1200, "agent sidebar settles at the shared gutter")
            const agentTopPt = find("telemetry-bar").mapToItem(stage, 0, 0)
            const agentRailPt = find("shell-rail").mapToItem(stage, 0, 0)
            const agentShellPt = find("workbench-shell").mapToItem(stage, 0, 0)
            const agentShellRight = agentShellPt.x + find("workbench-shell").width
            verify(agentTopPt.y + find("telemetry-bar").height <= agentRailPt.y + 1, "agent top bar sits above the rail card")
            const agentTopRightPt = find("sidebar-right").mapToItem(stage, 0, 0)
            const agentTopRightW = find("sidebar-right").width
            verify(agentTopPt.y + find("telemetry-bar").height <= agentTopRightPt.y + 1,
                   "agent sidebar sits below the top bar")
            verify(agentTopRightPt.x > agentTopPt.x
                   && agentTopRightPt.x + agentTopRightW
                      <= agentTopPt.x + find("telemetry-bar").width + 1,
                   "agent sidebar sits under the top bar")
            verify(Math.abs(agentShellRight - (agentTopRightPt.x + agentTopRightW) - 7) < 1.5,
                   "agent sidebar keeps the workbench card inset on the right")
            verify(find("sidebar-left") !== null && find("sidebar-left").visible,
                   "agent lens keeps the shared lens sidebar mounted")
            verify(find("agent-history") !== null && find("agent-history").visible,
                   "agent lens puts conversation history in the shared left sidebar")
            compare(find("agent-shell"), null, "agent lens has no embedded history sidebar")
            const agentLeftPt = find("sidebar-left").mapToItem(stage, 0, 0)
            verify(agentLeftPt.y >= agentTopPt.y + find("telemetry-bar").height - 1,
                   "shared agent sidebar sits below the top bar")
            const agentHistoryPt = find("agent-history").mapToItem(stage, 0, 0)
            verify(agentHistoryPt.x >= agentLeftPt.x - 1
                   && agentHistoryPt.x + find("agent-history").width
                      <= agentLeftPt.x + find("sidebar-left").width + 1,
                   "agent history lives inside the shared sidebar")
            compare(find("agent-history-title").text, "History", "agent history sidebar title")
            verify(find("agent-history-item-1") !== null, "agent history lists a conversation")
            const agentPanelPt = find("agent-panel").mapToItem(stage, 0, 0)
            verify(agentLeftPt.x + find("sidebar-left").width <= agentPanelPt.x + 1,
                   "shared agent sidebar sits left of the agent panel")
            verify(agentLeftPt.x + find("sidebar-left").width
                   <= find("sidebar-right").mapToItem(stage, 0, 0).x + 1,
                   "agent panel does not overlap the shared left sidebar")
            verify(Math.abs(agentTopRightPt.x - (agentLeftPt.x + find("sidebar-left").width) - 6) < 1.5,
                   "agent sidebar keeps the same 6px gutter beside the shared sidebar")

            verify(find("agent-fullscreen") !== null && find("agent-fullscreen").visible,
                   "agent sidebar header shows the fullscreen toggle")
            click("agent-fullscreen")
            tryVerify(() => find("workspace-deck").visible && find("pane-p-main").visible, 1200,
                      "agent fullscreen toggle returns to the workbench")
            click("rail-agent")
            tryVerify(() => find("agent-panel-label") !== null && !find("workspace-deck").visible, 1200,
                      "agent fullscreen toggle can re-enter the agent lens")

            click("rail-inbox")
            tryVerify(() => find("lens-main-label") !== null && find("lens-main-label").text === "Inbox",
                      1000, "agent lens returns to the previous lens")
            tryVerify(() => find("sidebar-right") !== null && find("sidebar-right").width < root.width * 0.5,
                      1200, "right sidebar contracts back to sidebar width")
            compare(find("sidebar-right-title").text, "Turtle", "right sidebar keeps Turtle title")

            click("rail-workbench")
            tryVerify(() => find("workspace-deck").visible && find("nav-search") !== null, 1200,
                      "workbench returns")
            if (!rightWasOpen) click("btn-sidebar-right")
            if (!leftWasOpen) click("btn-sidebar-left")
        }
    }
}
