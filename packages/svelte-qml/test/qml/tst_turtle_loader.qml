// The Turtle loader draws its seven logo paths, animates their fills, follows
// the theme, and stops for reduced motion. Qt half of test/turtle-loader.test.mjs.
import QtQuick
import QtTest

Item {
    id: root
    width: 420
    height: 240
    Item { id: stage; anchors.fill: parent; property var systemTheme }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "TurtleLoader"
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
        function click(name) {
            const item = find(name)
            verify(item, name)
            mouseClick(item, item.width / 2, item.height / 2)
            wait(20)
        }
        function shapeOf(item) {
            if (item.data && item.data.length > 0 && item.data[0].svgPath !== undefined) return item
            for (let i = 0; i < item.children.length; i++) {
                const hit = shapeOf(item.children[i])
                if (hit) return hit
            }
            return null
        }
        function fills(loader) {
            const shape = shapeOf(loader)
            verify(shape, "loader has a shape")
            const out = []
            for (let i = 0; i < shape.data.length; i++) out.push(String(shape.data[i].fillColor))
            return out
        }
        function open() {
            host.setSource(Qt.resolvedUrl("../../dist/turtle-loader/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => find("loader") !== null, 1500, "the page is there")
            wait(80)
        }
        function init() { open() }
        function cleanup() { host.source = "" }

        function test_staticMarkAndLabel() {
            const loader = find("loader")
            verify(loader.width === 16 && loader.height === 16, "default size-4: " + loader.width + "x" + loader.height)
            compare(loader.Accessible.name, "Loading")

            const slow = find("loader-slow")
            verify(slow.width === 32 && slow.height === 32, "size-8: " + slow.width + "x" + slow.height)
            compare(slow.Accessible.name, "Fetching")

            const shape = shapeOf(loader)
            compare(shape.vbW, 800)
            compare(shape.vbH, 800)
            const paths = shape.data
            compare(paths.length, 7)
            for (let i = 0; i < paths.length; i++) {
                verify(String(paths[i].svgPath).startsWith("M"), "path " + i + " has d")
                verify(String(paths[i].fillColor).length > 0, "path " + i + " has fill")
            }
        }

        function test_animatesAllTiles() {
            const loader = find("loader-slow")
            const seen = []
            for (let i = 0; i < 7; i++) seen.push(new Set())
            for (let round = 0; round < 30; round++) {
                const now = fills(loader)
                for (let i = 0; i < seen.length; i++) seen[i].add(now[i])
                wait(20)
            }
            for (let i = 0; i < seen.length; i++) {
                verify(seen[i].size > 1, "tile " + i + " changed fill (" + [...seen[i]].join(", ") + ")")
            }
        }

        function test_themeChangeUpdatesFills() {
            const loader = find("loader")
            click("accent-btn")
            tryVerify(() => find("state").text === "acc=1", 1500, "accent toggled")
            let sawRed = false
            for (let round = 0; round < 40 && !sawRed; round++) {
                const list = fills(loader)
                for (let i = 0; i < list.length; i++) {
                    const hex = list[i].replace("#", "")
                    const r = parseInt(hex.slice(0, 2), 16)
                    const g = parseInt(hex.slice(2, 4), 16)
                    const b = parseInt(hex.slice(4, 6), 16)
                    if (r > g + 20 && r > b + 20) sawRed = true
                }
                if (!sawRed) wait(20)
            }
            verify(sawRed, "a tile takes the new primary color")
        }

        function test_reducedMotionStopsTheWave() {
            stage.systemTheme = { scheme: "dark", reducedMotion: true }
            tryVerify(() => {
                const list = fills(find("loader"))
                for (let i = 1; i < list.length; i++) if (list[i] !== list[0]) return false
                return true
            }, 1500, "all tiles settle to one color")
            const still = fills(find("loader")).join(",")
            wait(250)
            compare(fills(find("loader")).join(","), still)

            stage.systemTheme = { scheme: "dark", reducedMotion: false }
            tryVerify(() => fills(find("loader")).join(",") !== still, 1500, "the wave resumes")
        }
    }
}
