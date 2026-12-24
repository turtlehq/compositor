import { mount } from 'svelte';
import renderer from './renderer-web.js';
import { setOverlay } from './overlay.js';
import App from '../examples/App.svelte';

// Create the portal overlay container at the body level.
const portalRoot = document.createElement('div');
portalRoot.id = 'portal-root';
portalRoot.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:10000;';
document.body.appendChild(portalRoot);
setOverlay(portalRoot);

const target = document.getElementById('app');
mount(App, { target, renderer });
