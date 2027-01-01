// Tests the agent app's chat history sidebar at 360x640 (mobile Sheet mode).
// Built into dist/agent-history by test/agent-history.test.mjs.
import QtQuick
import QtTest

Item {
    id: root
    width: 360
    height: 640
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "AgentHistory"
        when: windowShown

        function find(pred, item) {
            item = item ?? stage
            if (!item.visible) return null
            if (pred(item)) return item
            for (let i = 0; i < item.children.length; i++) {
                const hit = find(pred, item.children[i])
                if (hit) return hit
            }
            return null
        }
        function named(name) { return find((it) => it.objectName === name) }
        function text(want) { return find((it) => it.text === want) }
        function textHas(part) { return find((it) => typeof it.text === "string" && it.text.includes(part)) }
        function click(name) {
            tryVerify(() => {
                const it = named(name)
                return it && it.width > 0 && it.height > 0
            }, 2000, name + " is visible")
            const it = named(name)
            mouseClick(it, it.width / 2, it.height / 2)
            wait(30)
        }
        function openSidebar() {
            click("sidebar-trigger")
            tryVerify(() => named("chat-past-1") !== null, 2000, "sidebar sheet opens")
            wait(220)
        }
        function waitSidebarClosed() {
            tryVerify(() => named("chat-search") === null, 2000, "sidebar sheet closed")
            wait(50)
        }

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/agent-history/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => named("sidebar-trigger") !== null, 2000, "agent app mounted")
            wait(50)
        }
        function cleanup() { host.source = "" }

        function test_historyListSearchContinuePersist() {
            openSidebar()
            verify(named("chat-past-1") !== null)
            verify(named("chat-past-2") !== null)
            verify(named("chat-past-3") !== null)

            // Search filters chats
            click("chat-search")
            for (const k of ["w", "a", "x"]) keyClick(k)
            tryVerify(() => named("chat-past-2") === null, 1500, "search hides non-matching")
            verify(named("chat-past-1") !== null)
            for (let i = 0; i < 3; i++) keyClick(Qt.Key_Backspace)
            tryVerify(() => named("chat-past-2") !== null, 1500, "clearing search restores list")

            // Open past-1 and continue it
            click("chat-past-1")
            waitSidebarClosed()
            tryVerify(() => named("chat-title").text === "Spring snowboard wax", 2000, "title switched")
            tryVerify(() => textHas("slushy spring snow") !== null, 2000, "past message shown")

            const composer = find((it) => it.cursorPosition !== undefined && it.readOnly === false)
            verify(composer !== null, "composer input found")
            mouseClick(composer, composer.width / 2, composer.height / 2)
            tryVerify(() => composer.activeFocus, 1000, "composer focused")
            for (const ch of "Tip?") keyClick(ch)
            keyClick(Qt.Key_Return)
            tryVerify(() => text("Tip?") !== null, 2000, "follow-up message added")
            tryVerify(() => textHas("one scripted conversation") !== null, 4000, "reply arrived")

            // Switch to 60-message past-2: windowed with load-older button
            openSidebar()
            const t0 = Date.now()
            click("chat-past-2")
            waitSidebarClosed()
            tryVerify(() => textHas("48 more") !== null, 2000, "long chat opens windowed")
            // MessageScroller + cold font init can exceed 1.5s under full pnpm check.
            verify(Date.now() - t0 < 4000, "long chat opened quickly: " + (Date.now() - t0) + "ms")
            const scroller = find((it) => it.contentY !== undefined && it.contentHeight > it.height)
            verify(scroller !== null, "scroll view found")
            scroller.contentY = 0
            wait(100)
            click("load-older")
            tryVerify(() => textHas("32 more") !== null, 1500, "load-older reveals more messages")

            // Return to past-1 and verify continuation persisted
            openSidebar()
            click("chat-past-1")
            waitSidebarClosed()
            tryVerify(() => text("Tip?") !== null, 2000, "continued message persisted")

            // New chat returns to empty state
            openSidebar()
            click("new-chat")
            waitSidebarClosed()
            tryVerify(() => named("landing-greeting") !== null, 2000, "new chat empty state")

            // Delete past-3
            openSidebar()
            click("delete-past-3")
            tryVerify(() => named("chat-past-3") === null, 2000, "past-3 deleted")
        }
    }
}
