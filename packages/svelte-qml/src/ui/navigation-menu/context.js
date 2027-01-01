import { getContext, setContext } from 'svelte';

const KEY = Symbol('ui-navigation-menu');
export const setViewportSetting = (setting) => setContext(KEY, setting);
export const getViewportSetting = () => getContext(KEY) ?? { viewport: false };
