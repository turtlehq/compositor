/** Normalized desktop viewport rect (0–1), origin top-left. */

/** Default centered editor frame (ADR-0005 / Stage floating preset). */
export const DEFAULT_EDITOR_FRAME: NormalizedRect = {
	x: 0.14,
	y: 0.12,
	w: 0.72,
	h: 0.76
};

export interface NormalizedRect {
	x: number;
	y: number;
	w: number;
	h: number;
}

/** Host view model for one floating window (graph `Frame` + `Surface`). */
export interface FloatingFrameView {
	id: string;
	rect: NormalizedRect;
	z: number;
	minimized: boolean;
	surfaceId: string;
	title: string;
	kind?: string;
	projection?: string | null;
}

export interface FloatingDesktopView {
	spaceId: string;
	mode: 'floating';
	frames: FloatingFrameView[];
	focusedFrameId: string | null;
}

export function clamp01(n: number): number {
	if (!Number.isFinite(n)) return 0;
	return Math.min(1, Math.max(0, n));
}

export function parseNormalizedRect(raw: {
	x?: unknown;
	y?: unknown;
	w?: unknown;
	h?: unknown;
}): NormalizedRect {
	const w = clamp01(Number(raw.w ?? 0.4));
	const h = clamp01(Number(raw.h ?? 0.35));
	return {
		x: clamp01(Number(raw.x ?? 0.1)),
		y: clamp01(Number(raw.y ?? 0.1)),
		w: w > 0 ? w : 0.2,
		h: h > 0 ? h : 0.2
	};
}
