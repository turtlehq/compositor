// The sidebar in examples/Sidebar.svelte. Runs from test/sidebar.test.mjs,
// which builds SidebarApp.svelte into dist/sidebar-test.
import QtQuick
import QtTest

Item {
    id: root
    width: 800
    height: 480
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "Sidebar"
        when: windowShown

        function findAll(text, item, found) {
            item = item ?? stage
            found = found ?? []
            if (item.text === text && item.visible && item.width > 0) found.push(item)
            for (let i = 0; i < item.children.length; i++) findAll(text, item.children[i], found)
            return found
        }
        function find(text) { return findAll(text)[0] ?? null }
        function byName(name, item) {
            item = item ?? stage
            if (item.objectName === name) return item
            for (let i = 0; i < item.children.length; i++) {
                const hit = byName(name, item.children[i])
                if (hit) return hit
            }
            return null
        }
        /** Where an item starts, in the window. */
        function startOf(item) { return Math.round(item.mapToItem(stage, 0, 0).x) }
        function title() { return byName("title").text }
        function toggle() { keyClick(Qt.Key_B, Qt.ControlModifier) }

        function init() {
            root.width = 800
            mouseMove(root, 790, 470)
            host.setSource(Qt.resolvedUrl("../../dist/sidebar-test/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("New chat") !== null && startOf(byName("title")) > 224)
            wait(50)
        }
        function cleanup() { host.source = "" }

        function test_choose_a_chat() {
            compare(title(), "Markdown in Qt")
            mouseClick(find("Reading list"))
            tryVerify(() => title() === "Reading list")
            mouseClick(find("New chat"))
            tryVerify(() => title() === "Chat 5")
        }
        // Its button lies on the chat's, which must not get the click too.
        function test_delete_a_chat() {
            const row = find("Reading list")
            const y = row.mapToItem(stage, 0, row.height / 2).y
            mouseMove(root, 100, y)
            mouseClick(root, 224 - 8 - 4 - 12, y)
            tryVerify(() => find("Reading list") === null)
            compare(title(), "Markdown in Qt")
        }
        function test_search() {
            mouseClick(find("Search chats"))
            for (const key of ["w", "a", "x"]) keyClick(key)
            tryVerify(() => find("Reading list") === null)
            verify(find("Snowboard wax for spring") !== null)
            compare(find("Today"), null)
        }
        function test_fold_a_group() {
            mouseClick(find("Today"))
            tryVerify(() => findAll("Markdown in Qt").length === 1)
            verify(find("Reading list") !== null)
            mouseClick(find("Today"))
            tryVerify(() => findAll("Markdown in Qt").length === 2)
        }
        function test_only_icons() {
            const before = startOf(byName("title"))
            toggle()
            tryVerify(() => startOf(byName("title")) === before - (224 - 48))
            verify(!find("Search chats"))
            // What is left tells its name.
            mouseMove(root, 24, 480 - 24)
            tryVerify(() => findAll("Settings").some((item) => startOf(item) > 48))
            mouseMove(root, 400, 300)
            tryVerify(() => !findAll("Settings").some((item) => startOf(item) > 48))
            toggle()
            tryVerify(() => startOf(byName("title")) === before)
        }
        function test_away() {
            keyClick(Qt.Key_O, Qt.ControlModifier)
            const before = startOf(byName("title"))
            toggle()
            tryVerify(() => startOf(byName("title")) === before - 224)
            // Gone for Tab and screen readers too, not only out of view.
            tryVerify(() => find("New chat") === null)
            toggle()
            tryVerify(() => find("New chat") !== null && startOf(find("New chat")) === 40)
        }
        // Closed and opened again before it has slid away.
        function test_away_and_back() {
            keyClick(Qt.Key_O, Qt.ControlModifier)
            toggle()
            wait(60)
            toggle()
            wait(400)
            verify(find("New chat") !== null)
            compare(startOf(find("New chat")), 40)
        }
        function test_small_screen() {
            root.width = 400
            tryVerify(() => find("New chat") === null && startOf(byName("title")) < 100)
            mouseClick(root, 28, 24)
            tryVerify(() => find("New chat") !== null && startOf(find("New chat")) === 40)
            wait(350)
            mouseClick(find("Reading list"))
            tryVerify(() => title() === "Reading list")
            verify(find("New chat") !== null)
            // Beside the panel closes it.
            mouseClick(root, 390, 300)
            tryVerify(() => find("New chat") === null)
            // A wide window has room for it again.
            root.width = 800
            tryVerify(() => find("New chat") !== null)
        }
    }
}
