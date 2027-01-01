#!/usr/bin/env node
// MCP server over stdio. It only passes calls to the hub, so it can start
// before the app does and outlive it.
import { readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { call } from './hub.mjs';

const id = { type: 'string', description: 'An element id from tree, such as "1.12". After a reload an old id still works if its element can be found again; the answer then gives its new id.' };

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
		name: 'type',
		description:
			'Send real key events: type text, then press a key if one is given. Goes to the element with that id, or else to whatever has focus. Says what the field holds afterwards and where focus went. To replace a value, press Ctrl+A first.',
		inputSchema: {
			type: 'object',
			properties: {
				id: { ...id, description: `The element to focus first. Default: leave focus where it is. ${id.description}` },
				text: { type: 'string', description: 'Plain ASCII. A line break presses Enter.' },
				key: { type: 'string', description: 'A key such as Enter, Escape, Tab, ArrowDown or a, with modifiers as in Shift+Tab or Ctrl+A.' }
			}
		},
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
	},
	{
		name: 'selected',
		description:
			'What the person picked in the devtools window: id, tag, classes, source, where it is used, and its box. Call this when someone says "this", "the selected one", or "make it wider" without naming an id.',
		inputSchema: { type: 'object', properties: {} },
		annotations: { readOnlyHint: true }
	},
	{
		name: 'sheet',
		description:
			'Read the Horizon runtime formula sheet: source defaults, live overrides, revision, and curve samples. Optional path returns one leaf such as curves.snappy or tree.tabsMove.durationMs. Web persists overrides to localStorage key horizon-formula-sheet:v1; Qt overrides are session-only in memory. Fails with a clear error if Horizon has not registered the command in this build.',
		inputSchema: {
			type: 'object',
			properties: {
				path: { type: 'string', description: 'Optional leaf path, for example curves.snappy.' }
			}
		},
		annotations: { readOnlyHint: true }
	},
	{
		name: 'setFormula',
		description:
			'Compile and apply one kernel-fn formula override. On success the next animation or evaluation uses the new value. Web persists the override under localStorage key horizon-formula-sheet:v1; Qt overrides are session-only in memory. Invalid patches return structured errors and keep the last-good sheet.',
		inputSchema: {
			type: 'object',
			properties: {
				path: { type: 'string', description: 'Leaf path, for example curves.snappy or tree.tabsMove.durationMs.' },
				expression: { type: 'string', description: 'kernel-fn expression, for example $bezier($t, 0.2, 0, 0, 1) or 240.' }
			},
			required: ['path', 'expression']
		},
		annotations: { readOnlyHint: false }
	},
	{
		name: 'resetFormulas',
		description:
			'Clear one live formula override, or every override when path is omitted. Restores source defaults and persisted settings. Qt overrides are session-only; web also clears localStorage key horizon-formula-sheet:v1.',
		inputSchema: {
			type: 'object',
			properties: {
				path: { type: 'string', description: 'Optional leaf path to reset. Omit to reset every live override.' }
			}
		},
		annotations: { readOnlyHint: false }
	},
	{
		name: 'stageSnapshot',
		description:
			'Read the live Horizon StageSnapshot: workspaces, layouts, active lens, settings, resolved shortcuts, and formula revision. Fails with a clear error if Horizon has not registered the command in this build.',
		inputSchema: {
			type: 'object',
			properties: {}
		},
		annotations: { readOnlyHint: true }
	},
	{
		name: 'stageCommands',
		description:
			'List all available Horizon StageCommands descriptors and their JSON argument schemas.',
		inputSchema: {
			type: 'object',
			properties: {}
		},
		annotations: { readOnlyHint: true }
	},
	{
		name: 'runStageCommand',
		description:
			'Invoke or dry-run one named Horizon StageCommand (workspace.*, pane.*, tab.*, settings.*, shortcuts.*, formula.*, stage.*, problems.*, trellis.*). Returns an ADR-0017 ok/error envelope.',
		inputSchema: {
			type: 'object',
			properties: {
				command: { type: 'string', description: 'Command id from stageCommands, for example workspace.create or settings.patch.' },
				args: { type: 'object', description: 'Command argument object matching the descriptor schema.' },
				dryRun: { type: 'boolean', description: 'When true, validate without mutating state.' },
				actor: { type: 'string', description: 'Caller identity for the audit log (default: agent).' },
				origin: { type: 'string', description: 'Caller origin for the audit log (default: devtools).' }
			},
			required: ['command']
		},
		annotations: { readOnlyHint: false }
	},
	{
		name: 'trellisSync',
		description:
			'Run an awaited pull, push, or bidirectional sync between Horizon Compositor and the connected TrellisDB Hub, returning settled sync status and any validation Problems.',
		inputSchema: {
			type: 'object',
			properties: {
				direction: { type: 'string', enum: ['both', 'pull', 'push'], description: 'Sync direction (default: both).' }
			}
		},
		annotations: { readOnlyHint: false }
	}
];

let shots = 0;

async function runTool(name, args, ask) {
	if (name === 'selected') {
		const body = await ask('selected', args);
		const payload = body?.value == null ? body : body.value;
		return [{ type: 'text', text: JSON.stringify(payload, null, 2) }];
	}
	if (name !== 'screenshot') {
		const value = await ask(name, args);
		return [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }];
	}
	// QML can save a picture but not send one, so it goes through a file.
	const path = join(tmpdir(), `svelte-qml-${process.pid}-${++shots}.png`);
	try {
		const taken = await ask(name, { ...args, path });
		const data = await readFile(path, 'base64').catch(() => {
			throw new Error('The app could not save the picture on this machine.');
		});
		const image = { type: 'image', data, mimeType: 'image/png' };
		const notes = [taken?.formerId && `${taken.formerId}, from before the reload, is now ${taken.id}.`, taken?.note].filter(Boolean);
		return [image, ...notes.map((text) => ({ type: 'text', text }))];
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
