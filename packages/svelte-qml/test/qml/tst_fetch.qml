// fetch in Qt, against a local server. Runs from test/fetch.test.mjs, which
// starts the server and builds dist/fetch.
import QtQuick
import QtTest

Item {
    id: root
    width: 300
    height: 400
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "Fetch"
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
        function text(name) { return find(name)?.text ?? "" }
        function press(name) {
            const button = find(name)
            for (let i = 0; i < button.children.length; i++) if (typeof button.children[i].clicked === "function") button.children[i].clicked(null)
        }
        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/fetch/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => text("item") === "loading")
        }
        function cleanup() { host.source = "" }

        function test_1_sameAsNode() {
            tryVerify(() => text("cases") !== "running", 20000)
            compare(text("cases"), "all the same")
        }
        function test_2_refusesWhatQtCannotDo() {
            press("refuse")
            tryCompare(find("refused"), "text", "TypeError TypeError TypeError TypeError TypeError TypeError TypeError")
        }
        function test_3_awaitInMarkup() {
            tryVerify(() => text("block") === "loading") // Svelte waits a tick here.
            tryVerify(() => text("item") === "item 1")
            tryVerify(() => text("block") === "item 9")
            press("slow")
            wait(300)
            press("2")
            tryVerify(() => text("item") === "item 2")
            wait(2200) // The slow answer would have come by now.
            compare(text("item"), "item 2")
            press("bad")
            tryVerify(() => text("item") === "failed: HTTP 500")
        }
        function test_4_stoppingMidRequest() {
            tryVerify(() => text("item") === "item 1")
            press("slow")
            wait(200)
            host.source = ""
            wait(300)
        }
    }
}
