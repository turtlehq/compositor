// Entry point of a devtools build: the normal app, plus the agent.
import { start as startApp, stop as stopApp } from '../../src/main.js';
import { connect, disconnect } from './connection.js';

export function start(stage, parking) {
	disconnect();
	const app = startApp(stage, parking);
	connect(stage);
	return app;
}

export function stop() {
	disconnect();
	stopApp();
}
