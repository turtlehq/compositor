## 2026-12-28 — designer · design

Authored `docs/artifacts/horizon-workspace-motion-settings_design.md` and `_mockup.html` for TRL-2 (parent TRL-1). Locked Horizon semantic token mapping, restored resizable settings pane with keyboard support, continuous-strip workspace retargeting, and visual-only outgoing transition layer. Mock is interactive for workspace slide, rapid retarget, reduced motion, settings sections, JSON errors, and resize clamp.

**Look at:** `docs/artifacts/horizon-workspace-motion-settings_mockup.html`

## 2026-12-28 — designer · polish after critique

Design critique returned 0 blockers and major findings; fixed in artifacts: mock now keeps one live workspace panel + one inert aria-hidden outgoing layer (no hidden live panels or aria-live), matches D5; added mock focus trap and focus restoration; inline rename path now closes settings and focuses rename input; mock selects use listbox menu with aria-expanded/Arrow/Enter/Escape; JSON validation mirrors full schema before mutation and uses role=alert + aria-invalid/describedby; reduced motion honors matchMedia and cancels in-flight slides, None is distinct; resize bounds aligned to stage−32 total with effective min, plus pointercancel/stage resize; expanded matrix rows for rename commit/cancel, keyboard workspace switch, mid-slide motion changes, settings opened mid-slide, invalid JSON close, pointercancel, icon picker close, collapsed workspace labels; documented explicit ease-out-circ motion waiver; token drift fixes (field gap, narrow paddings, hover fills, resize glyph token, aria-label links). Re-verified Playwright mock interactions and design.md lint (0 errors).

**Look at:** `docs/artifacts/horizon-workspace-motion-settings_mockup.html`
