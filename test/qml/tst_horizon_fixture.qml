// Dumps the QML stage geometry for one contract fixture (built into dist/horizon-fixture).
import QtQuick
import QtTest

Item {
    id: root
    width: 1440
    height: 900
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "HorizonFixture"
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

        function collect(item, stageRoot, out) {
            const nm = item.objectName || ""
            if (nm) {
                if (/^pane-p\d+$/.test(nm) || /^pane-well-p\d+$/.test(nm) || /^resizer-/.test(nm) ||
                    (/^view-/.test(nm) && !/^view-(card|title)-/.test(nm))) {
                    const pt = item.mapToItem(stageRoot, 0, 0)
                    out.items[nm] = {
                        x: Math.round(pt.x * 1000) / 1000,
                        y: Math.round(pt.y * 1000) / 1000,
                        w: Math.round(item.width * 1000) / 1000,
                        h: Math.round(item.height * 1000) / 1000,
                        visible: item.visible
                    }
                }
                if (/^tabs-p\d+$/.test(nm)) {
                    const ids = []
                    for (let i = 0; i < item.children.length; i++) {
                        const cn = item.children[i].objectName || ""
                        if (cn.indexOf("tab-") === 0 && cn.indexOf("tab-close-") !== 0 && cn.indexOf("tab-label-") !== 0) {
                            ids.push(cn.slice(4))
                        }
                    }
                    out.tabs[nm.slice(5)] = ids
                }
            }
            for (let i = 0; i < item.children.length; i++) collect(item.children[i], stageRoot, out)
        }

        function test_dumpGeometry() {
            host.setSource(Qt.resolvedUrl("../../dist/horizon-fixture/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("horizon-stage") !== null && find("pane-p1") !== null, 10000)
            wait(120)
            const stageRoot = find("horizon-stage")
            const out = { items: {}, tabs: {} }
            collect(stageRoot, stageRoot, out)
            console.log("FIXTURE_JSON_START" + JSON.stringify(out) + "FIXTURE_JSON_END")
            host.source = ""
        }
    }
}
