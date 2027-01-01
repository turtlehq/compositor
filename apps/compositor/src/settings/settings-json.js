// Pure settings JSON snapshot and validation helpers for Horizon SettingsDialog.

export function snapshotSettings(settings = {}) {
	const payload = {
		workspace: {
			name: settings.workspaceName ?? '',
			icon: settings.workspaceIcon ?? 'layers'
		},
		material: settings.material ?? 'glass',
		rim: settings.rim ?? 'hairline',
		motion: settings.motionTier ?? 'full',
		collapseInactiveTabs: settings.collapseInactiveTabs ?? true,
		hideTabBar: settings.hideTabBar ?? false,
		hideToolbar: settings.hideToolbar ?? false,
		hideStats: settings.hideStats ?? false,
		themePresetId: settings.themePresetId ?? 'turtle',
		wallpaperId: settings.wallpaperId ?? 'black'
	}
	if (settings.collapseAllTabs !== undefined) payload.collapseAllTabs = settings.collapseAllTabs
	if (settings.cssVars !== undefined) payload.cssVars = settings.cssVars
	return JSON.stringify(payload, null, 2)
}

/**
 * Validate the whole JSON document before returning next settings.
 * Never mutates `current`; returns { ok: false, error } on any problem.
 */
export function applySettingsJson(text, current = {}, iconChoices = []) {
	try {
		const parsed = JSON.parse(text)
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
			throw new Error('Settings must be a JSON object')
		}
		const nextMaterial = 'material' in parsed ? parsed.material : current.material
		if (nextMaterial !== 'glass' && nextMaterial !== 'solid') {
			throw new Error('material must be "glass" or "solid"')
		}
		const nextRim = 'rim' in parsed ? parsed.rim : current.rim
		if (nextRim !== 'lit' && nextRim !== 'hairline') {
			throw new Error('rim must be "lit" or "hairline"')
		}
		const nextMotion = 'motion' in parsed ? parsed.motion : current.motionTier
		if (nextMotion !== 'full' && nextMotion !== 'reduced' && nextMotion !== 'none') {
			throw new Error('motion must be "full", "reduced", or "none"')
		}
		const nextCollapse = 'collapseInactiveTabs' in parsed ? parsed.collapseInactiveTabs : current.collapseInactiveTabs
		if (typeof nextCollapse !== 'boolean') {
			throw new Error('collapseInactiveTabs must be true or false')
		}
		const hasCollapseAll = 'collapseAllTabs' in parsed || current.collapseAllTabs !== undefined
		const nextCollapseAll = 'collapseAllTabs' in parsed ? parsed.collapseAllTabs : (current.collapseAllTabs ?? false)
		if (hasCollapseAll && typeof nextCollapseAll !== 'boolean') {
			throw new Error('collapseAllTabs must be true or false')
		}
		const hasHideTabBar = 'hideTabBar' in parsed || current.hideTabBar !== undefined
		const nextHideTabBar = 'hideTabBar' in parsed ? parsed.hideTabBar : (current.hideTabBar ?? false)
		if (hasHideTabBar && typeof nextHideTabBar !== 'boolean') {
			throw new Error('hideTabBar must be true or false')
		}
		const hasHideToolbar = 'hideToolbar' in parsed || current.hideToolbar !== undefined
		const nextHideToolbar = 'hideToolbar' in parsed ? parsed.hideToolbar : (current.hideToolbar ?? false)
		if (hasHideToolbar && typeof nextHideToolbar !== 'boolean') {
			throw new Error('hideToolbar must be true or false')
		}
		const hasHideStats = 'hideStats' in parsed || current.hideStats !== undefined
		const nextHideStats = 'hideStats' in parsed ? parsed.hideStats : (current.hideStats ?? false)
		if (hasHideStats && typeof nextHideStats !== 'boolean') {
			throw new Error('hideStats must be true or false')
		}
		const nextTheme = 'themePresetId' in parsed ? parsed.themePresetId : (current.themePresetId ?? 'turtle')
		if (nextTheme !== 'turtle' && nextTheme !== 'system' && nextTheme !== 'darkmatter') {
			throw new Error('themePresetId must be "turtle", "system", or "darkmatter"')
		}
		const WALLPAPERS = ['black', 'mountain', 'turtle', 'vignette', 'osaka', 'system']
		const nextWallpaper = 'wallpaperId' in parsed ? parsed.wallpaperId : (current.wallpaperId ?? 'black')
		if (!WALLPAPERS.includes(nextWallpaper)) {
			throw new Error('wallpaperId is not a known wallpaper')
		}
		let nextName = current.workspaceName ?? ''
		let nextIcon = current.workspaceIcon ?? 'layers'
		if (parsed.workspace !== undefined) {
			const ws = parsed.workspace
			if (!ws || typeof ws !== 'object' || Array.isArray(ws)) {
				throw new Error('workspace must be an object')
			}
			if (ws.name !== undefined) {
				if (typeof ws.name !== 'string') throw new Error('workspace.name must be a string')
				nextName = ws.name
			}
			if (ws.icon !== undefined) {
				if (typeof ws.icon !== 'string' || !iconChoices.includes(ws.icon)) {
					throw new Error('workspace.icon is not a known icon')
				}
				nextIcon = ws.icon
			}
		}
		let nextCssVars = current.cssVars ?? {}
		if (parsed.cssVars !== undefined) {
			const vars = parsed.cssVars
			if (!vars || typeof vars !== 'object' || Array.isArray(vars)) {
				throw new Error('cssVars must be an object')
			}
			nextCssVars = {}
			for (const [key, value] of Object.entries(vars)) {
				if (!/^--[a-zA-Z0-9_-]+$/.test(key)) {
					throw new Error('cssVars keys must be CSS custom properties starting with "--"')
				}
				if (typeof value !== 'string' && typeof value !== 'number') {
					throw new Error('cssVars values must be strings or numbers')
				}
				const text = String(value).trim()
				if (!text || text.length > 160) {
					throw new Error('cssVars values must be non-empty and under 160 characters')
				}
				nextCssVars[key] = text
			}
		}
		const next = {
			...current,
			material: nextMaterial,
			rim: nextRim,
			motionTier: nextMotion,
			collapseInactiveTabs: nextCollapse,
			collapseAllTabs: hasCollapseAll ? nextCollapseAll : current.collapseAllTabs,
			workspaceName: nextName,
			workspaceIcon: nextIcon,
			themePresetId: nextTheme,
			wallpaperId: nextWallpaper
		}
		if (hasHideTabBar) next.hideTabBar = nextHideTabBar
		if (hasHideToolbar) next.hideToolbar = nextHideToolbar
		if (hasHideStats) next.hideStats = nextHideStats
		if (parsed.cssVars !== undefined || current.cssVars !== undefined) next.cssVars = nextCssVars
		return { ok: true, next }
	} catch (err) {
		return { ok: false, error: err?.message ?? String(err) }
	}
}
