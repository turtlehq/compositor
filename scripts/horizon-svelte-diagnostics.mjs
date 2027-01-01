#!/usr/bin/env node
/**
 * CLI for Horizon compositor Svelte compiler diagnostics.
 *
 * Usage:
 *   node scripts/horizon-svelte-diagnostics.mjs
 *   node scripts/horizon-svelte-diagnostics.mjs --fix-prompt
 *   node scripts/horizon-svelte-diagnostics.mjs --write-rug
 *   node scripts/horizon-svelte-diagnostics.mjs --fail-on a11y
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
	formatFixPrompt,
	scanHorizonSvelteDiagnostics,
} from './lib/horizon-svelte-diagnostics.mjs';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RUG = join(REPO_ROOT, 'rug');

const args = new Set(process.argv.slice(2));
const fixPrompt = args.has('--fix-prompt');
const writeRug = args.has('--write-rug');
const failOn = process.argv.includes('--fail-on')
	? process.argv[process.argv.indexOf('--fail-on') + 1]
	: null;

const summary = await scanHorizonSvelteDiagnostics({ repoRoot: REPO_ROOT });

if (writeRug) {
	mkdirSync(RUG, { recursive: true });
	const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
	const path = join(RUG, `horizon-svelte-diagnostics-${stamp}.json`);
	writeFileSync(path, JSON.stringify(summary, null, 2));
	console.error(`wrote ${relative(REPO_ROOT, path)}`);
}

if (fixPrompt && summary.diagnostics.length) {
	console.log(formatFixPrompt(summary.diagnostics));
} else {
	console.log(JSON.stringify(summary, null, 2));
}

if (failOn) {
	const n = summary.diagnostics.filter((d) => d.kind === failOn || d.code?.includes(failOn)).length;
	if (n > 0) process.exit(1);
}