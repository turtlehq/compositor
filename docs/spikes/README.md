# Spikes

Short, dated findings that unblock a phase. Each records what was checked, what it
means for the plan, and what still needs verification on real hardware.

| Date | Spike | Phase / issue | Outcome |
| --- | --- | --- | --- |
| 2027-01-02 | [Windows Qt packaging](2027-01-02-windows-qt-packaging.md) | TRL-482 (Phase 0) | Portable CMake/Qt 6 plugin path is in place; MSVC/native Windows build and installer packaging remain unverified |
| 2027-01-02 | [macOS/Windows keychain access](2027-01-02-keychain-macos-windows.md) | TRL-482 (Phase 0) | Native C++ keychain helper in the runtime plugin is the client path; macOS Security.framework + Windows Credential Manager with file fallback |
| 2027-01-02 | [Iroh OS/arch matrix](2027-01-02-iroh-os-arch-matrix.md) | TRL-482 (Phase 0) | `@number0/iroh` 1.2.0 ships darwin-arm64, win32 x64/arm64, linux x64/arm64; no darwin-x64; 2.0.0 adds darwin-x64 |

See [ADR-0023](../adr/0023-embedded-runtime-desktop-first-turtleos-client.md) and
[the client plan](../plans/horizon-turtleos-client.md) for how the findings feed the
phases.
