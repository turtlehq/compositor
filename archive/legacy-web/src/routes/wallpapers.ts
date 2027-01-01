/**
 * Procedural offline wallpapers for the L0 root backdrop (canvas → data URL).
 * Ported from docs/artifacts/flat-layout-motion_mockup.html so the live app ships the
 * same built-in photo presets with no network dependency.
 */

export type WallpaperPresetId = 'mountain' | 'coastal';

export const WALLPAPER_PRESETS: { id: WallpaperPresetId; label: string }[] = [
	{ id: 'mountain', label: 'Mountain Dusk' },
	{ id: 'coastal', label: 'Coastal Aurora' }
];

const wallpaperCache = new Map<WallpaperPresetId, string>();

function seededRand(seed: number): () => number {
	let s = seed % 2147483647;
	return () => {
		s = (s * 16807) % 2147483647;
		return (s - 1) / 2147483646;
	};
}

function drawGrain(ctx: CanvasRenderingContext2D, w: number, h: number, alpha = 0.035): void {
	const off = document.createElement('canvas');
	off.width = 160;
	off.height = 160;
	const octx = off.getContext('2d');
	if (!octx) return;
	const img = octx.createImageData(160, 160);
	const rnd = seededRand(42);
	for (let i = 0; i < img.data.length; i += 4) {
		const v = Math.floor(rnd() * 255);
		img.data[i] = v;
		img.data[i + 1] = v;
		img.data[i + 2] = v;
		img.data[i + 3] = Math.floor(alpha * 255);
	}
	octx.putImageData(img, 0, 0);
	const pattern = ctx.createPattern(off, 'repeat');
	if (!pattern) return;
	ctx.fillStyle = pattern;
	ctx.fillRect(0, 0, w, h);
}

/** Twilight lake and layered ridges ("Mountain Dusk"). */
function generateMountainWallpaper(): string {
	if (wallpaperCache.has('mountain')) return wallpaperCache.get('mountain')!;
	const w = 1600;
	const h = 1000;
	const c = document.createElement('canvas');
	c.width = w;
	c.height = h;
	const ctx = c.getContext('2d');
	if (!ctx) return '';

	// Twilight sky gradient
	const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
	sky.addColorStop(0, '#0c1020');
	sky.addColorStop(0.32, '#242038');
	sky.addColorStop(0.66, '#6e3f44');
	sky.addColorStop(0.88, '#c0714f');
	sky.addColorStop(1, '#e5aa74');
	ctx.fillStyle = sky;
	ctx.fillRect(0, 0, w, h);

	// Low warm sun glow
	const sun = ctx.createRadialGradient(w * 0.62, h * 0.62, 10, w * 0.62, h * 0.62, 540);
	sun.addColorStop(0, 'rgba(255, 224, 178, 0.72)');
	sun.addColorStop(0.28, 'rgba(235, 134, 88, 0.35)');
	sun.addColorStop(1, 'rgba(235, 134, 88, 0)');
	ctx.fillStyle = sun;
	ctx.fillRect(0, 0, w, h);

	// Subtle stars in upper sky
	const rnd = seededRand(101);
	for (let i = 0; i < 160; i++) {
		const sx = rnd() * w;
		const sy = rnd() * h * 0.42;
		const r = rnd() * 1.4 + 0.3;
		ctx.fillStyle = `rgba(255,244,230,${(rnd() * 0.5 + 0.15).toFixed(2)})`;
		ctx.beginPath();
		ctx.arc(sx, sy, r, 0, Math.PI * 2);
		ctx.fill();
	}

	// Layered mountain ridges with atmospheric mist
	function ridge(
		baseY: number,
		amp: number,
		freq: number,
		color: string,
		mistColor: string | null,
		seed: number
	) {
		if (!ctx) return;
		const rr = seededRand(seed);
		const pts: [number, number][] = [];
		const steps = 42;
		const phase = rr() * Math.PI * 2;
		for (let i = 0; i <= steps; i++) {
			const t = i / steps;
			const x = t * w;
			const wave =
				Math.sin(t * Math.PI * freq + phase) * amp * 0.55 +
				Math.sin(t * Math.PI * (freq * 2.3) + phase * 1.7) * amp * 0.25 +
				(rr() - 0.5) * amp * 0.35;
			pts.push([x, baseY - Math.abs(wave) - (t > 0.2 && t < 0.8 ? 0 : -amp * 0.15)]);
		}
		ctx.beginPath();
		ctx.moveTo(0, h);
		for (const [x, y] of pts) ctx.lineTo(x, y);
		ctx.lineTo(w, h);
		ctx.closePath();
		ctx.fillStyle = color;
		ctx.fill();

		if (mistColor) {
			const mg = ctx.createLinearGradient(0, baseY - amp, 0, baseY + 120);
			mg.addColorStop(0, 'rgba(0,0,0,0)');
			mg.addColorStop(0.6, mistColor);
			mg.addColorStop(1, 'rgba(0,0,0,0)');
			ctx.fillStyle = mg;
			ctx.fillRect(0, baseY - amp, w, amp + 140);
		}
	}

	ridge(h * 0.62, 165, 2.2, '#47303c', 'rgba(220,140,104,0.16)', 202);
	ridge(h * 0.68, 140, 2.8, '#2d222e', 'rgba(196,112,84,0.12)', 303);
	ridge(h * 0.74, 120, 3.4, '#1b1620', 'rgba(140,86,74,0.10)', 404);

	// Calm water reflection below horizon
	const lakeY = h * 0.75;
	const lake = ctx.createLinearGradient(0, lakeY, 0, h);
	lake.addColorStop(0, '#5a383c');
	lake.addColorStop(0.35, '#2b2028');
	lake.addColorStop(1, '#100d12');
	ctx.fillStyle = lake;
	ctx.fillRect(0, lakeY, w, h - lakeY);

	// Sun shimmer on water
	for (let i = 0; i < 60; i++) {
		const ly = lakeY + (i / 60) * (h - lakeY);
		const sw = (1 - i / 65) * 320 + rnd() * 60;
		const sx = w * 0.62 - sw / 2 + (rnd() - 0.5) * 40;
		ctx.fillStyle = `rgba(244, 174, 120, ${(0.18 * (1 - i / 70)).toFixed(3)})`;
		ctx.fillRect(sx, ly, sw, 2.5);
	}

	// Foreground dark headland
	ridge(h * 0.9, 95, 1.9, '#0d0b0e', null, 505);
	drawGrain(ctx, w, h, 0.04);

	const url = `url("${c.toDataURL('image/jpeg', 0.88)}")`;
	wallpaperCache.set('mountain', url);
	return url;
}

