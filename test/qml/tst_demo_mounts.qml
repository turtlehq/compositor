// Mount demo Svelte entry points under QV4 (offscreen). Run: `just test-qml-mounts`
import QtQuick
import QtTest

Item {
    id: root
    width: 560
    height: 460
    Item { id: stage; anchors.fill: parent }
    Item { id: parking; visible: false }
    Loader { id: host }

    function findByText(item, text) {
        if (item.text !== undefined && item.text === text) return item
        for (let i = 0; i < item.children.length; i++) {
            const hit = findByText(item.children[i], text)
            if (hit) return hit
        }
        return null
    }

    function clickTab(label) {
        const textItem = findByText(stage, label)
        if (!textItem || !textItem.parent) return false
        const row = textItem.parent
        for (let i = 0; i < row.children.length; i++) {
            const c = row.children[i]
            if (typeof c.clicked === "function") {
                c.clicked({ button: 1, x: 8, y: 8, modifiers: 0 })
                return true
            }
        }
        return false
    }

    function loadDemo(distFolder) {
        host.source = ""
        host.setSource(Qt.resolvedUrl("../../dist/" + distFolder + "/Host.qml"), {
            stage: stage,
            parking: parking,
        })
    }

    TestCase {
        name: "MountAppShell"
        when: windowShown

        function init() {
            loadDemo("mount-app")
            tryVerify(function() { return findByText(stage, "Increment") !== null }, 5000)
        }

        function cleanup() {
            host.source = ""
        }

        function test_eachDemoTab() {
            const tabs = ["Counter", "Flexbox", "Stopwatch", "Tasks", "FX", "Primitives", "Bits", "Glass", "Sidebar"]
            const landmarks = [
                "Increment",
                "flex-row",
                "Start",
                "Add",
                "LIVE",
                "Open portal",
                "Notifications",
                "Row 1",
                "Sheet left",
            ]
            for (let i = 0; i < tabs.length; i++) {
                if (tabs[i] !== "Counter") {
                    verify(clickTab(tabs[i]))
                }
                tryVerify(function() { return findByText(stage, landmarks[i]) !== null }, 4000)
            }
        }
    }

    TestCase {
        name: "MountCounter"
        when: windowShown

        function init() {
            loadDemo("mount-counter")
            tryVerify(function() { return findByText(stage, "Increment") !== null }, 5000)
        }

        function cleanup() {
            host.source = ""
        }

        function test_landmarks() {
            verify(findByText(stage, "Increment") !== null)
        }
    }

    TestCase {
        name: "MountFlex"
        when: windowShown

        function init() {
            loadDemo("mount-flex")
            tryVerify(function() { return findByText(stage, "flex-row") !== null }, 5000)
        }

        function cleanup() {
            host.source = ""
        }

        function test_landmarks() {
            verify(findByText(stage, "flex-row") !== null)
        }
    }

    TestCase {
        name: "MountStopwatch"
        when: windowShown

        function init() {
            loadDemo("mount-stopwatch")
            tryVerify(function() { return findByText(stage, "Start") !== null }, 5000)
        }

        function cleanup() {
            host.source = ""
        }

        function test_landmarks() {
            verify(findByText(stage, "Start") !== null)
            verify(findByText(stage, "PAUSED") !== null)
        }
    }

    TestCase {
        name: "MountEffects"
        when: windowShown

        function init() {
            loadDemo("mount-effects")
            tryVerify(function() { return findByText(stage, "LIVE") !== null }, 5000)
        }

        function cleanup() {
            host.source = ""
        }

        function test_landmarks() {
            verify(findByText(stage, "LIVE") !== null)
        }
    }

    TestCase {
        name: "MountBits"
        when: windowShown

        function init() {
            loadDemo("mount-bits")
            tryVerify(function() { return findByText(stage, "Notifications") !== null }, 5000)
        }

        function cleanup() {
            host.source = ""
        }

        function test_landmarks() {
            verify(findByText(stage, "Notifications") !== null)
            verify(findByText(stage, "Dialog") !== null)
        }
    }

    TestCase {
        name: "MountTasks"
        when: windowShown

        function init() {
            loadDemo("mount-tasks")
            tryVerify(function() { return findByText(stage, "Add") !== null }, 5000)
        }

        function cleanup() {
            host.source = ""
        }

        function test_landmarks() {
            verify(findByText(stage, "Add") !== null)
            verify(findByText(stage, "Svelte 5 custom renderer for QML") !== null)
        }
    }

    TestCase {
        name: "MountPrimitives"
        when: windowShown

        function init() {
            loadDemo("mount-primitives")
            tryVerify(function() { return findByText(stage, "Open portal") !== null }, 5000)
        }

        function cleanup() {
            host.source = ""
        }

        function test_landmarks() {
            verify(findByText(stage, "Open portal") !== null)
            verify(findByText(stage, "Typography scale") !== null)
        }
    }
}