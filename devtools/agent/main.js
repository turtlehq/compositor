// Entry point of a devtools build: the normal app, plus the agent.
import { start as startApp, stop as stopApp } from '../../src/main.js';
import { connect, disconnect } from './connection.js';
import { initPick, teardownPick } from './pick.js';

export function start(stage, parking, pickOverlay, devtoolsWindow) {
	disconnect();
	teardownPick();
	const app = startApp(stage, parking);
	initPick(pickOverlay, devtoolsWindow);
	connect(stage);
	return app;
}

export function stop() {
	disconnect();
	teardownPick();
	stopApp();
}