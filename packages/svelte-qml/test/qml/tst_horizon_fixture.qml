// Dumps QML stage geometry for every contract fixture (all mounted in dist/horizon-fixture).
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

        function findAll(prefix, item, out) {
            item = item ?? stage
            const nm = item.objectName || ""
            if (nm.indexOf(prefix) === 0) out.push(item)
            for (let i = 0; i < item.children.length; i++) findAll(prefix, item.children[i], out)
        }

        function findChild(name, item) {
            if (item.objectName === name) return item
            for (let i = 0; i < item.children.length; i++) {
                const hit = findChild(name, item.children[i])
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
            tryVerify(() => {
                const roots = []
                findAll("fixture-root-", stage, roots)
                return roots.length > 0
            }, 15000)
            wait(350)
            const roots = []
            findAll("fixture-root-", stage, roots)
            const out = {}
            for (let i = 0; i < roots.length; i++) {
                const fixtureRoot = roots[i]
                const name = fixtureRoot.objectName.slice("fixture-root-".length)
                const stageRoot = findChild("horizon-stage", fixtureRoot)
                if (!stageRoot) continue
                const geo = { items: {}, tabs: {} }
                collect(stageRoot, stageRoot, geo)
                out[name] = geo
            }
            console.log("FIXTURE_JSON_START" + JSON.stringify(out) + "FIXTURE_JSON_END")
            host.source = ""
        }
    }
}
