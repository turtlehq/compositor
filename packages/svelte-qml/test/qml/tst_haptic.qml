// The native Haptic type behind SvelteQml.Haptic (native/haptic). Run: `just test-haptic`.
import QtQuick
import QtTest
import SvelteQml.Haptic

Item {
    id: root
    width: 100
    height: 100

    TestCase {
        name: "Haptic"
        when: windowShown

        Haptic { id: h; program: "/usr/bin/true" }
        Haptic { id: def }
        ForceTouch { id: ft }

        function test_defaults_and_availability() {
            compare(def.program, "turtle-haptic")
            verify(typeof def.available === "boolean")
        }

        function test_rejects_unknown_waveform() {
            compare(h.pulse("nope", 50), false)
        }

        function test_spawns_configured_program() {
            compare(h.pulse("press", 50), true)
            compare(h.pulse("deep", 999), true)
        }

        function test_missing_program_fails() {
            h.program = "/nonexistent/turtle-haptic"
            if (Qt.platform.os === "osx") {
                // macOS ticks through NSHapticFeedbackManager; `program` is the Linux CLI path.
                compare(h.pulse("deep", 100), true)
            } else {
                compare(h.pulse("deep", 100), false)
            }
            h.program = "/usr/bin/true"
        }

        function test_creates_from_qml() {
            const other = Qt.createQmlObject('import SvelteQml.Haptic\nHaptic {}', root, 'test-haptic')
            verify(other !== null)
            compare(other.pulse("bogus", 100), false)
            other.destroy()
        }

        SignalSpy { id: deepSpy; target: ft; signalName: "deepPress" }
        SignalSpy { id: releaseSpy; target: ft; signalName: "deepRelease" }

        function test_forcetouch_reports_pressure_and_deep_stage() {
            compare(typeof ft.available, "boolean")
            compare(ft.pressure, 0)
            compare(ft.stage, 0)
            ft.injectForTest(0.4, 1)
            compare(ft.stage, 1)
            verify(ft.pressure > 0.39 && ft.pressure < 0.41)
            compare(deepSpy.count, 0)
            ft.injectForTest(1.0, 2)
            compare(ft.stage, 2)
            compare(deepSpy.count, 1)
            ft.injectForTest(1.0, 2)
            compare(deepSpy.count, 1)
            ft.injectForTest(0, 0)
            compare(ft.stage, 0)
            compare(releaseSpy.count, 1)
        }

        function test_forcetouch_creates_from_qml() {
            const other = Qt.createQmlObject('import SvelteQml.Haptic\nForceTouch {}', root, 'test-forcetouch')
            verify(other !== null)
            compare(other.stage, 0)
            other.destroy()
        }
    }
}
