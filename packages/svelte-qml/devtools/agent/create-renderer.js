// Stands in for `svelte/renderer` in a devtools build (see ../esbuild.mjs), so
// src/renderer.js is watched without knowing about it.
import { createRenderer as create } from 'svelte/renderer';
import { track } from './track.js';

export const createRenderer = (operations) => create(track(operations));
