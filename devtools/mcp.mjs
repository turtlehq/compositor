#!/usr/bin/env node
// MCP server over stdio. It only passes calls to the hub, so it can start
// before the app does and outlive it.
import { readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { call } from './hub.mjs';

const id = { type: 'string', description: 'An element id from tree, such as "1.12". Ids change when the app reloads.' };

export const tools = [
	{
		name: 'tree',
		description:
			'List the elements of the running svelte-qml app, one per line: id, tag, text, size and position in the window, source line, listeners, and how often it was updated since it was created.',
		inputSchema: {
			type: 'object',
			properties: {
				id: { ...id, description: `Only this element and what is in it. ${id.description}` },
				depth: { type: 'integer', minimum: 0, description: 'How many levels to go down. Default: all.' },
				match: { type: 'string', description: 'Only elements whose line or classes contain this text, as a flat list.' },
				limit: { type: 'integer', minimum: 1, description: 'Most lines to return. Default: 300.' }
			}
		},
		annotations: { readOnlyHint: true }
	},
	{
		name: 'inspect',
		description:
			'Everything about one element: source, the components it was created in, classes, attributes, the layout it asked for, the sizes the layout engine measured, its parent\'s layout, the state of its QML item, updates by attribute, and warnings.',
		inputSchema: { type: 'object', properties: { id }, required: ['id'] },
		annotations: { readOnlyHint: true }
	},
	{
		name: 'highlight',
		description: 'Draw a labelled frame around an element in the app window, to show the user which one it is.',
		inputSchema: {
			type: 'object',
			properties: { id, seconds: { type: 'number', exclusiveMinimum: 0, maximum: 60, description: 'Default: 3.' } },
			required: ['id']
		},
		annotations: { readOnlyHint: true }
	},
	{
		name: 'click',
		description:
			'Click the middle of an element with a real mouse event, scrolling it into view first. Says which element received the click, so a covered or disabled one shows up. Call tree or screenshot afterwards to see what it did.',
		inputSchema: { type: 'object', properties: { id }, required: ['id'] },
		annotations: { readOnlyHint: false }
	},
	{
		name: 'screenshot',
		description: 'A picture of the app window, or of one element as it appears there. It includes any highlight.',
		inputSchema: {
			type: 'object',
			properties: { id: { ...id, description: `Only this element. Default: the whole window. ${id.description}` } }
		},
		annotations: { readOnlyHint: true }
	}
];

let shots = 0;

async function runTool(name, args, ask) {
	if (name !== 'screenshot') {
		const value = await ask(name, args);
		return [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }];
	}
	// QML can save a picture but not send one, so it goes through a file.
	const path = join(tmpdir(), `svelte-qml-${process.pid}-${++shots}.png`);
	try {
		const taken = await ask(name, { id: args.id, path });
		const data = await readFile(path, 'base64').catch(() => {
			throw new Error('The app could not save the picture on this machine.');
		});
		const image = { type: 'image', data, mimeType: 'image/png' };
		return taken?.note ? [image, { type: 'text', text: taken.note }] : [image];
	} finally {
		await rm(path, { force: true });
	}
}

export async function handle({ method, params }, ask = call) {
	switch (method) {
		case 'initialize':
			return {
				protocolVersion: params?.protocolVersion ?? '2025-06-18',
				capabilities: { tools: {} },
				serverInfo: { name: 'svelte-qml-devtools', version: '0.1.0' }
			};
		case 'ping':
			return {};
		case 'tools/list':
			return { tools };
		case 'tools/call': {
			if (!tools.some((tool) => tool.name === params?.name)) {
				throw Object.assign(new Error(`Unknown tool ${params?.name}.`), { code: -32602 });
			}
			try {
				return { content: await runTool(params.name, params.arguments ?? {}, ask) };
			} catch (error) {
				return { content: [{ type: 'text', text: error.message }], isError: true };
			}
		}
		default:
			throw Object.assign(new Error(`Unknown method ${method}.`), { code: -32601 });
	}
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
	const reply = (message) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
	createInterface({ input: process.stdin }).on('line', async (text) => {
		if (!text.trim()) return;
		let message;
		try {
			message = JSON.parse(text);
		} catch {
			return reply({ id: null, error: { code: -32700, message: 'Not JSON.' } });
		}
		if (message.id === undefined) return; // a notification
		try {
			reply({ id: message.id, result: await handle(message) });
		} catch (error) {
			reply({ id: message.id, error: { code: error.code ?? -32603, message: error.message } });
		}
	});
}
