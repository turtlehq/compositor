# 2026-12-30: monaco-qt and prose-qml embed in Horizon Stage

Arc: ADR-0013 (self-similar UI, entities and stage contract)

A short spike at `/Users/trentbrew/turtle/lab/sandbox/qml-monaco` embedded editor surfaces inside Horizon Stage wells. Tabs, split, drag, and resize came from compositor's svelte-qml stage. The left panes used `monaco-qt` (PyPI, `QWebEngineView`) for code; the right pane used `prose-qml`, the native QML block editor, rendering its toolbar, slash menu, callouts, table, and code block in a Markdown pane. Both rendered and edited correctly side by side.

What it proves: both Qt editor surfaces are available now, and a stage pane can host either a web-view editor or a native QML editor.

What it does not prove: theme-token sync from `--hl-*` into Monaco and `prose-qml`, focus and popup ownership across the native QML and web-view boundaries (mention popup, floating toolbar, slash menu), and the web twin. Monaco's JS core is a candidate shared config surface for the web target.

Recorded in ADR-0013 rollout step 5 and open questions ("Editor host").

Next: map pane kinds to editor surfaces, then spike theme sync and popup layering across both boundaries.
