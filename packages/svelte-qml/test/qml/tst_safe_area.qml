// Safe area classes in Qt, with a pretend notch: SafeArea.additionalMargins is
// Qt's own way to add one. Runs from test/safe-area.test.mjs, which builds
// dist/safe-area.
import QtQuick
import QtTest

Item {
    id: root
    width: 400
    height: 600
    Item {
        id: stage
        x: 0
        y: 0
        width: root.width
        height: root.height
    }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "SafeArea"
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
        // Where an item is in the app: left, top, width, height.
        function at(name) {
            const item = find(name)
            const p = item.mapToItem(stage, 0, 0)
            return [p.x, p.y, item.width, item.height].map(Math.round).join(" ")
        }
        function notch(top, right, bottom, left) {
            const margins = root.SafeArea.additionalMargins
            margins.top = top
            margins.right = right
            margins.bottom = bottom
            margins.left = left
        }
        function init() {
            stage.y = 0
            stage.height = root.height
            notch(30, 5, 20, 10)
            host.setSource(Qt.resolvedUrl("../../dist/safe-area/Host.qml"), { stage: stage, parking: parking })
        }
        function cleanup() { host.source = "" }

        function test_leavesRoom() {
            tryVerify(() => at("p") === "10 30 185 250", 2000, at("p"))
            compare(at("mixed"), "18 30 169 190")
            compare(at("margin"), "13 30 187 270")
            compare(at("inset"), "10 30 385 550")
            compare(at("float"), "385 554 10 10")
            compare(at("removed"), "0 30 10 10")
            compare(find("text").topPadding, 30)
            compare(find("text").leftPadding, 16)
        }
        function test_follows() {
            tryVerify(() => at("p") === "10 30 185 250")
            notch(0, 40, 90, 0)
            tryVerify(() => at("p") === "0 0 160 210", 2000, at("p"))
            compare(at("mixed"), "8 16 144 194")
            compare(at("inset"), "0 0 360 510")
            compare(at("removed"), "0 0 10 10")
            notch(0, 0, 0, 0)
            tryVerify(() => at("p") === "0 0 200 300")
            compare(at("mixed"), "8 16 184 204")
        }
        function test_removedClassStopsFollowing() {
            tryVerify(() => at("removed") === "0 30 10 10")
            const toggle = find("toggle")
            for (let i = 0; i < toggle.children.length; i++) if (typeof toggle.children[i].clicked === "function") toggle.children[i].clicked(null)
            tryVerify(() => at("removed") === "0 0 10 10")
            notch(50, 0, 0, 0)
            wait(50)
            compare(at("removed"), "0 0 10 10")
        }
        // The host already keeps the app clear of the notch, but not of all of
        // the bottom.
        function test_hostLeavesRoom() {
            stage.y = 30
            stage.height = root.height - 30 - 15
            tryVerify(() => at("p") === "10 0 185 295", 2000, at("p"))
        }
    }
}
