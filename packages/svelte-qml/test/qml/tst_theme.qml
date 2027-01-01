// Named colors and the system's theme in Qt. Offscreen, Qt knows no theme, so
// `systemTheme` stands in for it. Runs from test/theme.test.mjs, which builds
// dist/theme and swaps the Omarchy theme when this prints SWITCH.
import QtQuick
import QtTest

Item {
    id: root
    width: 400
    height: 600
    Item {
        id: stage
        anchors.fill: parent
        property var systemTheme
    }
    Item { id: parking; visible: false }
    Loader { id: host }

    TestCase {
        name: "Theme"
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
        function color(name) { return String(find(name).color) }
        function click(name) {
            const item = find(name)
            for (let i = 0; i < item.children.length; i++) if (typeof item.children[i].clicked === "function") item.children[i].clicked(null)
        }
        function open(theme) {
            stage.systemTheme = theme
            host.setSource(Qt.resolvedUrl("../../dist/theme/Host.qml"), { stage: stage, parking: parking })
        }
        // What an app sets outlives a reload of the same file, like all module state.
        function cleanup() {
            if (find("reset")) click("reset")
            host.source = ""
        }

        function test_firstFrameIsRight() {
            open({ scheme: "light", accent: "#0a60ff" })
            // No waiting: a wrong color here would show for a frame.
            compare(color("page"), "#ffffff")
            compare(color("text"), "#000000")
            compare(color("half"), "#800a60ff")
            compare(color("scheme"), "#ef4444")
            compare(color("label"), "#ffffff")
        }
        function test_unknownSystemIsDark() {
            open({ scheme: null })
            compare(color("page"), "#0a0a0a")
            compare(color("half"), "#80e5e5e5")
            compare(color("scheme"), "#3b82f6")
        }
        function test_followsTheSystem() {
            open({ scheme: "dark", accent: "#0a60ff" })
            const page = find("page")
            compare(color("page"), "#0a0a0a")
            stage.systemTheme = { scheme: "light", accent: "#ffcc00" }
            tryVerify(() => color("page") === "#ffffff")
            compare(color("half"), "#80ffcc00")
            compare(color("label"), "#000000")
            compare(color("scheme"), "#ef4444")
            compare(color("fixed"), "#27272a")
            verify(find("page") === page, "the page was not rebuilt")
        }
        function test_removedClassStopsFollowing() {
            open({ scheme: "dark", accent: "#0a60ff" })
            compare(color("sometimes"), "#0a60ff")
            click("unname")
            tryVerify(() => color("sometimes") !== "#0a60ff")
            const plain = color("sometimes")
            stage.systemTheme = { scheme: "dark", accent: "#ffcc00" }
            tryVerify(() => color("half") === "#80ffcc00")
            compare(color("sometimes"), plain)
            compare(plain, "#00000000")
        }
        // Not about themes: every class that goes must be undone, colors too.
        function test_removedClassesAreUndone() {
            open(undefined)
            compare(color("plain"), "#3b82f6")
            const size = find("plainText").font.pixelSize
            click("unname")
            tryVerify(() => color("plain") === "#00000000", 1000, color("plain"))
            compare(find("plain").opacity, 1)
            compare(find("plain").radius, 0)
            verify(String(find("plain").border.color) !== "#ef4444")
            verify(color("plainText") !== "#ef4444")
            verify(find("plainText").font.pixelSize !== size)
            click("unname")
            tryVerify(() => color("plain") === "#3b82f6")
            compare(find("plain").opacity, 0.5)
        }
        function test_appDecides() {
            open({ scheme: "dark", accent: "#0a60ff" })
            click("light")
            tryVerify(() => color("page") === "#ffffff")
            compare(color("half"), "#800a60ff")
            click("follow")
            tryVerify(() => color("page") === "#0a0a0a")
            click("own")
            tryVerify(() => color("page") === "#101010")
            compare(color("half"), "#80ffffff")
            compare(color("label"), "#000000")
            click("reset")
            tryVerify(() => color("half") === "#800a60ff")
            click("off")
            tryVerify(() => color("half") === "#80e5e5e5")
        }
        function test_omarchy() {
            open({ scheme: "light", omarchy: Qt.resolvedUrl("../../dist/theme/omarchy/theme/colors.toml").toString() })
            // Claude, then Vercel: files of the same size and time.
            compare(color("page"), "#262624")
            compare(color("half"), "#80d97757")
            console.log("SWITCH")
            tryVerify(() => color("page") === "#000000", 2000)
            compare(color("half"), "#80ffffff")
            compare(color("label"), "#000000")
            click("light")
            tryVerify(() => color("page") === "#ffffff")
            click("follow")
            tryVerify(() => color("page") === "#000000")
        }
        function test_noOmarchyFile() {
            open({ scheme: "light", accent: "#0a60ff", omarchy: "file:///nowhere/colors.toml" })
            compare(color("page"), "#ffffff")
            compare(color("half"), "#800a60ff")
        }
        function test_closingStopsFollowing() {
            open({ scheme: "dark", accent: "#0a60ff" })
            host.source = ""
            stage.systemTheme = { scheme: "light" }
            wait(50)
        }
    }
}
