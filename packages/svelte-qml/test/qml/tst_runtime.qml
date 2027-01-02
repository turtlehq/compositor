// The native Runtime type behind SvelteQml.Runtime (native/runtime). Run: `just test-runtime`.
// The recipe sets TURTLE_RUNTIME_DIR, TURTLE_KEYCHAIN_BACKEND=file, TURTLE_KEYCHAIN_FILE,
// TURTLE_NOTIFY_BACKEND=command and TURTLE_NOTIFY_COMMAND so these tests stay hermetic.
import QtQuick
import QtTest
import SvelteQml.Runtime

Item {
    width: 100
    height: 100

    Runtime { id: rt }

    TestCase {
        name: "Runtime"
        when: windowShown

        SignalSpy { id: stateSpy; target: rt; signalName: "serviceStateChanged" }
        SignalSpy { id: healthSpy; target: rt; signalName: "serviceHealthChanged" }
        SignalSpy { id: logSpy; target: rt; signalName: "serviceLog" }

        function baseOverrides() {
            return {
                HOME: "/home/tester",
                USERPROFILE: "",
                LOCALAPPDATA: "/home/tester/AppData/Local",
                APPDATA: "/home/tester/AppData/Roaming",
                XDG_CONFIG_HOME: "/home/tester/.config",
                XDG_DATA_HOME: "/home/tester/.local/share",
                XDG_STATE_HOME: "/home/tester/.local/state",
                XDG_CACHE_HOME: "/home/tester/.cache",
                XDG_RUNTIME_DIR: "/run/user/1000",
                TODAY_CONFIG_DIR: "",
                TODAY_STATE_DIR: "",
                TODAY_BRIEFS_DIR: "",
                TODAY_NOTES_DIR: "",
                TODAY_SOURCES_FILE: "",
                TODAY_PROMPT_FILE: "",
                TURTLE_DATA_DIR: "",
                TURTLE_STATE_DIR: "",
                TURTLE_CACHE_DIR: "",
                TURTLE_RUNTIME_DIR: "",
                TURTLE_LOG_DIR: "",
                TURTLE_REPOS_DIR: "",
                TURTLE_HUB_CONFIG_FILE: "",
                TURTLE_CLIENT_CONFIG: "",
                TURTLE_KEYCHAIN_FILE: "",
                TURTLE_LAUNCH_TOKEN_FILE: "",
                TURTLE_RUNTIME_BUNDLE_DIR: "",
                TURTLE_RUNTIME_MANIFEST: "",
                TRELLIS_HUB_DIR: ""
            }
        }

        function serviceNamed(name) {
            const list = rt.services()
            for (let i = 0; i < list.length; i++) {
                if (list[i].name === name) return list[i]
            }
            return null
        }

        function logsContain(name, needle) {
            const lines = rt.serviceLogs(name)
            for (let i = 0; i < lines.length; i++) {
                if (String(lines[i]).indexOf(needle) >= 0) return true
            }
            return false
        }

        function logsCount(name, needle) {
            let count = 0
            const lines = rt.serviceLogs(name)
            for (let i = 0; i < lines.length; i++) {
                if (String(lines[i]).indexOf(needle) >= 0) count++
            }
            return count
        }

        function test_capabilities() {
            verify(rt.available)
            verify(typeof rt.platform === "string" && rt.platform.length > 0)
            if (Qt.platform.os === "linux") compare(rt.platform, "linux")
            else if (Qt.platform.os === "osx") compare(rt.platform, "macos")
            else if (Qt.platform.os === "windows") compare(rt.platform, "windows")
            verify(typeof rt.notificationsAvailable === "boolean")
            verify(rt.keychainBackend.length > 0)
        }

        function test_paths_defaults_per_os() {
            const p = rt.resolvePaths(baseOverrides())
            compare(p.available, true)
            compare(p.platform, rt.platform)
            compare(p.home, "/home/tester")
            compare(p.reposDir, "/home/tester/repos")
            compare(p.clientConfigFile.length > 0, true)
            compare(p.launchTokenFile.length > 0, true)
            compare(p.appDir.length > 0, true)
            if (Qt.platform.os === "linux") {
                compare(p.dataDir, "/home/tester/.local/share/trellis")
                compare(p.configDir, "/home/tester/.config/today")
                compare(p.stateDir, "/home/tester/.local/state/today")
                compare(p.cacheDir, "/home/tester/.cache/turtle")
                compare(p.runtimeDir, "/run/user/1000/turtle")
                compare(p.logDir, "/home/tester/.local/state/turtle/log")
                compare(p.hubDir, "/home/tester/.local/share/trellis/hub")
                compare(p.briefsDir, "/home/tester/library/briefs")
                compare(p.notesDir, "/home/tester/library/notes")
                compare(p.sourcesFile, "/home/tester/.config/today/sources.jsonc")
                compare(p.promptFile, "/home/tester/.config/today/prompt.md")
                compare(p.clientConfigFile, "/home/tester/.config/today/client.json")
                compare(p.hubConfigFile, "/home/tester/.local/share/trellis/hub/.trellis-db.json")
                compare(p.secretFile, "/home/tester/.local/share/trellis/secrets/keychain.json")
                compare(p.launchTokenFile, "/run/user/1000/turtle/launch-token")
                compare(p.runtimeBundleDir, p.appDir + "/runtime")
                compare(p.runtimeManifestFile, p.appDir + "/runtime/manifest.json")
            } else if (Qt.platform.os === "osx") {
                compare(p.dataDir, "/home/tester/Library/Application Support/TurtleOS")
                compare(p.configDir, "/home/tester/Library/Application Support/TurtleOS/config")
                compare(p.stateDir, "/home/tester/Library/Application Support/TurtleOS/state/today")
                compare(p.cacheDir, "/home/tester/Library/Caches/TurtleOS")
                compare(p.hubDir, "/home/tester/Library/Application Support/TurtleOS/hub")
                compare(p.briefsDir, "/home/tester/Documents/TurtleOS/briefs")
                compare(p.notesDir, "/home/tester/Documents/TurtleOS/notes")
            } else if (Qt.platform.os === "windows") {
                compare(p.dataDir, "/home/tester/AppData/Local/TurtleOS")
                compare(p.configDir, "/home/tester/AppData/Roaming/TurtleOS/config")
                compare(p.stateDir, "/home/tester/AppData/Local/TurtleOS/state/today")
                compare(p.hubDir, "/home/tester/AppData/Local/TurtleOS/hub")
                compare(p.briefsDir, "/home/tester/Documents/TurtleOS/briefs")
                compare(p.notesDir, "/home/tester/Documents/TurtleOS/notes")
            }
        }

        function test_paths_env_overrides() {
            const p = rt.resolvePaths({
                HOME: "/home/tester",
                TODAY_CONFIG_DIR: "/cfg/custom",
                TRELLIS_HUB_DIR: "/data/hub",
                TODAY_BRIEFS_DIR: "/docs/briefs",
                TODAY_NOTES_DIR: "/docs/notes",
                TURTLE_REPOS_DIR: "/src/repos",
                TURTLE_RUNTIME_DIR: "/run/turtle",
                TURTLE_KEYCHAIN_FILE: "/secrets/k.json",
                TURTLE_CLIENT_CONFIG: "/cfg/client.json",
                TURTLE_LAUNCH_TOKEN_FILE: "/run/token.txt",
                TURTLE_RUNTIME_MANIFEST: "/bundle/manifest.json"
            })
            compare(p.configDir, "/cfg/custom")
            compare(p.sourcesFile, "/cfg/custom/sources.jsonc")
            compare(p.promptFile, "/cfg/custom/prompt.md")
            compare(p.hubDir, "/data/hub")
            compare(p.hubConfigFile, "/data/hub/.trellis-db.json")
            compare(p.briefsDir, "/docs/briefs")
            compare(p.notesDir, "/docs/notes")
            compare(p.reposDir, "/src/repos")
            compare(p.runtimeDir, "/run/turtle")
            compare(p.secretFile, "/secrets/k.json")
            compare(p.clientConfigFile, "/cfg/client.json")
            compare(p.launchTokenFile, "/run/token.txt")
            compare(p.runtimeManifestFile, "/bundle/manifest.json")
        }

        function test_file_io_modes() {
            const base = rt.resolvePaths().runtimeDir + "/rt-test"
            compare(rt.ensureDir(base), true)
            compare(rt.ensureDir(base + "/nested"), true)
            if (Qt.platform.os !== "windows") {
                compare(rt.fileMode(base), "700")
                compare(rt.fileMode(base + "/nested"), "700")
            }
            const file = base + "/data.txt"
            compare(rt.removeFile(file), true)
            compare(rt.fileExists(file), false)
            compare(rt.readFile(file), "")
            compare(rt.writeFile(file, "hello\nworld"), true)
            compare(rt.fileExists(file), true)
            compare(rt.readFile(file), "hello\nworld")
            if (Qt.platform.os !== "windows") {
                compare(rt.fileMode(file), "600")
                compare(rt.writeFile(file, "x", 416), true) // 0640
                compare(rt.fileMode(file), "640")
            }
            compare(rt.removeFile(file), true)
            compare(rt.removeFile(file), true)
            compare(rt.fileExists(file), false)
            compare(rt.fileMode(file), "")
        }

        function test_env_accessor() {
            compare(rt.env(""), "")
            compare(rt.env("TURTLE_RUNTIME_TEST_MISSING"), "")
            compare(rt.env("TURTLE_RUNTIME_DIR").length > 0, true)
        }

        function test_generate_token() {
            const a = rt.generateToken()
            const b = rt.generateToken()
            verify(a !== b)
            compare(a.length, 43)
            verify(/^[A-Za-z0-9_-]+$/.test(a))
            compare(rt.generateToken(16).length, 22)
            compare(rt.generateToken(1).length, 22)
            compare(rt.generateToken(500).length, 171)
        }

        function test_keychain_file_backend() {
            if (rt.keychainBackend !== "file") {
                // Recipe forces the file backend; don't touch a real OS keychain from tests.
                verify(true)
                return
            }
            const service = "turtle"
            compare(rt.keychainRead(service, "absent"), "")
            compare(rt.keychainWrite(service, "test-ref", "s3cret-value"), true)
            compare(rt.keychainRead(service, "test-ref"), "s3cret-value")
            compare(rt.keychainWrite(service, "second-ref", "second"), true)
            const secretFile = rt.resolvePaths().secretFile
            if (Qt.platform.os !== "windows") compare(rt.fileMode(secretFile), "600")
            verify(rt.fileExists(secretFile))
            compare(rt.keychainRemove(service, "test-ref"), true)
            compare(rt.keychainRead(service, "test-ref"), "")
            compare(rt.keychainRead(service, "second-ref"), "second")
            compare(rt.keychainRemove(service, "second-ref"), true)
            compare(rt.keychainRead(service, "second-ref"), "")
        }

        function test_notify() {
            compare(rt.notify("", "body"), false)
            if (!rt.notificationsAvailable) {
                compare(rt.notify("Horizon", "no backend"), false)
                verify(true)
                return
            }
            const marker = rt.resolvePaths().runtimeDir + "/notify-marker"
            rt.removeFile(marker)
            compare(rt.notify("Horizon", "hello world"), true)
            tryVerify(function() { return rt.fileExists(marker) }, 3000)
            compare(rt.readFile(marker), "Horizon|hello world")
        }

        function test_service_lifecycle_logs_and_restart() {
            if (Qt.platform.os === "windows") {
                verify(true) // python3 helpers below are POSIX-oriented
                return
            }
            const name = "echo-service"
            const code = "import sys,time; print('service-ready', flush=True); sys.stderr.write('err-line\\n'); sys.stderr.flush(); time.sleep(30)"
            stateSpy.clear()
            healthSpy.clear()
            logSpy.clear()
            compare(rt.spawnService(name, {
                program: "python3",
                args: ["-u", "-c", code],
                autoRestart: false,
                stopTimeoutMs: 1500
            }), true)
            compare(rt.spawnService(name, { program: "python3", args: ["-c", "pass"] }), false)
            tryVerify(function() { return rt.serviceState(name) === "running" }, 5000)
            tryVerify(function() {
                return logsContain(name, "service-ready") && logsContain(name, "err-line")
            }, 5000)
            const info = serviceNamed(name)
            verify(info !== null)
            verify(info.pid > 0)
            compare(info.healthy, true)
            verify(stateSpy.count > 0)
            verify(logSpy.count > 0)
            verify(healthSpy.count > 0)

            compare(rt.restartService(name), true)
            tryVerify(function() { return rt.serviceState(name) === "running" }, 5000)
            tryVerify(function() { return logsCount(name, "service-ready") >= 2 }, 5000)
            const restarted = serviceNamed(name)
            verify(restarted.pid > 0 && restarted.pid !== info.pid)

            compare(rt.stopService(name), true)
            tryVerify(function() { return rt.serviceState(name) === "stopped" }, 5000)
            compare(serviceNamed(name).healthy, false)
            compare(rt.stopService("missing-service"), false)
            verify(rt.lastError.length > 0)
        }

        function test_service_crash_backoff_then_failed() {
            if (Qt.platform.os === "windows") {
                verify(true)
                return
            }
            const name = "crash-service"
            const code = "import sys; print('boom', flush=True); sys.exit(3)"
            compare(rt.spawnService(name, {
                program: "python3",
                args: ["-u", "-c", code],
                autoRestart: true,
                restartDelayMs: 80,
                maxRestartDelayMs: 160,
                maxRestarts: 2
            }), true)
            tryVerify(function() { return rt.serviceState(name) === "failed" }, 6000)
            compare(logsCount(name, "boom"), 3)
            const info = serviceNamed(name)
            compare(info.restarts, 2)
            compare(info.healthy, false)
            verify(logsContain(name, "restarting in"))
        }

        function test_service_health_probe() {
            if (Qt.platform.os === "windows") {
                verify(true)
                return
            }
            const portFile = rt.resolvePaths().runtimeDir + "/test-ports"
            const raw = rt.readFile(portFile).trim()
            if (!raw) {
                verify(true) // python3-free environment: recipe leaves no ports
                return
            }
            const ports = raw.split(" ")
            const livePort = String(ports[0])
            const deadPort = String(ports[1])
            const liveUrl = "http://127.0.0.1:" + livePort + "/"

            compare(rt.spawnService("health-service", {
                program: "python3",
                args: ["-m", "http.server", livePort, "--bind", "127.0.0.1"],
                healthUrl: liveUrl,
                healthIntervalMs: 150,
                healthTimeoutMs: 400,
                autoRestart: false,
                stopTimeoutMs: 1500,
                env: { PYTHONUNBUFFERED: "1" }
            }), true)
            tryVerify(function() {
                const s = serviceNamed("health-service")
                return s !== null && s.state === "running" && s.healthy === true
            }, 8000)
            compare(rt.stopService("health-service"), true)
            tryVerify(function() { return rt.serviceState("health-service") === "stopped" }, 5000)

            compare(rt.spawnService("unhealthy-service", {
                program: "python3",
                args: ["-u", "-c", "import time; time.sleep(30)"],
                healthUrl: "http://127.0.0.1:" + deadPort + "/health",
                healthIntervalMs: 150,
                healthTimeoutMs: 250,
                autoRestart: false,
                stopTimeoutMs: 1500
            }), true)
            tryVerify(function() { return rt.serviceState("unhealthy-service") === "unhealthy" }, 6000)
            compare(serviceNamed("unhealthy-service").healthy, false)
            compare(rt.stopService("unhealthy-service"), true)
            tryVerify(function() { return rt.serviceState("unhealthy-service") === "stopped" }, 5000)
        }

        function test_stop_all_services() {
            if (Qt.platform.os === "windows") {
                verify(true)
                return
            }
            compare(rt.spawnService("all-a", {
                program: "python3", args: ["-u", "-c", "import time; time.sleep(30)"], autoRestart: false
            }), true)
            compare(rt.spawnService("all-b", {
                program: "python3", args: ["-u", "-c", "import time; time.sleep(30)"], autoRestart: false
            }), true)
            tryVerify(function() { return rt.serviceState("all-a") === "running" }, 5000)
            tryVerify(function() { return rt.serviceState("all-b") === "running" }, 5000)
            rt.stopAllServices()
            compare(rt.serviceState("all-a"), "stopped")
            compare(rt.serviceState("all-b"), "stopped")
        }

        function test_absent_service_and_missing_program() {
            compare(rt.serviceState("nope"), "")
            compare(rt.stopService("nope"), false)
            compare(rt.restartService("nope"), false)
            compare(rt.spawnService("bad", { program: "/nonexistent/turtle-runtime-bin" }), true)
            tryVerify(function() { return rt.serviceState("bad") === "failed" }, 5000)
            verify(logsContain("bad", "failed to start"))
        }

        function test_signal_connect_from_js() {
            // runtime-api subscribes through Qt signal objects (`bridge.signal.connect(fn)`).
            if (Qt.platform.os === "windows") {
                verify(true)
                return
            }
            const states = []
            const handler = function(name, state) {
                if (name === "signal-service") states.push(String(state))
            }
            rt.serviceStateChanged.connect(handler)
            compare(rt.spawnService("signal-service", {
                program: "python3", args: ["-u", "-c", "import time; time.sleep(30)"], autoRestart: false
            }), true)
            tryVerify(function() { return states.indexOf("running") >= 0 }, 5000)
            rt.serviceStateChanged.disconnect(handler)
            compare(rt.stopService("signal-service"), true)
            tryVerify(function() { return rt.serviceState("signal-service") === "stopped" }, 5000)
        }
    }
}
