/**
 * Design-taste invariants from DESIGN.md (auto-run by scripts/run-unit-smokes.mjs).
 *
 * Check A: No bare hex colors inside component `<style>` blocks (fallbacks inside `var(..., #...)` allowed).
 * Check B: Chrome `<Icon>` size parity (`size={12}`, with `size={11}` exempted for overflow chevrons).
 * Check C: No resting split-divider borders or outer tab-bar/body borders in `src/lib/horizon-layout.css`.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

function svelteFilesIn(relDir: string): string[] {
	const dir = join(root, relDir);
	return readdirSync(dir, { withFileTypes: true })
		.filter((entry) => entry.isFile() && entry.name.endsWith('.svelte'))
		.map((entry) => join(relDir, entry.name))
		.sort();
}

function lineNumberAt(text: string, index: number): number {
	let line = 1;
	for (let i = 0; i < index; i++) {
		if (text.charCodeAt(i) === 10) line++;
	}
	return line;
}

function stripVarFallbacks(css: string): string {
	// Iteratively strip the fallback argument after `,` inside `var(--name, fallback)`.
	let out = css;
	const varPattern = /var\(\s*--[\w-]+\s*,([^()]*)\)/g;
	let prev: string;
	do {
		prev = out;
		out = out.replace(varPattern, 'var()');
	} while (out !== prev);
	return out;
}

// ── Check A: No bare hex colors in component `<style>` blocks ──
const styleTargets = [...svelteFilesIn('src/lib'), ...svelteFilesIn('src/routes')];
const hexViolations: string[] = [];

for (const relPath of styleTargets) {
	const src = readFileSync(join(root, relPath), 'utf8');
	const styleRegex = /<style\b[^>]*>([\s\S]*?)<\/style>/g;
	let styleMatch: RegExpExecArray | null;
	while ((styleMatch = styleRegex.exec(src)) !== null) {
		const rawBlock = styleMatch[1] ?? '';
		const blockOffset = styleMatch.index + styleMatch[0].indexOf(rawBlock);
		const withoutComments = rawBlock.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
		const scrubbed = stripVarFallbacks(withoutComments);
		const hexRegex = /#[0-9a-fA-F]{3,8}\b/g;
		let hexMatch: RegExpExecArray | null;
		while ((hexMatch = hexRegex.exec(scrubbed)) !== null) {
			const absIndex = blockOffset + hexMatch.index;
			hexViolations.push(`${relPath}:${lineNumberAt(src, absIndex)} bare hex ${hexMatch[0]}`);
		}
	}
}

assert.equal(
	hexViolations.length,
	0,
	`Check A failed — bare hex colors found in component <style> blocks:\n${hexViolations.join('\n')}`
);

// ── Check B: Chrome `<Icon>` size parity ──
const CHEVRON_EXEMPT = new Set(['chevron-left', 'chevron-right']);
const iconViolations: string[] = [];

function checkIconTags(relPath: string, src: string, regionStart: number, region: string) {
	const iconRegex = /<Icon\b[^>]*\/?>/g;
	let match: RegExpExecArray | null;
	while ((match = iconRegex.exec(region)) !== null) {
		const tag = match[0];
		const line = lineNumberAt(src, regionStart + match.index);
		const sizeMatch = tag.match(/\bsize=\{(\d+)\}/);
		if (!sizeMatch) {
			iconViolations.push(`${relPath}:${line} missing explicit size={12} on ${tag}`);
			continue;
		}
		const size = Number(sizeMatch[1]);
		if (size === 12) continue;
		const nameMatch = tag.match(/\bname="([^"]+)"/);
		if (size === 11 && nameMatch && CHEVRON_EXEMPT.has(nameMatch[1]!)) continue;
		iconViolations.push(`${relPath}:${line} expected size={12}, got size={${size}} in ${tag}`);
	}
}

// Check full files for WorkspaceBar, PaneActionsMenu, and TabGroup.
for (const relPath of [
	'src/routes/WorkspaceBar.svelte',
	'src/routes/PaneActionsMenu.svelte',
	'src/lib/TabGroup.svelte'
]) {
	const src = readFileSync(join(root, relPath), 'utf8');
	checkIconTags(relPath, src, 0, src);
}

// Check only the status bar snippets in src/routes/+page.svelte.
{
	const relPath = 'src/routes/+page.svelte';
	const src = readFileSync(join(root, relPath), 'utf8');
	for (const snippetName of ['shellSidebarToggle', 'statusTray']) {
		const snippetRegex = new RegExp(`\\{#snippet ${snippetName}\\([^)]*\\)\\}([\\s\\S]*?)\\{/snippet\\}`);
		const match = snippetRegex.exec(src);
		assert.ok(match, `Check B failed — could not locate snippet "${snippetName}" in ${relPath}`);
		const body = match[1]!;
		const bodyStart = match.index + match[0].indexOf(body);
		checkIconTags(relPath, src, bodyStart, body);
	}
}

assert.equal(
	iconViolations.length,
	0,
	`Check B failed — chrome <Icon> size parity violations:\n${iconViolations.join('\n')}`
);

// ── Check C: No resting split-divider borders or outer tab-bar/body borders ──
const cssPath = 'src/lib/horizon-layout.css';
const css = readFileSync(join(root, cssPath), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function findRuleBodies(selectorSnippet: string): string[] {
	const bodies: string[] = [];
	const ruleRegex = /([^{}]+)\{([^{}]*)\}/g;
	let match: RegExpExecArray | null;
	while ((match = ruleRegex.exec(css)) !== null) {
		const selector = match[1]!.replace(/\s+/g, ' ').trim();
		const selectors = selector.split(',').map((s) => s.trim());
		if (selectors.includes(selectorSnippet)) {
			bodies.push(match[2]!);
		}
	}
	return bodies;
}

const cssViolations: string[] = [];

for (const selector of [
	'.horizon-layout-split__resizer--horizontal::after',
	'.horizon-layout-split__resizer--vertical::after'
]) {
	const bodies = findRuleBodies(selector);
	if (!bodies.some((body) => /display\s*:\s*none\s*;/.test(body))) {
		cssViolations.push(`${cssPath}: ${selector} must declare display: none;`);
	}
}

for (const selector of ['.horizon-layout-tabgroup__tab-bar', '.horizon-layout-tabgroup__body']) {
	const bodies = findRuleBodies(selector);
	if (!bodies.some((body) => /\bborder\s*:\s*none\s*;/.test(body))) {
		cssViolations.push(`${cssPath}: ${selector} must declare border: none;`);
	}
}

assert.equal(
	cssViolations.length,
	0,
	`Check C failed — resting border/gutter rule violations:\n${cssViolations.join('\n')}`
);

console.log('design-taste smoke: ok');

