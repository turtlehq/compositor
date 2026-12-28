// Node ↔ Qt parity check for vendored horizon-core.js (ADR-0012).
// Runs via test/horizon-core-parity.test.mjs after building dist/horizon-parity.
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
        name: "HorizonParity"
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
            host.setSource(Qt.resolvedUrl("../../dist/horizon-parity/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => {
                const node = find("result")
                return node !== null && node.text.length > 100
            }, 10000)
            const out = find("result").text
            console.log("PARITY_JSON_START" + out + "PARITY_JSON_END")
            host.source = ""
        }
    }
}

