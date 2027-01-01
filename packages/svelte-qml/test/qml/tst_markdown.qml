// Markdown in Qt, with real mouse and key events. Runs from test/markdown.test.mjs,
// which builds dist/markdown and has links print instead of open.
import QtQuick
import QtTest

Item {
    id: root
    width: 460
    height: 900
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }
    TextEdit { id: clip; visible: false }

    TestCase {
        name: "Markdown"
        when: windowShown

        function all(item, list) {
            list = list ?? []
            for (let i = 0; i < item.children.length; i++) { list.push(item.children[i]); all(item.children[i], list) }
            return list
        }
        function find(name) { return all(stage).find((item) => item.objectName === name) }
        // The drawn text that contains this, by its markup.
        function having(html) { return all(stage).find((item) => typeof item.text === "string" && item.lineCount && item.visible && item.text.includes(html)) }
        function press(name) { const item = find(name); mouseClick(item, item.width / 2, item.height / 2) }
        function linkSpot(item, href) {
            for (let y = 4; y < item.height; y += 6) for (let x = 2; x < item.width; x += 6) if (item.linkAt(x, y) === href) return Qt.point(x, y)
            return null
        }
        function copied() {
            keyClick(Qt.Key_C, Qt.ControlModifier)
            clip.text = ""; clip.paste()
            return clip.text
        }

        function init() {
            host.setSource(Qt.resolvedUrl("../../dist/markdown/Host.qml"), { stage: stage, parking: parking })
            tryVerify(() => having("Last line") && having("Last line").mapToItem(stage, 0, 0).y > 600)
        }
        function cleanup() { host.source = ""; wait(450) }

        function test_a_text_is_as_tall_as_its_lines() {
            // One with code in it and one without: Qt draws them in two different ways.
            // Linux FreeType can round RichText inline-code line height by 1px.
            for (const html of ["emphasis", "Last line"]) {
                const text = having(html)
                const lines = Math.round((text.height) / text.lineHeight)
                verify(Math.abs(text.height - lines * text.lineHeight) <= 1, html + " height=" + text.height + " lines*lineHeight=" + (lines * text.lineHeight))
                verify(text.height - text.contentHeight >= -1 && text.height - text.contentHeight < 2, html + " " + text.height + " " + text.contentHeight)
            }
            compare(having("Last line").height, 26)
        }
        function test_code_has_a_fixed_width_font() {
            const code = having("const")
            compare(code.fontInfo.fixedPitch || /Mono|Menlo|Consolas|Courier/i.test(code.fontInfo.family), true, code.fontInfo.family)
            verify(code.text.includes("<font color="), code.text)
            verify(code.text.includes("const") && code.text.includes("&quot;x&quot;"), code.text)
        }
        function test_links() {
            const text = having("A paragraph")
            const spot = linkSpot(text, "https://example.com")
            verify(spot)
            mouseClick(text, spot.x, spot.y)
        }
        function test_select_and_copy_across_blocks() {
            const from = having("Plan for"), to = having("nested ")
            const a = from.mapToItem(root, 0, 5), b = to.mapToItem(root, to.width - 1, to.height / 2)
            mousePress(root, a.x, a.y)
            for (let i = 1; i <= 5; i++) mouseMove(root, a.x + (b.x - a.x) * i / 5, a.y + (b.y - a.y) * i / 5)
            mouseRelease(root, b.x, b.y)
            compare(copied(), "Plan for today\nA paragraph with emphasis, strong, gone, inline <code> and a link.\nsnake_case_name stays & so does 2 * 3 * 4. See https://svelte.dev/docs.\nFirst\nnested bold")
            // The highlight is on each line of a paragraph with code in it.
            const marks = all(having("A paragraph")).filter((item) => item.z === -1)
            verify(marks.length >= 3, marks.length)
            verify(marks[marks.length - 1].y > 40)
            press("grow")
            wait(100)
            verify(copied().startsWith("Plan for today"))
        }
        function test_copy_button() {
            const label = having("Copy")
            const p = label.mapToItem(root, label.width / 2, label.height / 2)
            mouseClick(root, p.x, p.y)
            tryVerify(() => having("Copied"))
            clip.text = ""; clip.paste()
            compare(clip.text, 'const a = 1 < 2 && "x";')
        }
        function test_text_that_grows() {
            const last = having("Last line"), first = having("Plan for")
            press("grow")
            tryVerify(() => having("More <b>words</b>"))
            compare(having("Last line"), last)
            compare(having("Plan for"), first)
        }
        function test_colors_follow_the_theme() {
            const before = having("A paragraph").text
            press("dark")
            tryVerify(() => having("A paragraph").text !== before)
        }
        function test_long() {
            let t = Date.now()
            press("long")
            tryVerify(() => all(stage).filter((item) => typeof item.text === "string" && item.text.includes("Last line")).length === 30, 20000)
            const made = Date.now() - t
            // What one more piece of a streamed reply costs.
            const times = []
            for (let i = 0; i < 20; i++) { t = Date.now(); press("grow"); waitForRendering(stage, 200); times.push(Date.now() - t) }
            times.sort((a, b) => a - b)
            console.log("TIMES long:", made, "ms, each addition: median", times[10], "max", times[19])
        }
    }
}