/** Arctic sky with sweeping aurora curtains reflected in a lake ("Coastal Aurora"). */
function generateCoastalWallpaper(): string {
	if (wallpaperCache.has('coastal')) return wallpaperCache.get('coastal')!;
	const w = 1600;
	const h = 1000;
	const c = document.createElement('canvas');
	c.width = w;
	c.height = h;
	const ctx = c.getContext('2d');
	if (!ctx) return '';

	const sky = ctx.createLinearGradient(0, 0, 0, h);
	sky.addColorStop(0, '#040914');
	sky.addColorStop(0.45, '#071b2b');
	sky.addColorStop(0.75, '#0a2936');
	sky.addColorStop(1, '#040b12');
	ctx.fillStyle = sky;
	ctx.fillRect(0, 0, w, h);

	// Stars
	const rnd = seededRand(777);
	for (let i = 0; i < 240; i++) {
		const sx = rnd() * w;
		const sy = rnd() * h * 0.68;
		const r = rnd() * 1.5 + 0.3;
		ctx.fillStyle = `rgba(220,245,255,${(rnd() * 0.65 + 0.15).toFixed(2)})`;
		ctx.beginPath();
		ctx.arc(sx, sy, r, 0, Math.PI * 2);
		ctx.fill();
	}

	// Sweeping aurora curtains
	ctx.save();
	ctx.globalCompositeOperation = 'screen';
	const bands = [
		{
			y: 0.36,
			amp: 95,
			freq: 1.8,
			c1: 'rgba(34, 211, 166, 0.42)',
			c2: 'rgba(56, 189, 248, 0.0)'
		},
		{
			y: 0.42,
			amp: 120,
			freq: 2.3,
			c1: 'rgba(16, 185, 129, 0.38)',
			c2: 'rgba(139, 92, 246, 0.0)'
		},
		{
			y: 0.3,
			amp: 80,
			freq: 1.4,
			c1: 'rgba(168, 85, 247, 0.28)',
			c2: 'rgba(45, 212, 191, 0.0)'
		}
	];
	for (const b of bands) {
		for (let x = 0; x < w; x += 6) {
			const t = x / w;
			const baseY =
				h * b.y + Math.sin(t * Math.PI * b.freq) * b.amp + Math.cos(t * Math.PI * 3.1) * 35;
			const rayH = 220 + Math.sin(t * 24 + b.y * 10) * 60;
			const g = ctx.createLinearGradient(0, baseY - rayH, 0, baseY + 55);
			g.addColorStop(0, b.c2);
			g.addColorStop(0.65, b.c1);
			g.addColorStop(1, 'rgba(0,0,0,0)');
			ctx.fillStyle = g;
			ctx.fillRect(x, baseY - rayH, 10, rayH + 55);
		}
	}
	ctx.restore();

	// Distant snowy peaks silhouette & water mirror
	const waterY = h * 0.74;
	const mirror = ctx.createLinearGradient(0, waterY, 0, h);
	mirror.addColorStop(0, 'rgba(20, 120, 110, 0.28)');
	mirror.addColorStop(0.5, 'rgba(8, 36, 48, 0.5)');
	mirror.addColorStop(1, '#03080d');
	ctx.fillStyle = mirror;
	ctx.fillRect(0, waterY, w, h - waterY);

	ctx.beginPath();
	ctx.moveTo(0, h);
	for (let i = 0; i <= 48; i++) {
		const t = i / 48;
		const y = waterY - Math.abs(Math.sin(t * Math.PI * 2.6) * 110 + (rnd() - 0.5) * 45);
		ctx.lineTo(t * w, y);
	}
	ctx.lineTo(w, h);
	ctx.closePath();
	ctx.fillStyle = '#07131a';
	ctx.fill();

	// Foreground pine shore
	ctx.beginPath();
	ctx.moveTo(0, h);
	for (let x = 0; x <= w; x += 14) {
		const edge = Math.abs(x / w - 0.5) * 2;
		const hgt = 55 + edge * 130 + rnd() * 28;
		ctx.lineTo(x, h - hgt);
	}
	ctx.lineTo(w, h);
	ctx.closePath();
	ctx.fillStyle = '#03060a';
	ctx.fill();
	drawGrain(ctx, w, h, 0.035);

	const url = `url("${c.toDataURL('image/jpeg', 0.88)}")`;
	wallpaperCache.set('coastal', url);
	return url;
}

