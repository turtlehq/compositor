// Pure workspace transition helpers for the Horizon stage.
// Coordinates are in workspace-card widths; the host multiplies by stage width.

export const WORKSPACE_SLIDE_MS = 400

export function easeOutCirc(t) {
	if (t <= 0) return 0
	if (t >= 1) return 1
	return Math.sqrt(1 - (t - 1) * (t - 1))
}

/**
 * Plan one workspace switch, including retargeting an in-flight slide.
 * `incomingX` is the current incoming stage offset in card widths (0 at rest).
 */
export function slidePlan({ activeIndex, incomingX = 0, nextIndex }) {
	const dir = nextIndex > activeIndex ? 1 : -1
	const retarget = Math.abs(incomingX) > 0.0001
	return {
		dir,
		outgoingStartX: retarget ? incomingX : 0,
		incomingStartX: retarget ? incomingX + dir : dir,
		outgoingEndX: -dir,
		incomingEndX: 0
	}
}

/** Sample both layers at elapsed time for one slide. */
export function slideFrame({
	startIncomingX,
	startOutgoingX,
	endOutgoingX = 0,
	elapsedMs = 0,
	durationMs = WORKSPACE_SLIDE_MS
}) {
	const raw = durationMs <= 0 ? 1 : Math.min(1, Math.max(0, elapsedMs / durationMs))
	const eased = easeOutCirc(raw)
	return {
		incomingX: startIncomingX * (1 - eased),
		outgoingX: startOutgoingX + (endOutgoingX - startOutgoingX) * eased,
		progress: eased,
		done: raw >= 1
	}
}
