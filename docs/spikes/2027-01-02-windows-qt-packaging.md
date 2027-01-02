# Spike: Windows Qt packaging

**Date:** 2027-01-02 · **Phase:** TRL-482 (Phase 0) · **Follow-up:** TRL-488 (packaging)

## Question

Can Horizon Stage + the `SvelteQml.Runtime` native plugin build and ship on Windows
from the same Svelte/Qt source as macOS and Linux?

## What was checked

- `packages/svelte-qml/native/runtime/CMakeLists.txt` — Qt 6.8+ (`Core`, `Qml`, `Quick`,
  `Network`), CMake ≥ 3.21, `qt_add_qml_module(URI SvelteQml.Runtime)` with plugin
  target `sqruntime`. `APPLE` adds ObjC++ + Security framework; `WIN32` adds
  `keychain_win.cpp` and links `advapi32`. No POSIX-only calls in the shared sources.
- `packages/svelte-qml/native/glass/` and `native/haptic/` are macOS-only
  (`-framework AppKit`/`QuartzCore`, `#ifdef Q_OS_MACOS`); both are optional and the
  Svelte source already falls back to plain panels/no haptics off macOS. They must not
  be added to the Windows build.
- `packages/svelte-qml/justfile` — `runtime` recipe gates on `cmake` + `ninja` and builds
  `dist/native/SvelteQml/Runtime`; top-level `justfile` exports `QML_IMPORT_PATH`. Both
  are shell-agnostic enough for Windows Git Bash/MSYS or a CMake/CI invocation.
- `packages/svelte-qml/test/qml/tst_runtime.qml` — assertions switch on
  `Qt.platform.os` (`linux`/`osx`/`windows`) and use explicit path overrides, so the
  same test should run on Windows.
- Host environment: Linux aarch64 with Qt 6.12.1, CMake 4.5.2, Ninja 1.13.2, clang++.
  No MSVC, MinGW, Qt Windows SDK, or Windows machine was available — **the Windows
  branch has not been compiled or run yet**.

## Findings

1. **The runtime plugin is the only new native Windows surface.** Its CMake is already
   split by `WIN32`; the Windows keychain file is plain Win32 (`windows.h`/`wincred.h`),
   not a POSIX path. The main compile risks are MSVC warning/`std::wstring` details and
   `qt_add_qml_module` output paths, not architecture.
2. **Qt deployment needs `windeployqt` (or CMake's `qt_generate_deploy_qml_app_script`).**
   A packaged app must ship Qt DLLs, the QML runtime/Quick modules it imports, and the
   `SvelteQml/Runtime` plugin tree (`sqruntime.dll`, `.qmltypes`, `qmldir`). Keep
   `dist/native` as the deployed QML import root; `QML_IMPORT_PATH` is a dev-only
   convenience, not a packaging mechanism.
3. **Process supervision needs a Windows stop path.** The supervisor uses `QProcess::
   terminate()` then `kill()` after `stopTimeoutMs`. On Windows `terminate()` posts
   `WM_CLOSE` to GUI windows and does not reliably stop a console/Bun child; plan on
   `taskkill /PID <pid> /T /F` (or a Job Object) in a `WIN32` branch of `beginStop` so
   the hub does not leave orphan children. `kill()` alone kills only the direct child.
4. **Windows notifications need an AppUserModelID.** `notifier.cpp` calls
   `Windows.UI.Notifications` through PowerShell `-EncodedCommand` with
   `CreateToastNotifier('TurtleOS Horizon')`. Unpackaged Win32 apps need a registered
   Start-menu shortcut/AUMID for toasts to appear reliably on Windows 10/11; the
   installer must create it, and there should be an in-app fallback regardless.
5. **Installer shape (recommendation for TRL-488):**
   - per-user install to `%LOCALAPPDATA%\Programs\TurtleOS Horizon` (no admin prompt);
   - bundle a compiled Bun executable + runtime JS bundle + `dist/native` plugin tree;
   - Inno Setup or MSIX, signed binary and installer (SmartScreen);
   - data stays in `%LOCALAPPDATA%\TurtleOS`, config in `%APPDATA%\TurtleOS\config`
     (already what `paths.cpp` resolves);
   - peer service UDP listener needs either an installer firewall rule or an explicit
     first-run explanation; keep manual `host:port`/ticket fallback.
6. **Windows Credential Manager size limit** is relevant to packaging only insofar as
   OAuth blobs must stay under 2560 bytes — see the
   [keychain spike](2027-01-02-keychain-macos-windows.md).

## Recommendation / next steps

- Keep Windows out of the Phase 0 gate (no Windows host), but make the build
  configuration and tests Windows-ready now (done as above).
- In TRL-488 add a `windows-latest` CI job: Qt via `aqtinstall` (MSVC 2022 x64),
  CMake + Ninja build of `native/runtime`, `windeployqt`, run `tst_runtime.qml` with a
  file keychain/notification stub, then package with Inno Setup/MSIX.
- Before signing off, verify on a real Windows VM: plugin loads, keychain read/write/remove
  round-trips, hub stops without orphans (`taskkill` path), toast shows via AUMID, and
  paths land under `%LOCALAPPDATA%\TurtleOS` / `%APPDATA%\TurtleOS\config`.
