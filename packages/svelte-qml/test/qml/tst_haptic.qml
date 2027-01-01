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
            compare(h.pulse("deep", 100), false)
            h.program = "/usr/bin/true"
        }

        function test_creates_from_qml() {
            const other = Qt.createQmlObject('import SvelteQml.Haptic\nHaptic {}', root, 'test-haptic')
            verify(other !== null)
            compare(other.pulse("bogus", 100), false)
            other.destroy()
        }
    }
}
