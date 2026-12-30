import { mount } from 'svelte';
import renderer from './renderer-web.js';
import { setOverlay } from './overlay.js';
import { watchSystem } from './theme/system-web.js';
import App from '../examples/App.svelte';

const target = document.getElementById('app');

// Create the portal overlay container scoped to the stage (#app) so Dialog
// backdrops and Floating coordinates match QML 1:1.
const portalRoot = document.createElement('div');
portalRoot.id = 'portal-root';
portalRoot.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:10000;';
target.appendChild(portalRoot);
setOverlay(portalRoot);

const root = renderer.createElement('box');
root.item = target;

// Before the app is drawn, so that it starts with the right colors.
watchSystem();
mount(App, { target: root, renderer });
