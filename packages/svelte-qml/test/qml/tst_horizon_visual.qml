// Visual assertions for examples/horizon/. The Qt test drives the app and
// writes small screenshots; scripts/horizon-check.mjs adds pixel assertions on
// top of the structural QML checks here.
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
        name: "HorizonVisual"
        when: windowShown

        property string shotDir: Qt.resolvedUrl("../../dist/horizon-check/shots/").toString().replace("file://", "")

        function find(name, item) {
            item = item ?? stage
            if (item.objectName === name) return item
            for (let i = 0; i < item.children.length; i++) {
                const hit = find(name, item.children[i])
                if (hit) return hit
            }
            return null
        }

        function collect(name, out, item) {
            item = item ?? stage
            if (item.objectName === name) out.push(item)
            for (let i = 0; i < item.children.length; i++) collect(name, out, item.children[i])
        }

        function click(item) {
            verify(item !== null, "item not found")
            mouseClick(item, item.width / 2, item.height / 2)
            wait(100)
        }

        function shot(name) {
            let ok = false
            stage.grabToImage(function(result) {
                ok = result.saveToFile(shotDir + name + ".png")
            })
            tryVerify(function() { return ok }, 4000, "saved " + name + ".png")
        }

        function initTestCase() {
            host.setSource(Qt.resolvedUrl("../../dist/horizon-check/Host.qml"), { stage: stage, parking: parking })
            tryVerify(function() { return find("pane-p-main") !== null }, 5000)
            wait(350)
        }

        function test_visualSurfaces() {
            // Settings glass plate: core `backdrop-blur-*` attaches a rounded MultiEffect backdrop child.
            click(find("btn-settings"))
            const settingsBlur = find("settings-blur")
            verify(settingsBlur !== null, "settings glass plate blur exists")
            verify(settingsBlur.radius > 0, "settings glass plate carries rounded radius for core backdrop mask")
            let hasBackdrop = false
            for (let i = 0; i < settingsBlur.children.length; i++) {
                if (settingsBlur.children[i].z === -1 && settingsBlur.children[i].srcItem) hasBackdrop = true
            }
            verify(hasBackdrop, "settings glass plate has live core backdrop-blur child")
            shot("settings")

            click(find("settings-close"))
            tryVerify(function() { return find("settings-dialog") === null }, 1200, "settings closes")

            // Pane menu: plain translucent popover, no unclipped blur layer.
            click(find("pane-menu-p-main"))
            tryVerify(function() { return find("pane-menu") !== null }, 1000, "pane menu opens")
            const menu = find("pane-menu")
            compare(menu.width, 232, "pane menu is wide enough for single-line rows")
            const effects = []
            collect("glass-plate-blur", effects, menu)
            verify(effects.length === 0, "pane menu adds no square blur layer")
            shot("menu")
            click(find("pane-p-main"))
            tryVerify(function() { return find("pane-menu") === null }, 1000, "pane menu closes")

            // Sidebar: inactive rows stay transparent while their pane section
            // wrapper carries the subtle highlight.
            click(find("btn-sidebar-left"))
            tryVerify(function() { return find("sidebar-left") !== null }, 1000, "navigator opens")
            wait(250)
            shot("sidebar")
            click(find("nav-view-v-notes"))
            wait(120)
            const idleRow = find("nav-row-v-main")
            verify(idleRow !== null, "navigator row exists")
            compare(idleRow.color.toString(), "#00000000", "inactive row keeps a transparent fill")
            verify(idleRow.parent.color.toString() !== "#00000000", "active pane section has a subtle highlight")
        }
    }
}
