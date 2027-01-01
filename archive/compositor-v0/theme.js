// ADR-0008 4-layer inset surface hierarchy (L0–L3, back:darker -> front:lighter)
// matching flat-layout-motion_mockup.html (--hl-panel: #242120, --hl-accent: #5ab6f8).
// Expressed as Tailwind arbitrary classes so QML and Web render identically.

export const BACKDROPS = [
	{ id: 'obsidian', label: 'Obsidian', rootBg: 'bg-[#0a0909]', tint: null },
	{ id: 'dusk', label: 'Dusk', rootBg: 'bg-[#17121e]', tint: 'bg-[#4c1d95]/20' },
	{ id: 'aurora', label: 'Aurora', rootBg: 'bg-[#0b191d]', tint: 'bg-[#0e7490]/25' },
	{ id: 'ember', label: 'Ember', rootBg: 'bg-[#1c120d]', tint: 'bg-[#9a3412]/25' }
];

export function paletteFor(material) {
	if (material === 'glass') {
		// Smoky translucent glass ladder (ADR-0011 --hl-glass-scrim)
		return {
			barBg: 'bg-[#1a1817]/75',
			paneBg: 'bg-[#211e1d]/72',
			paneHeaderBg: 'bg-[#1c1a19]/65',
			contentBg: 'bg-[#2c2927]/68',
			activePillBg: 'bg-[#474340]/85',
			controlBg: 'bg-[#282524]/75',
			controlHoverBg: 'hover:bg-[#383432]/85',
			borderSubtle: 'border-[#ece7e2]/14',
			borderPane: 'border-[#ece7e2]/16',
			borderFocus: 'border-[#5ab6f8]/75',
			borderDanger: 'border-[#f06a62]',
			fg: 'text-[#ece7e2]',
			muted: 'text-[#b5aca5]',
			dim: 'text-[#877f78]',
			accentText: 'text-[#5ab6f8]',
			accentBg: 'bg-[#5ab6f8]/18',
			accentBorder: 'border-[#5ab6f8]/55',
			overlayCardBg: 'bg-[#201d1c]/92'
		};
	}
	// Solid ADR-0008 warm-obsidian ladder: L0 #0a0909 -> L1 #161414 -> L2 #242120 -> L3 #33302e
	return {
		barBg: 'bg-[#161414]',
		paneBg: 'bg-[#242120]',
		paneHeaderBg: 'bg-[#1f1c1b]',
		contentBg: 'bg-[#2e2b29]',
		activePillBg: 'bg-[#413d3b]',
		controlBg: 'bg-[#2b2827]',
		controlHoverBg: 'hover:bg-[#383432]',
		borderSubtle: 'border-[#5e5854]/35',
		borderPane: 'border-[#5e5854]/42',
		borderFocus: 'border-[#5ab6f8]/75',
		borderDanger: 'border-[#f06a62]',
		fg: 'text-[#ece7e2]',
		muted: 'text-[#9a918a]',
		dim: 'text-[#6e6761]',
		accentText: 'text-[#5ab6f8]',
		accentBg: 'bg-[#5ab6f8]/16',
		accentBorder: 'border-[#5ab6f8]/50',
		overlayCardBg: 'bg-[#242120]'
	};
}
