import { getRect } from '#platform';
import { setElementCssVars } from '../sync-css-vars.js';

const DEFAULT_ANCHOR_WIDTH_VAR = '--bits-anchor-width';

/**
 * Sync anchor measured width onto floating content for shadcn `w-[var(--bits-anchor-width)]` / `w-bits-anchor`.
 * @param {object | null} contentNode renderer element node for popover/dropdown panel
 * @param {object | null} anchorNode trigger anchor renderer node (or rect-like)
 * @param {string} [varName]
 */
export function syncAnchorWidthVar(contentNode, anchorNode, varName = DEFAULT_ANCHOR_WIDTH_VAR) {
	if (!contentNode || !anchorNode) return;
	const rect =
		anchorNode && 'width' in anchorNode && 'x' in anchorNode ? anchorNode : getRect(anchorNode);
	if (!rect || !rect.width || rect.width <= 0) return;
	setElementCssVars(contentNode, { [varName]: `${rect.width}px` });
}