import type { Modifier } from './core/types.ts';

export { DEFAULT_MIN_WIDTH_RATIO, DEFAULT_MIN_HEIGHT_RATIO, dropTargetType } from './core/types.ts';

/// returns the modifier (ctrl, alt, shift, or a combination of them)
/// associated with the keyboard event, or null if no modifier keys were pressed
export function getModifier(event: KeyboardEvent): Modifier | null {
	if (event.ctrlKey && event.altKey && event.shiftKey) return 'ctrl+alt+shift';
	if (event.altKey && event.shiftKey) return 'alt+shift';
	if (event.ctrlKey && event.shiftKey) return 'ctrl+shift';
	if (event.ctrlKey && event.altKey) return 'ctrl+alt';
	if (event.shiftKey) return 'shift';
	if (event.ctrlKey) return 'ctrl';
	if (event.altKey) return 'alt';
	return null;
}
