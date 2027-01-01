// Deterministic rendered keyframe geometry dump for motion fixtures.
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
        name: "HorizonKeyframes"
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

        function keepItem(nm) {
            if (/^pane-(close|pin|unpin|menu|rim)-/.test(nm)) return false
            if (/^tab-(close|label|scroll|add)-/.test(nm)) return false
            if (nm === "tabbar" || nm.indexOf("tabbar-") === 0) return false
            if (nm.indexOf("tabviewport-") === 0) return false
            if (/^view-(card|title)-/.test(nm)) return false
            return /^(pane-|resizer-|view-|active-pill-|tab-|retiring-ghost-|tab-exit-clone-)/.test(nm)
        }

        function collect(item, stageRoot, out) {
            const nm = item.objectName || ""
            if (nm && keepItem(nm)) {
                const pt = item.mapToItem(stageRoot, 0, 0)
                out.items[nm] = {
                    x: Math.round(pt.x * 1000) / 1000,
                    y: Math.round(pt.y * 1000) / 1000,
                    w: Math.round(item.width * 1000) / 1000,
                    h: Math.round(item.height * 1000) / 1000,
                    visible: item.visible
                }
            }
            for (let i = 0; i < item.children.length; i++) collect(item.children[i], stageRoot, out)
        }

        function test_dumpKeyframes() {
            host.setSource(Qt.resolvedUrl("../../dist/horizon-keyframe/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => {
                const statuses = []
                findAll("keyframe-status-", stage, statuses)
                if (statuses.length === 0) return false
                for (let i = 0; i < statuses.length; i++) {
                    if (statuses[i].text !== "done") return false
                }
                return true
            }, 45000)
            wait(250)
            const roots = []
            findAll("keyframe-root-", stage, roots)
            const out = {}
            for (let i = 0; i < roots.length; i++) {
                const fixtureRoot = roots[i]
                const name = fixtureRoot.objectName.slice("keyframe-root-".length)
                const stageRoot = findChild("horizon-stage", fixtureRoot)
                if (!stageRoot) continue
                const geo = { items: {} }
                collect(stageRoot, stageRoot, geo)
                out[name] = geo
            }
            console.log("KEYFRAME_JSON_START" + JSON.stringify(out) + "KEYFRAME_JSON_END")
            host.source = ""
        }
    }
}
