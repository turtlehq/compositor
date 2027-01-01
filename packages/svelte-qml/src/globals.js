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
export { fetch } from './net/fetch.js';
export { Headers, Response } from './net/response.js';
export { TextDecoder } from './net/text.js';
