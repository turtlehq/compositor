/**
 * Which `setAttribute` names may be forwarded to `element.item` via assign().
 * Everything else is stored on element.attributes only (Tailwind, a11y, spread parity).
 *
 * @see docs/adr/0002-spread-attribute-integrity.md
 * @see docs/testing.md
 */

/** @readonly Layout attrs safe to assign on QQuick items (shared contract for native host ports). */
export const QML_PASSTHROUGH_ATTRS = Object.freeze(['x', 'y', 'width', 'height', 'objectName']);

const LAYOUT_SCALAR = new Set(QML_PASSTHROUGH_ATTRS);

/** @type {boolean | undefined} */
let warnStoredOnly;

/** Pass `--warn-stored-attrs` to qml6 to log store-only setAttribute keys. */
export function shouldWarnStoredOnlyAttrs() {
	if (warnStoredOnly !== undefined) return warnStoredOnly;
	warnStoredOnly = false;
	try {
		const args = typeof Qt !== 'undefined' && Qt.application ? Qt.application.arguments : [];
		if (args && args.indexOf('--warn-stored-attrs') >= 0) warnStoredOnly = true;
	} catch {
		warnStoredOnly = false;
	}
	return warnStoredOnly;
}

/**
 * @param {string} elementName
 * @param {string} attrName
 */
export function mayPassthroughToQmlItem(elementName, attrName) {
	if (LAYOUT_SCALAR.has(attrName)) return true;
	if (attrName.startsWith('anchors.')) return true;
	if (elementName === 'image' && attrName === 'src') return true;
	return false;
}