import { mount } from 'svelte';
import renderer from './renderer-web.js';
import App from './App.svelte';

const target = document.getElementById('app');
mount(App, { target, renderer });
