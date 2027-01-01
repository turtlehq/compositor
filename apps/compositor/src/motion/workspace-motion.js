// Pure workspace transition helpers for the Horizon stage.
// Coordinates are in workspace-area widths; the host multiplies by stage width.
import { TRANSITION_MS, curveByName, easeOutCirc, outExpo, snappy } from './group-motion.js'

export { easeOutCirc, outExpo, snappy }

export const WORKSPACE_SLIDE_MS = TRANSITION_MS

/**
 * Plan one slide, including retargeting an in-flight slide.
 * `incomingX` is the current incoming stage offset in card widths (0 at rest).
 * `gap` is the constant separation between cards as a fraction of card width.
 */
export function slidePlan({ activeIndex, incomingX = 0, nextIndex, gap = 0 }) {
	const dir = nextIndex > activeIndex ? 1 : -1
	const retarget = Math.abs(incomingX) > 0.0001
	const span = 1 + Math.max(0, gap)
	return {
		dir,
		outgoingStartX: retarget ? incomingX : 0,
		incomingStartX: retarget ? incomingX + dir * span : dir * span,
		outgoingEndX: -dir * span,
		incomingEndX: 0
	}
}

/** Sample both layers at elapsed time for one slide. */
export function slideFrame({
	startIncomingX,
	startOutgoingX,
	endOutgoingX = 0,
	elapsedMs = 0,
	durationMs = WORKSPACE_SLIDE_MS,
	curve = 'outExpo'
}) {
	const raw = durationMs <= 0 ? 1 : Math.min(1, Math.max(0, elapsedMs / durationMs))
	const ease = typeof curve === 'function' ? curve : curveByName(curve)
	const eased = ease(raw)
	return {
		incomingX: startIncomingX * (1 - eased),
		outgoingX: startOutgoingX + (endOutgoingX - startOutgoingX) * eased,
		progress: eased,
		done: raw >= 1
	}
}
