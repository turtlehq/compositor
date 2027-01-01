# svelte-qml

Svelte 5 components drawn as Qt Quick items, with no web view. The same source also
runs in the browser.

**Experimental.** Expect missing features and breaking changes. It rests on Svelte's
custom renderer API, which is itself experimental. It isn't published to npm.

## Try it

You need [Qt 6](https://www.qt.io/) (tested with 6.12.1; `brew install qt` on macOS),
Node, [pnpm](https://pnpm.io/) and [just](https://just.systems/).

```sh
just install
just local-dev     # a window that reloads when you save
```

Other ways to run it:

| Command | What it does |
| --- | --- |
| `just web` | The showcase in the browser, at `http://127.0.0.1:4173/web.html` |
| `just examples` | List the examples |
| `just example bits` | One example in a Qt window that reloads on save |
| `just example bits --web` | The same example in the browser |
| `just agent` | A scripted agent chat in a phone-sized window |
| `just agent-web` | The same chat in the browser |
| `just run` | Default: Horizon Stage in Qt, browser and devtools together |
| `just showcase` | Previous default: the showcase in Qt, browser and devtools together |

The browser preview loads Tailwind from its CDN, so it needs a network connection.

## Writing components

```svelte
<script>
	let count = $state(0);
</script>

<box class="flex flex-col gap-4 p-4">
	<text class="text-2xl text-foreground">Count: {count}</text>
	<button class="rounded-lg bg-primary px-4 py-2" onclick={() => count++}>
		<text class="text-primary-foreground">Increment</text>
	</button>
</box>
```

To open one of the files in [`examples/`](examples):

```sh
just examples
just example counter
just example bits --web
```

To run your own component instead of the showcase:

```sh
APP=path/to/App.svelte just local-dev
```

Elements include `<box>`, `<text>`, `<button>`, `<input>`, `<scroll>`, `<icon>`,
`<image>`, `<divider>` and `<portal>`. Style them with Tailwind classes. More examples
are in [`examples/`](examples).

Styled components with shadcn-svelte's names (Button, Input, Sheet, Sidebar) are in
`src/ui`: see [docs/ui.md](docs/ui.md). There is also a `Markdown` component in
`src/markdown`.

## What to watch for

- **Qt's JavaScript engine is older than a browser's.** It has no `.at()`,
  `.findLast()`, `.flatMap()` or `structuredClone`, and no `WebSocket` or
  `EventSource`.
- **Put text in `<text>`.** Loose text inside `<box>` or `<button>` shows in the
  browser but not in Qt.
- **Not all of Tailwind works in Qt.** Sizes don't animate, and `peer-*`, `has-*` and
  `after:` do nothing. See [docs/motion.md](docs/motion.md) and [docs/ui.md](docs/ui.md).
- **Hot reload resets state.**

## Platforms

| Platform | State |
| --- | --- |
| macOS | Developed here |
| Browser | Works |
| Android | The agent chat has run on a Galaxy S8 (Android 9) |
| iOS | Builds and opens on an iPhone; largely unchecked |
| Linux | A target, but not yet checked for this release |

The `glass` class uses Apple's Liquid Glass on macOS 26 or later, and needs CMake and
Ninja to build. Elsewhere it draws a plain panel.

## Tests

```sh
just test               # unit tests; some open Qt offscreen
just test-qml-mounts    # mounts every demo in Qt
```

More in [docs/testing.md](docs/testing.md).
