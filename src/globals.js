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
