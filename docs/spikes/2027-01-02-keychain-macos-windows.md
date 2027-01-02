# Spike: macOS/Windows keychain access

**Date:** 2027-01-02 · **Phase:** TRL-482 (Phase 0) · **Follow-up:** TRL-484 / TRL-486

## Question

Where do the client's secrets (hub admin key, OAuth refresh tokens, pairing ticket) live
on macOS and Windows, and how does the Bun runtime read them without putting values in
argv or the graph?

## What exists today

- **svelte-qml `SvelteQml.Runtime`** (`packages/svelte-qml/native/runtime/keychain.*`):
  - macOS: `keychain_mac.mm` uses Security.framework `SecItem*` generic-password
    items with `kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`.
  - Windows: `keychain_win.cpp` uses `CredReadW`/`CredWriteW`/`CredDeleteW`
    (`CRED_TYPE_GENERIC`, `CRED_PERSIST_LOCAL_MACHINE`), target name
    `TurtleOS:<service>/<name>`.
  - Linux: `secret-tool` (libsecret) when the session bus is reachable.
  - Fallback: `TURTLE_KEYCHAIN_BACKEND=file` or unavailable/unlocked keystore writes a
    0600 JSON file at `secretFile` (`TURTLE_KEYCHAIN_FILE`, default
    `dataDir/secrets/keychain.json`). An explicit `keychainRemove` clears both.
  - The JS seam is `#platform` `keychainRead`/`keychainWrite`/`keychainRemove` with the
    shared service `turtle` and names like `trellis/admin-key`, `pairing/ticket`,
    `google/refresh_token` (`secret:<name>` pointers in graph/config only).
- **turtleos today** (`~/repos/turtlehq/turtleos`):
  - `bin/turtle-secret` is a bash script: Linux uses `secret-tool`, macOS uses a
    compiled `mac/secret-helper.swift` (Keychain + Touch ID), and there is **no
    Windows backend**.
  - `packages/turtle-peer/src/secrets.mjs` calls `secret-tool` directly and carries an
    explicit "Not here yet: … and macOS" comment; the peer shared-secret flow is Linux-only
    so far.
  - `packages/turtle-connect/src/google/auth.ts` stores `secret:google/refresh_token`
    through the same secret path.

## Findings

1. **Native C++ bridge is the right client path.** The runtime plugin already exposes
   keychain access to the UI without shelling out or exposing values in argv, and it
   compiles per OS via CMake (`keychain_mac.mm` / `keychain_win.cpp`). The app mints the
   hub admin key, stores it in `turtle` / `trellis/admin-key`, and keeps only
   `credentialRef: "secret:trellis/admin-key"` in `client.json`. The Bun runtime needs
   its own way to resolve credentials for providers; the recommended contract is for the
   client to pass secrets through the runtime's environment/loopback control API at
   spawn time rather than duplicating a native helper inside `turtle-connect` (ADR 0023
   §3, plan §3.3). If providers read `turtle-secret` directly, adding a Windows backend
   there is a separate turtleos change (not a fork).
2. **macOS Keychain access prompts depend on code signing.** `SecItem*` works from a
   locally built binary, but unsigned/ad-hoc-signed builds can trigger repeated "wants to
   access keychain" prompts or fail after a rebuild because the code identity changed.
   TRL-488 should sign with a stable Developer ID and use the
   `AfterFirstUnlockThisDeviceOnly` accessibility already set. Touch ID gating (as
   `mac/secret-helper.swift` does) is optional for background service access; the
   plugin path should not require a biometric prompt for the hub admin key.
3. **Windows Credential Manager enforces a 2560-byte credential blob limit.** Admin keys,
   JWT secrets, launch tokens, and typical OAuth tokens fit, but there is no size guard
   in `keychain_win.cpp` today. Add a pre-write check (e.g. reject/route oversized
   values to the 0600 file fallback with a recorded `lastError`, or chunk them) before
   storing user-supplied provider bundles. `CRED_PERSIST_LOCAL_MACHINE` keeps the
   credential available across sessions for the current user; it is not roamable, which
   matches "secrets stay on this device" (ADR 0064).
4. **The file fallback is a real behavior, not just tests.** Locked keyring/headless
   Linux and any native failure fall through to `dataDir/secrets/keychain.json` (0600).
   Settings/onboarding should surface `keychainBackend` (it is part of
   `getRuntimeCapabilities()`) so users can see when secrets are in the fallback file.
   Graph writes must keep storing only `credentialRef` pointers — never values.
5. **`turtle-secret` parity gap on Windows/macOS is upstream.** The embedded runtime is
   shipped by the client, so the Windows gap in `bin/turtle-secret` and the macOS gap in
   `turtle-peer/secrets.mjs` should be resolved by routing runtime secret access through
   the client bridge/contract (preferred) or by porting those helpers in `turtleos`
   before peer secret sharing is enabled (deferred to TRL-489). Do not copy the secret
   logic into `ui`.

## Recommendation / next steps

- Keep `SvelteQml.Runtime` as the single OS-keychain seam; add the Windows blob size guard
  and a real macOS/Windows keychain round-trip test to the TRL-488 CI matrix.
- On a clean install, verify: hub admin key lands in the OS keychain (`turtle` /
  `trellis/admin-key`), `client.json` has only the `credentialRef`, and provider tokens
  resolve via the keychain/contract when TRL-484 lands.
- File fallback remains opt-in via `TURTLE_KEYCHAIN_BACKEND=file` for tests/headless and
  automatic only when the OS keystore is unavailable.
