// Measures the contrast of every text in the built-in components, in each theme.
// Runs from test/bits-colors.test.mjs, which builds dist/bits-colors and lists the themes.
import QtQuick
import QtTest

Item {
    id: root
    width: 900
    height: 760
    Item {
        id: stage
        anchors.fill: parent
        property var systemTheme
    }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "BitsColors"
        when: windowShown

        function walk(item, visit) {
            if (!item.visible) return
            visit(item)
            for (let i = 0; i < item.children.length; i++) walk(item.children[i], visit)
        }
        function findText(text) {
            let hit = null
            walk(stage, (item) => { if (item.text === text) hit = item })
            return hit
        }
        function over(top, under) {
            const mix = (a, b) => a * top.a + b * (1 - top.a)
            return Qt.rgba(mix(top.r, under.r), mix(top.g, under.g), mix(top.b, under.b), 1)
        }
        function light(color) {
            const f = (v) => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
            return 0.2126 * f(color.r) + 0.7152 * f(color.g) + 0.0722 * f(color.b)
        }
        function contrast(a, b) {
            const x = light(a), y = light(b)
            return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
        }
        // What is behind an item. Null for what is faded on purpose, such as a disabled item.
        function behind(item) {
            let opacity = 1
            const boxes = []
            for (let up = item; up && up !== stage; up = up.parent) {
                opacity *= up.opacity
                if (up !== item && up.color !== undefined && up.border !== undefined) boxes.unshift(up.color)
            }
            if (opacity < 0.99) return null
            return boxes.reduce((under, box) => over(box, under), Qt.rgba(1, 1, 1, 1))
        }
        property int seen: 0
        function unreadable() {
            const bad = []
            seen = 0
            walk(stage, (item) => {
                if (typeof item.text !== "string" || !item.text || item.color === undefined) return
                const under = behind(item)
                if (!under) return
                seen++
                const ratio = contrast(over(item.color, under), under)
                if (ratio < 4.5) bad.push(`${item.text}: ${item.color} on ${under} is ${ratio.toFixed(2)}`)
            })
            return bad.join("\n")
        }
        function test_readable_data() {
            const xhr = new XMLHttpRequest()
            xhr.open("GET", Qt.resolvedUrl("../../dist/bits-colors/themes.json"), false)
            xhr.send()
            const themes = JSON.parse(xhr.responseText)
            const rows = [
                { tag: "light", theme: { scheme: "light", accent: "#0a60ff" } },
                { tag: "light yellow", theme: { scheme: "light", accent: "#ffcc00" } },
                { tag: "dark", theme: { scheme: "dark", accent: "#0a60ff" } }
            ]
            for (const name in themes) rows.push({ tag: name, theme: { scheme: "dark", omarchy: themes[name] } })
            return rows
        }
        function test_readable(row) {
            stage.systemTheme = row.theme
            host.setSource(Qt.resolvedUrl("../../dist/bits-colors/Host.qml"), { stage: stage, parking: parking })
            const open = findText("Dialog").parent
            for (let i = 0; i < open.children.length; i++) if (typeof open.children[i].clicked === "function") open.children[i].clicked(null)
            const wanted = ["Dialog text", "Popover text", "Duplicate", "Delete", "A destructive toast", "Undo", "Selected"]
            for (const text of wanted) tryVerify(() => findText(text) && behind(findText(text)), 3000, text)

            // Panels and selected items fade in.
            for (let i = 0; i < 30 && (unreadable() !== "" || seen < 100); i++) wait(50)
            compare(unreadable(), "")
            verify(seen >= 100, `${seen} texts`)
        }
        function cleanup() { host.source = "" }
    }
}
