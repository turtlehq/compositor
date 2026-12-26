// The browser globals the bundle may reference; build.mjs injects these.
export {
	globalThis,
	queueMicrotask,
	setTimeout,
	clearTimeout,
	setInterval,
	clearInterval,
	requestAnimationFrame,
	cancelAnimationFrame
} from './qt.js';
export { AbortController, AbortSignal } from './net/abort.js';
export { fetch, Headers, Response } from './net/fetch.js';
