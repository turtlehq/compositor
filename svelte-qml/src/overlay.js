// Portal overlay layer management.
//
// On QML: an invisible Item at z:10000 on the stage, parenting all <portal>
// children above normal content.
// On Web: a fixed <div> at document.body level.
//
// The overlay is created lazily by the entry points (main.js / main-web.js)
// via setOverlay() and torn down via clearOverlay().

let overlay = null;

/** @returns {any} The overlay item/element, or null if not yet created. */
export function getOverlay() {
	return overlay;
}

/** Set the overlay host (called by main.js / main-web.js at startup). */
export function setOverlay(item) {
	overlay = item;
}

/** Clear the overlay reference (called on teardown). */
export function clearOverlay() {
	overlay = null;
}