/** Generate (and cache) a built-in photo wallpaper as a CSS `url("…")` value. SSR-safe. */
export function getWallpaperUrl(id: WallpaperPresetId): string | undefined {
	if (typeof document === 'undefined') return undefined;
	return id === 'mountain' ? generateMountainWallpaper() : generateCoastalWallpaper();
}

/** Read an uploaded image file, downscaling large photos so settings stay inside localStorage quota. */
export async function readWallpaperFile(file: File): Promise<string> {
	const dataUrl = await new Promise<string>((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result ?? ''));
		reader.onerror = () => reject(reader.error ?? new Error('Could not read image file'));
		reader.readAsDataURL(file);
	});
	if (!file.type.startsWith('image/')) throw new Error('Not an image file');
	if (dataUrl.length <= 1_200_000) return dataUrl;

	const img = await new Promise<HTMLImageElement>((resolve, reject) => {
		const el = new Image();
		el.onload = () => resolve(el);
		el.onerror = () => reject(new Error('Could not decode image'));
		el.src = dataUrl;
	});
	const maxDim = 2560;
	const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
	const c = document.createElement('canvas');
	c.width = Math.max(1, Math.round(img.naturalWidth * scale));
	c.height = Math.max(1, Math.round(img.naturalHeight * scale));
	const ctx = c.getContext('2d');
	if (!ctx) return dataUrl;
	ctx.drawImage(img, 0, 0, c.width, c.height);
	const compressed = c.toDataURL('image/jpeg', 0.86);
	return compressed.length < dataUrl.length ? compressed : dataUrl;
}
