/**
 * Lucide icons used in the compositor. Import per-icon here so tree-shaking stays intact
 * and call sites use `<Icon name="…" />` only.
 */
import type { Component } from 'svelte';
import AppWindow from '@lucide/svelte/icons/app-window';
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import Briefcase from '@lucide/svelte/icons/briefcase';
import Check from '@lucide/svelte/icons/check';
import ChevronDown from '@lucide/svelte/icons/chevron-down';
import ChevronLeft from '@lucide/svelte/icons/chevron-left';
import ChevronRight from '@lucide/svelte/icons/chevron-right';
import ChevronUp from '@lucide/svelte/icons/chevron-up';
import CircleDashed from '@lucide/svelte/icons/circle-dashed';
import Columns2 from '@lucide/svelte/icons/columns-2';
import Ellipsis from '@lucide/svelte/icons/ellipsis';
import Focus from '@lucide/svelte/icons/focus';
import Grip from '@lucide/svelte/icons/grip';
import House from '@lucide/svelte/icons/house';
import Keyboard from '@lucide/svelte/icons/keyboard';
import Layers from '@lucide/svelte/icons/layers';
import LayoutGrid from '@lucide/svelte/icons/layout-grid';
import Maximize2 from '@lucide/svelte/icons/maximize-2';
import Minimize from '@lucide/svelte/icons/minimize';
import Minimize2 from '@lucide/svelte/icons/minimize-2';
import Monitor from '@lucide/svelte/icons/monitor';
import Palette from '@lucide/svelte/icons/palette';
import PanelLeft from '@lucide/svelte/icons/panel-left';
import PanelRight from '@lucide/svelte/icons/panel-right';
import Pin from '@lucide/svelte/icons/pin';
import PinOff from '@lucide/svelte/icons/pin-off';
import Plus from '@lucide/svelte/icons/plus';
import Scan from '@lucide/svelte/icons/scan';
import Search from '@lucide/svelte/icons/search';
import Settings from '@lucide/svelte/icons/settings';
import Settings2 from '@lucide/svelte/icons/settings-2';
import Sparkles from '@lucide/svelte/icons/sparkles';
import Ungroup from '@lucide/svelte/icons/ungroup';
import X from '@lucide/svelte/icons/x';

type LucideIcon = Component<{
	size?: number | string;
	strokeWidth?: number | string;
	class?: string;
	'aria-hidden'?: boolean | 'true' | 'false';
}>;

export const ICON_CATALOG = {
	'app-window': AppWindow,
	'arrow-left': ArrowLeft,
	'arrow-right': ArrowRight,
	briefcase: Briefcase,
	check: Check,
	'chevron-down': ChevronDown,
	'chevron-left': ChevronLeft,
	'chevron-right': ChevronRight,
	'chevron-up': ChevronUp,
	'circle-dashed': CircleDashed,
	'columns-2': Columns2,
	ellipsis: Ellipsis,
	focus: Focus,
	grip: Grip,
	house: House,
	keyboard: Keyboard,
	layers: Layers,
	'layout-grid': LayoutGrid,
	'maximize-2': Maximize2,
	minimize: Minimize,
	'minimize-2': Minimize2,
	monitor: Monitor,
	palette: Palette,
	'panel-left': PanelLeft,
	'panel-right': PanelRight,
	pin: Pin,
	'pin-off': PinOff,
	plus: Plus,
	scan: Scan,
	search: Search,
	settings: Settings,
	'settings-2': Settings2,
	sparkles: Sparkles,
	ungroup: Ungroup,
	x: X
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICON_CATALOG;

export function isIconName(value: string): value is IconName {
	return Object.prototype.hasOwnProperty.call(ICON_CATALOG, value);
}
