// Node ↔ Qt parity check for vendored formula-motion.js (QML/QV4).
import QtQuick
import QtTest

Item {
    id: root
    width: 400
    height: 300
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "FormulaMotionParity"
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

        function test_emitParityJson() {
            host.setSource(Qt.resolvedUrl("../../dist/formula-motion-parity/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => {
                const node = find("formula-result")
                return node !== null && node.text.length > 100
            }, 10000)
            const out = find("formula-result").text
            console.log("FORMULA_PARITY_JSON_START" + out + "FORMULA_PARITY_JSON_END")
            host.source = ""
        }
    }
}
