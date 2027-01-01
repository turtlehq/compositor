// $state arrays in Qt's engine, whose own array functions misread a Proxy.
// Runs from test/state-arrays.test.mjs, which builds dist/state-arrays.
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
        name: "StateArrays"
        when: windowShown

        function all(name, item, out) {
            item = item ?? stage
            out = out ?? []
            if (item.objectName === name) out.push(item)
            for (let i = 0; i < item.children.length; i++) all(name, item.children[i], out)
            return out
        }
        function press(name) {
            const button = all(name)[0]
            for (let i = 0; i < button.children.length; i++) if (typeof button.children[i].clicked === "function") button.children[i].clicked(null)
            wait(30)
        }
        function rows() { return all("row").map((row) => row.text).join(" ") }

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/state-arrays/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => all("items").length === 1)
        }
        function cleanup() { host.source = "" }

        function test_everyOperationMatchesAPlainArray() {
            compare(all("differences")[0].text, "")
        }
        function test_theScreenFollows() {
            press("push")
            compare(rows(), "a b c")
            compare(all("items")[0].text, "a b c")
            compare(all("json")[0].text, '[{"n":1},{"n":2}]')
            compare(all("total")[0].text, "3")
            press("deep")
            compare(all("total")[0].text, "6")
            press("shift")
            compare(rows(), "b c")
            press("unshift")
            compare(rows(), "z b c")
            press("clear")
            compare(rows(), "")
            press("push")
            compare(rows(), "b c")
        }
    }
}
