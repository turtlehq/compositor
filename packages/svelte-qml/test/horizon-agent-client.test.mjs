import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { computeLayoutRects } from '@turtle.tech/compositor'
import {
  AGENT_LOG_STORAGE_KEY,
  AGENT_STORAGE_KEY,
  clearAgentUrl,
  createAgentTransport,
  createOllamaTransport,
  OLLAMA_INTERRUPTED_NOTICE,
  OLLAMA_MAX_RESULT_CHARS,
  OLLAMA_MAX_STEPS,
  OLLAMA_STEP_LIMIT_NOTICE,
  resolveAgentConfig,
  runLocalSlashCommand,
  saveAgentUrl
} from '../../../apps/compositor/src/model/agent-client.svelte.js'
import { createStageCommandBus } from '../../../apps/compositor/src/commands/stage-commands.js'
import { createProblemsStore } from '../../../apps/compositor/src/model/problems-store.js'

const ICONS = ['layers', 'file', 'terminal', 'folder', 'code']
const METRICS = { gap: 6, outerPadding: 0, minPaneW: 120, minPaneH: 80 }

function memStorage() {
  const m = new Map()
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)) },
    removeItem: (k) => { m.delete(k) },
    raw: m
  }
}

function startMockAgentServer() {
  const requests = []
  const sseClients = new Set()

  const server = http.createServer((req, res) => {
    const urlObj = new URL(req.url, 'http://127.0.0.1')
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      const bodyText = Buffer.concat(chunks).toString('utf8')
      const body = bodyText ? JSON.parse(bodyText) : {}
      requests.push({ method: req.method, path: urlObj.pathname, auth: req.headers.authorization || '', body })

      const sendJson = (status, payload) => {
        res.writeHead(status, { 'content-type': 'application/json' })
        res.end(JSON.stringify(payload))
      }

      if (req.method === 'POST' && urlObj.pathname === '/api/auth/redeem') {
        if (body.code !== 'PAIR-123') return sendJson(401, { error: 'Invalid code' })
        return sendJson(200, { token: 'tok-xyz' })
      }
      if (req.method === 'GET' && urlObj.pathname === '/api/chats') {
        return sendJson(200, { chats: [{ id: 'c1', title: 'Workspace chat' }] })
      }
      if (req.method === 'POST' && urlObj.pathname === '/api/chats') {
        return sendJson(201, { chat: { id: 'c1', title: 'New chat' } })
      }
      if (req.method === 'GET' && urlObj.pathname === '/api/chats/c1/events') {
        res.writeHead(200, {
          'content-type': 'text/event-stream',
          'cache-control': 'no-cache',
          connection: 'keep-alive'
        })
        res.write(
          `data: ${JSON.stringify({ type: 'snapshot', messages: [], status: 'ready', error: null })}\n\n`
        )
        sseClients.add(res)
        res.on('close', () => sseClients.delete(res))
        return
      }
      if (req.method === 'POST' && urlObj.pathname === '/api/chats/c1/messages') {
        const msg = {
          id: 'm-assistant-1',
          role: 'assistant',
          parts: [
            { type: 'tool-call', id: 'tc-1', toolName: 'stage_snapshot', args: {} },
            { type: 'tool-result', id: 'tc-1', result: 'Workspace 1 (3 panes)' },
            {
              type: 'questionnaire',
              id: 'q-1',
              status: 'pending',
              items: [
                {
                  name: 'decision',
                  prompt: 'Apply coding desk?',
                  description: 'Runs desk.applyRecipe',
                  choices: [
                    { label: 'Approve', value: 'approve' },
                    { label: 'Deny', value: 'deny' }
                  ]
                }
              ]
            }
          ]
        }
        for (const c of sseClients) {
          c.write(`data: ${JSON.stringify({ type: 'message', message: msg })}\n\n`)
          c.write(`data: ${JSON.stringify({ type: 'delta', messageId: 'm-assistant-1', part: 'text', text: 'Ready to apply.' })}\n\n`)
          c.write(`data: ${JSON.stringify({ type: 'status', status: 'awaiting-input', error: null })}\n\n`)
        }
        return sendJson(200, { ok: true })
      }
      if (req.method === 'POST' && urlObj.pathname === '/api/chats/c1/answers') {
        for (const c of sseClients) {
          c.write(`data: ${JSON.stringify({ type: 'status', status: 'ready', error: null })}\n\n`)
        }
        return sendJson(200, { ok: true })
      }
      if (req.method === 'POST' && urlObj.pathname === '/api/chats/c1/cancel') {
        return sendJson(200, { ok: true })
      }
      sendJson(404, { error: 'Not found' })
    })
  })

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        requests,
        close: () =>
          new Promise((r) => {
            for (const c of sseClients) c.end()
            sseClients.clear()
            server.close(r)
          })
      })
    })
  })
}

test('resolveAgentConfig obeys precedence and never persists pairing codes', () => {
  const storage = memStorage()
  assert.equal(resolveAgentConfig({ launchArgs: [], storage }), null)

  assert.equal(saveAgentUrl('http://127.0.0.1:4318///', storage), true)
  const storedRaw = storage.getItem(AGENT_STORAGE_KEY)
  assert.equal(storedRaw, JSON.stringify({ url: 'http://127.0.0.1:4318' }))

  const fromStorage = resolveAgentConfig({ launchArgs: [], storage })
  assert.deepEqual(fromStorage, { url: 'http://127.0.0.1:4318', code: '', token: '', autoStart: false })

  const fromGlobal = resolveAgentConfig({
    launchArgs: [],
    storage,
    globalConfig: { url: 'http://127.0.0.1:5000', token: 'gtok' }
  })
  assert.equal(fromGlobal.url, 'http://127.0.0.1:5000')
  assert.equal(fromGlobal.token, 'gtok')
  assert.equal(fromGlobal.autoStart, true)

  const fromSearch = resolveAgentConfig({
    launchArgs: [],
    storage,
    globalConfig: { url: 'http://127.0.0.1:5000' },
    search: '?agentUrl=http%3A%2F%2F127.0.0.1%3A6000&agentPair=CODE-Q'
  })
  assert.equal(fromSearch.url, 'http://127.0.0.1:6000')
  assert.equal(fromSearch.code, 'CODE-Q')

  const fromArgs = resolveAgentConfig({
    launchArgs: ['--agent-port', '7000', '--agent-pair=CODE-A'],
    search: '?agentUrl=http://127.0.0.1:6000',
    storage
  })
  assert.equal(fromArgs.url, 'http://127.0.0.1:7000')
  assert.equal(fromArgs.code, 'CODE-A')

  clearAgentUrl(storage)
  assert.equal(resolveAgentConfig({ launchArgs: [], storage }), null)
})

test('createAgentTransport redeems pairing code, streams SSE events, answers approval, and cancels', async () => {
  const srv = await startMockAgentServer()
  const events = []
  const transport = createAgentTransport({
    url: srv.url,
    code: 'PAIR-123',
    retryMs: 50
  })

  try {
    void transport.start((ev) => events.push(ev))
    await waitFor(() => events.some((e) => e.type === 'snapshot' && e.status === 'ready'))

    const sent = await transport.send('Switch to coding desk')
    assert.equal(sent, true)
    await waitFor(() => events.some((e) => e.type === 'status' && e.status === 'awaiting-input'))
    assert.ok(events.some((e) => e.type === 'message' && e.message.id === 'm-assistant-1'))
    assert.ok(events.some((e) => e.type === 'delta' && e.text === 'Ready to apply.'))

    transport.answer('q-1', { decision: 'approve' })
    await waitFor(() => {
      const idx = events.findIndex((e) => e.type === 'status' && e.status === 'awaiting-input')
      return idx >= 0 && events.slice(idx + 1).some((e) => e.type === 'status' && e.status === 'ready')
    })

    transport.cancel()
    await waitFor(() => srv.requests.some((r) => r.path === '/api/chats/c1/cancel'))

    const redeemReq = srv.requests.find((r) => r.path === '/api/auth/redeem')
    assert.equal(redeemReq.body.code, 'PAIR-123')
    const msgReq = srv.requests.find((r) => r.path === '/api/chats/c1/messages')
    assert.equal(msgReq.auth, 'Bearer tok-xyz')
    assert.equal(msgReq.body.canAsk, true)
    const ansReq = srv.requests.find((r) => r.path === '/api/chats/c1/answers')
    assert.deepEqual(ansReq.body, { id: 'q-1', answers: { decision: 'approve' } })
  } finally {
    transport.stop()
    await srv.close()
  }
})

test('runLocalSlashCommand executes /desk, /undo, /redo, /status, /problems, and /help via StageCommands', () => {
  let seq = 10
  const state = {
    desks: [
      {
        id: 'desk-1',
        name: 'Workspace 1',
        icon: 'layers',
        config: { root: { id: 'p-1', tabs: ['v-1'], activeTabIndex: 0 } },
        focusedPaneId: 'p-1'
      }
    ],
    activeDeskIndex: 0,
    viewTitles: { 'v-1': 'Main' },
    viewIcons: { 'v-1': 'file' }
  }
  const problems = createProblemsStore()
  const bus = createStageCommandBus({
    problems,
    computeLayoutRects,
    metrics: METRICS,
    getIconChoices: () => ICONS,
    allocId: (prefix) => `${prefix}-${++seq}`,
    getSnapshot: () => ({
      version: 1,
      activeDeskIndex: state.activeDeskIndex,
      desks: state.desks.map((d) => ({
        id: d.id,
        name: d.name,
        icon: d.icon,
        root: d.config.root,
        focusedPaneId: d.focusedPaneId
      })),
      viewTitles: { ...state.viewTitles },
      viewIcons: { ...state.viewIcons }
    }),
    applySnapshot: (snap) => {
      state.activeDeskIndex = snap.activeDeskIndex
      state.desks = snap.desks.map((d) => ({
        id: d.id,
        name: d.name,
        icon: d.icon,
        config: { root: d.root },
        focusedPaneId: d.focusedPaneId
      }))
      state.viewTitles = { ...snap.viewTitles }
      state.viewIcons = { ...snap.viewIcons }
      return { ok: true }
    },
    applyDeskRecipe: (compiled) => {
      const d = state.desks[state.activeDeskIndex]
      d.config = compiled.config
      if (compiled.name) d.name = compiled.name
      return { ok: true, workspaceIndex: state.activeDeskIndex }
    }
  })

  assert.equal(runLocalSlashCommand('hello world', bus).handled, false)
  assert.equal(runLocalSlashCommand('/help', bus).ok, true)

  const desk = runLocalSlashCommand('/desk coding Code Desk', bus)
  assert.equal(desk.handled, true)
  assert.equal(desk.ok, true)
  assert.equal(state.desks[0].name, 'Code Desk')

  const status = runLocalSlashCommand('/status', bus)
  assert.equal(status.ok, true)
  assert.ok(status.summary.includes('Code Desk'))

  const probs = runLocalSlashCommand('/problems', bus)
  assert.equal(probs.ok, true)
  assert.ok(probs.summary.includes('No problems'))

  const undo = runLocalSlashCommand('/undo', bus)
  assert.equal(undo.ok, true)
  assert.equal(state.desks[0].name, 'Workspace 1')

  const redo = runLocalSlashCommand('/redo', bus)
  assert.equal(redo.ok, true)
  assert.equal(state.desks[0].name, 'Code Desk')

  const bad = runLocalSlashCommand('/nope', bus)
  assert.equal(bad.handled, true)
  assert.equal(bad.ok, false)
})

test('createOllamaTransport auto-runs read tools and gates mutating stage tools behind Approve/Deny', async () => {
  let appliedPreset = null
  const stageBus = {
    getSnapshot: () => ({
      activeDesk: 0,
      desks: [{ root: { id: 'p-1', tabs: ['v-1'], activeTabIndex: 0 } }],
      deskNames: ['Workspace 1'],
      stageRevision: 2
    }),
    getRevision: () => 2,
    runCommand: (cmd, args, opts = {}) => {
      if (opts.dryRun) {
        if (cmd === 'desk.applyRecipe') {
          return {
            ok: true,
            data: { dryRun: true, preset: args.preset, paneCount: 3, tabCount: 4, createWorkspace: false }
          }
        }
        return { ok: true, data: { dryRun: true, uri: args.uri || '', action: args.action || 'open' } }
      }
      if (cmd === 'desk.applyRecipe') {
        appliedPreset = args.preset
        return { ok: true, data: { applied: true, preset: args.preset, paneCount: 3 } }
      }
      return { ok: true, data: {} }
    }
  }

  let chatCalls = 0
  const requestFn = async ({ url }) => {
    if (url.endsWith('/api/tags')) {
      return { ok: true, status: 200, json: { models: [{ name: 'gemma4:e2b' }] } }
    }
    if (url.endsWith('/api/chat')) {
      chatCalls += 1
      if (chatCalls === 1) {
        return {
          ok: true,
          status: 200,
          json: {
            message: {
              role: 'assistant',
              content: '',
              tool_calls: [{ function: { name: 'desk_apply_recipe', arguments: { preset: 'coding' } } }]
            }
          }
        }
      }
      return {
        ok: true,
        status: 200,
        json: { message: { role: 'assistant', content: 'Applied coding desk!' } }
      }
    }
    return { ok: false, status: 404, error: 'Not found' }
  }

  const events = []
  const transport = createOllamaTransport({
    url: 'http://127.0.0.1:11434',
    model: 'gemma4:e2b',
    stageBus,
    requestFn
  })

  await transport.start((ev) => events.push(ev))
  assert.equal(transport.model, 'gemma4:e2b')
  assert.ok(events.some((e) => e.type === 'snapshot' && e.status === 'ready'))

  await transport.send('Switch to coding layout')
  const qMsg = events.find((e) => e.type === 'message' && e.message.parts.some((p) => p.type === 'questionnaire'))
  assert.ok(qMsg, 'mutating tool should emit pending approval questionnaire')
  assert.equal(appliedPreset, null, 'must not mutate before approval')

  const qPart = qMsg.message.parts.find((p) => p.type === 'questionnaire')
  transport.answer(qPart.id, { decision: 'approve' })
  await waitFor(() => events.some((e) => e.type === 'message' && e.message.parts.some((p) => p.text === 'Applied coding desk!')))
  assert.equal(appliedPreset, 'coding')
})

test('createOllamaTransport settles every tool call in a batch with matching tool messages', async () => {
  const executed = []
  const stageBus = {
    getSnapshot: () => ({ activeDesk: 0, desks: [{ root: { tabs: [] } }], deskNames: ['Workspace 1'], stageRevision: 1 }),
    getRevision: () => 1,
    runCommand: (cmd, args, opts = {}) => {
      if (opts.dryRun) {
        if (cmd === 'desk.applyRecipe') {
          return { ok: true, data: { dryRun: true, preset: args.preset, paneCount: 3, tabCount: 4 } }
        }
        return {
          ok: true,
          data: { dryRun: true, uri: args.uri || '', action: args.action || 'open', title: args.title || args.uri || '' }
        }
      }
      executed.push({ cmd, args })
      return { ok: true, data: { ok: true } }
    }
  }
  const chatBodies = []
  let chatCalls = 0
  const requestFn = async ({ url, body }) => {
    if (url.endsWith('/api/tags')) {
      return { ok: true, status: 200, json: { models: [{ name: 'gemma4:e2b' }] } }
    }
    if (url.endsWith('/api/chat')) {
      chatCalls += 1
      chatBodies.push(JSON.parse(body))
      if (chatCalls === 1) {
        return {
          ok: true,
          status: 200,
          json: {
            message: {
              role: 'assistant',
              content: '',
              tool_calls: [
                { function: { name: 'entity_resolve', arguments: { query: '@Horizon' } } },
                { function: { name: 'desk_apply_recipe', arguments: '{"preset":"coding"}' } },
                { function: { name: 'entity_open', arguments: { uri: 'trellis://entity/one' } } }
              ]
            }
          }
        }
      }
      return { ok: true, status: 200, json: { message: { role: 'assistant', content: 'All set.' } } }
    }
    return { ok: false, status: 404, error: 'Not found' }
  }

  const events = []
  const transport = createOllamaTransport({ stageBus, requestFn })
  await transport.start((ev) => events.push(ev))
  transport.send('Rearrange and open one')

  const pendingIds = () => {
    const ids = []
    for (const e of events) {
      if (e.type !== 'message' || !e.message) continue
      for (const p of e.message.parts || []) {
        if (p.type === 'questionnaire' && p.status === 'pending') ids.push(p.id)
      }
    }
    return [...new Set(ids)]
  }

  await waitFor(() => pendingIds().length === 1)
  const firstQ = pendingIds()[0]
  transport.answer(firstQ, { decision: 'approve' })
  await waitFor(() => {
    const parts = events.filter((e) => e.type === 'message' && e.message && e.message.parts).at(-1).message.parts
    return parts.some((p) => p.type === 'questionnaire' && p.status === 'approved') &&
      parts.some((p) => p.type === 'questionnaire' && p.status === 'pending')
  })
  const pending = events.filter((e) => e.type === 'message' && e.message && e.message.parts).at(-1).message.parts
    .find((p) => p.type === 'questionnaire' && p.status === 'pending')
  transport.answer(pending.id, { decision: 'deny' })
  await waitFor(() => events.some((e) => e.type === 'message' && e.message && e.message.parts.some((p) => p.text === 'All set.')))

  assert.equal(executed.filter((x) => x.cmd === 'desk.applyRecipe').length, 1, 'approved call ran once')
  assert.equal(executed.filter((x) => x.cmd === 'entity.open').length, 0, 'denied call did not mutate')

  const second = chatBodies[1]
  assert.ok(second, 'a follow-up request was sent after the batch settled')
  const toolMessages = second.messages.filter((m) => m.role === 'tool')
  assert.equal(toolMessages.length, 3, 'one tool reply per tool_call')
  assert.ok(toolMessages.every((m) => typeof m.content === 'string' && m.content.length > 0))
  assert.ok(toolMessages.some((m) => m.name === 'entity_open' && /declined/.test(m.content)))
})

test('createOllamaTransport caps the tool loop with a wrap-up notice', async () => {
  const stageBus = {
    getSnapshot: () => ({ activeDesk: 0, desks: [{ root: { tabs: [] } }], deskNames: ['Workspace 1'], stageRevision: 0 }),
    runCommand: () => ({ ok: true, data: {} })
  }
  let chatCalls = 0
  const requestFn = async ({ url }) => {
    if (url.endsWith('/api/tags')) return { ok: true, status: 200, json: { models: [{ name: 'gemma4:e2b' }] } }
    chatCalls += 1
    return {
      ok: true,
      status: 200,
      json: {
        message: {
          role: 'assistant',
          content: '',
          tool_calls: [{ function: { name: 'stage_snapshot', arguments: {} } }]
        }
      }
    }
  }
  const events = []
  const transport = createOllamaTransport({ stageBus, requestFn })
  await transport.start((ev) => events.push(ev))
  await transport.send('loop forever')

  assert.equal(chatCalls, OLLAMA_MAX_STEPS)
  const lastMessage = events.filter((e) => e.type === 'message' && e.message).at(-1).message
  assert.ok(lastMessage.parts.some((p) => p.text === OLLAMA_STEP_LIMIT_NOTICE))
  assert.equal(events.at(-1).status, 'ready')
})

test('createOllamaTransport cancel aborts in-flight requests and never mutates after cancel', async () => {
  for (const mode of ['inflight', 'pending-approval']) {
    let mutated = false
    const stageBus = {
      getSnapshot: () => ({ activeDesk: 0, desks: [{ root: { tabs: [] } }], deskNames: ['Workspace 1'], stageRevision: 0 }),
      getRevision: () => 0,
      runCommand: (cmd, args, opts = {}) => {
        if (opts.dryRun) return { ok: true, data: { dryRun: true, preset: args.preset, paneCount: 3, tabCount: 4 } }
        mutated = true
        return { ok: true, data: {} }
      }
    }
    const bodies = []
    let gate = null
    let calls = 0
    const requestFn = async ({ url, body, signal }) => {
      if (url.endsWith('/api/tags')) return { ok: true, status: 200, json: { models: [{ name: 'gemma4:e2b' }] } }
      calls += 1
      bodies.push(JSON.parse(body))
      const toolReply = {
        ok: true,
        status: 200,
        json: {
          message: {
            role: 'assistant',
            content: '',
            tool_calls: [{ function: { name: 'desk_apply_recipe', arguments: { preset: 'coding' } } }]
          }
        }
      }
      if (mode === 'inflight' && calls === 1) {
        gate = { signal }
        return await new Promise((resolve) => {
          gate.resolve = () => resolve(toolReply)
        })
      }
      if (mode === 'pending-approval' && calls === 1) return toolReply
      return { ok: true, status: 200, json: { message: { role: 'assistant', content: 'Stopped.' } } }
    }
    const events = []
    const transport = createOllamaTransport({ stageBus, requestFn })
    await transport.start((ev) => events.push(ev))
    const pending = transport.send('apply coding')
    await waitFor(() => (mode === 'inflight' ? gate && gate.signal : events.some((e) => e.type === 'status' && e.status === 'awaiting-input')))
    transport.cancel()
    assert.equal(events.at(-1).status, 'ready')
    if (mode === 'inflight') {
      assert.equal(gate.signal.aborted, true, 'in-flight request signal aborted')
      gate.resolve()
    }
    await pending
    await new Promise((r) => setTimeout(r, 20))
    assert.equal(mutated, false, `${mode}: cancelled turn must not mutate`)
    await transport.send('next')
    const messages = bodies.at(-1).messages
    const toolMsgs = messages.filter((m) => m.role === 'tool')
    if (mode === 'inflight') {
      assert.equal(toolMsgs.length, 0)
      assert.ok(
        !messages.some((m) => m.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length > 0),
        'cancelled in-flight reply is never committed to history'
      )
    } else {
      assert.ok(toolMsgs.some((m) => /cancelled/.test(m.content)), `${mode}: history keeps a tool reply for the cancelled call`)
    }
  }
})

test('createOllamaTransport previews gated tools with dryRun and enforces expectedRevision', async () => {
  let revision = 5
  let mutated = false
  let lastExpected = null
  const stageBus = {
    getRevision: () => revision,
    getSnapshot: () => ({ activeDesk: 0, desks: [], deskNames: ['Workspace 1'], stageRevision: revision }),
    runCommand: (cmd, args, opts = {}) => {
      if (opts.dryRun) {
        return { ok: true, data: { dryRun: true, preset: args.preset, paneCount: 3, tabCount: 4 } }
      }
      lastExpected = opts.expectedRevision
      if (opts.expectedRevision !== revision) {
        return {
          ok: false,
          error: {
            code: 'conflict',
            message: `Revision conflict: expected ${opts.expectedRevision}, current ${revision}`
          }
        }
      }
      mutated = true
      revision += 1
      return { ok: true, data: { applied: true, preset: args.preset } }
    }
  }
  const bodies = []
  let calls = 0
  const requestFn = async ({ url, body }) => {
    if (url.endsWith('/api/tags')) return { ok: true, status: 200, json: { models: [{ name: 'gemma4:e2b' }] } }
    calls += 1
    bodies.push(JSON.parse(body))
    if (calls === 1) {
      return {
        ok: true,
        status: 200,
        json: {
          message: {
            role: 'assistant',
            content: '',
            tool_calls: [{ function: { name: 'desk_apply_recipe', arguments: { preset: 'coding' } } }]
          }
        }
      }
    }
    return { ok: true, status: 200, json: { message: { role: 'assistant', content: 'Done.' } } }
  }
  const events = []
  const transport = createOllamaTransport({ stageBus, requestFn })
  await transport.start((ev) => events.push(ev))
  await transport.send('Apply coding')

  const qMsg = events.find((e) => e.type === 'message' && e.message.parts.some((p) => p.type === 'questionnaire'))
  assert.ok(qMsg)
  const qPart = qMsg.message.parts.find((p) => p.type === 'questionnaire')
  const desc = qPart.items[0].description
  assert.ok(desc.includes('Preset coding') && desc.includes('3 panes') && desc.includes('4 tabs'), `human preview: ${desc}`)
  assert.ok(!desc.includes('{'), 'preview is not raw JSON')
  assert.deepEqual(qPart.items[0].choices.map((c) => c.value), ['approve', 'deny', 'allow-all'])

  revision = 6 // the stage changed while the card was open
  transport.answer(qPart.id, { decision: 'approve' })
  await waitFor(() => events.some((e) => e.message && e.message.parts.some((p) => p.text === 'Done.')))
  assert.equal(mutated, false, 'stale approval must not mutate')
  assert.equal(lastExpected, 5)
  const toolMsg = bodies[1].messages.find((m) => m.role === 'tool')
  assert.ok(/Revision conflict/.test(toolMsg.content))
})

test('createOllamaTransport allow-all-this-turn covers the rest of the turn and resets next turn', async () => {
  let revision = 1
  const realCalls = []
  const stageBus = {
    getRevision: () => revision,
    getSnapshot: () => ({ activeDesk: 0, desks: [], deskNames: ['Workspace 1'], stageRevision: revision }),
    runCommand: (cmd, args, opts = {}) => {
      if (opts.dryRun) {
        if (cmd === 'desk.applyRecipe') {
          return { ok: true, data: { dryRun: true, preset: args.preset, paneCount: 3, tabCount: 4 } }
        }
        if (cmd === 'entity.open') {
          return {
            ok: true,
            data: { dryRun: true, uri: args.uri, title: args.title || args.uri, action: args.action || 'open' }
          }
        }
        if (cmd === 'formula.set') {
          return { ok: true, data: { dryRun: true, path: args.path, expression: args.expression } }
        }
        return { ok: true, data: { dryRun: true } }
      }
      if (opts.expectedRevision !== revision) {
        return {
          ok: false,
          error: {
            code: 'conflict',
            message: `Revision conflict: expected ${opts.expectedRevision}, current ${revision}`
          }
        }
      }
      realCalls.push({ cmd, expectedRevision: opts.expectedRevision })
      revision += 1
      return { ok: true, data: { ok: true } }
    }
  }
  const chatReplies = [
    { tool_calls: [{ function: { name: 'desk_apply_recipe', arguments: { preset: 'coding' } } }] },
    {
      tool_calls: [
        { function: { name: 'entity_open', arguments: { uri: 'trellis://entity/roadmap', title: 'Roadmap' } } },
        { function: { name: 'formula_set', arguments: { path: 'geometry.radiusLayer2', expression: '14' } } }
      ]
    },
    { content: 'All done.' },
    { tool_calls: [{ function: { name: 'desk_apply_recipe', arguments: { preset: 'split' } } }] },
    { content: 'Stopped again.' }
  ]
  let replyIndex = 0
  const requestFn = async ({ url }) => {
    if (url.endsWith('/api/tags')) return { ok: true, status: 200, json: { models: [{ name: 'gemma4:e2b' }] } }
    const reply = chatReplies[replyIndex++]
    return {
      ok: true,
      status: 200,
      json: {
        message: {
          role: 'assistant',
          content: reply.content || '',
          ...(reply.tool_calls ? { tool_calls: reply.tool_calls } : {})
        }
      }
    }
  }
  const events = []
  const transport = createOllamaTransport({ stageBus, requestFn })
  await transport.start((ev) => events.push(ev))

  const pendingQuestion = () => {
    const byId = new Map()
    for (const e of events) {
      if (e.type === 'message' && e.message) byId.set(e.message.id, e.message)
    }
    for (const msg of byId.values()) {
      for (const p of msg.parts || []) {
        if (p.type === 'questionnaire' && p.status === 'pending') return p
      }
    }
    return null
  }

  await transport.send('Do all')
  const first = pendingQuestion()
  assert.ok(first)
  transport.answer(first.id, { decision: 'allow-all' })
  await waitFor(() => events.some((e) => e.message && e.message.parts.some((p) => p.text === 'All done.')))
  assert.deepEqual(realCalls.map((c) => c.cmd), ['desk.applyRecipe', 'entity.open', 'formula.set'])
  assert.deepEqual(realCalls.map((c) => c.expectedRevision), [1, 2, 3])

  const qIds = new Set()
  for (const e of events) {
    if (e.type !== 'message' || !e.message) continue
    for (const p of e.message.parts || []) {
      if (p.type === 'questionnaire') qIds.add(p.id)
    }
  }
  assert.equal(qIds.size, 1, 'later gated calls in the turn did not prompt again')

  await transport.send('Again')
  const second = pendingQuestion()
  assert.ok(second, 'a fresh turn asks again')
  assert.notEqual(second.id, first.id)
  transport.answer(second.id, { decision: 'deny' })
  await waitFor(() => events.some((e) => e.message && e.message.parts.some((p) => p.text === 'Stopped again.')))
  assert.equal(realCalls.length, 3, 'denied fresh-turn call did not run')
})

test('createOllamaTransport returns dryRun validation failures to the model without prompting', async () => {
  let realCalls = 0
  const stageBus = {
    getRevision: () => 0,
    getSnapshot: () => ({ activeDesk: 0, desks: [], deskNames: ['Workspace 1'], stageRevision: 0 }),
    runCommand: (cmd, args, opts = {}) => {
      if (opts.dryRun) return { ok: false, error: { code: 'validationFailed', message: 'Unknown preset "bogus"' } }
      realCalls += 1
      return { ok: true, data: {} }
    }
  }
  const bodies = []
  let calls = 0
  const requestFn = async ({ url, body }) => {
    if (url.endsWith('/api/tags')) return { ok: true, status: 200, json: { models: [{ name: 'gemma4:e2b' }] } }
    calls += 1
    bodies.push(JSON.parse(body))
    if (calls === 1) {
      return {
        ok: true,
        status: 200,
        json: {
          message: {
            role: 'assistant',
            content: '',
            tool_calls: [{ function: { name: 'desk_apply_recipe', arguments: { preset: 'bogus' } } }]
          }
        }
      }
    }
    return { ok: true, status: 200, json: { message: { role: 'assistant', content: 'I will fix that.' } } }
  }
  const events = []
  const transport = createOllamaTransport({ stageBus, requestFn })
  await transport.start((ev) => events.push(ev))
  await transport.send('Use bogus preset')

  assert.equal(
    events.some((e) => e.message && e.message.parts.some((p) => p.type === 'questionnaire')),
    false,
    'invalid calls never prompt'
  )
  assert.ok(events.some((e) => e.message && e.message.parts.some((p) => p.text === 'I will fix that.')))
  assert.equal(realCalls, 0)
  const toolMsg = bodies[1].messages.find((m) => m.role === 'tool')
  assert.ok(/Unknown preset/.test(toolMsg.content))
})

test('createOllamaTransport persists turns and restores them after reload', async () => {
  const storage = memStorage()
  const bodies = []
  const requestFn = async ({ url, body }) => {
    if (url.endsWith('/api/tags')) return { ok: true, status: 200, json: { models: [{ name: 'gemma4:e2b' }] } }
    bodies.push(JSON.parse(body))
    return { ok: true, status: 200, json: { message: { role: 'assistant', content: `reply ${bodies.length}` } } }
  }
  const first = []
  const t1 = createOllamaTransport({ stageBus: null, storage, requestFn })
  await t1.start((ev) => first.push(ev))
  await t1.send('first question')
  await waitFor(() => first.some((e) => e.message && e.message.parts.some((p) => p.text === 'reply 1')))
  const rawLog = storage.getItem(AGENT_LOG_STORAGE_KEY)
  assert.ok(rawLog && rawLog.includes('first question'), 'log persists to storage')

  const second = []
  const t2 = createOllamaTransport({ stageBus: null, storage, requestFn })
  await t2.start((ev) => second.push(ev))
  const snap = second.find((e) => e.type === 'snapshot')
  assert.ok(snap)
  assert.deepEqual(
    snap.messages.map((m) => [m.role, m.parts.map((p) => p.text).join('')]),
    [['user', 'first question'], ['assistant', 'reply 1']]
  )
  await t2.send('second question')
  const restored = bodies.at(-1).messages
  assert.ok(restored.some((m) => m.role === 'user' && m.content === 'first question'))
  assert.ok(restored.some((m) => m.role === 'assistant' && m.content === 'reply 1'))
})

test('createOllamaTransport marks an open turn interrupted on reload and closes dangling tool calls', async () => {
  const storage = memStorage()
  const stageBus = {
    getRevision: () => 1,
    getSnapshot: () => ({ activeDesk: 0, desks: [], deskNames: ['Workspace 1'], stageRevision: 1 }),
    runCommand: (cmd, args, opts = {}) => {
      if (opts.dryRun) return { ok: true, data: { dryRun: true, preset: args.preset, paneCount: 1, tabCount: 1 } }
      throw new Error('must not execute during interrupted turn')
    }
  }
  const requestFn = async ({ url }) => {
    if (url.endsWith('/api/tags')) return { ok: true, status: 200, json: { models: [{ name: 'gemma4:e2b' }] } }
    return {
      ok: true,
      status: 200,
      json: {
        message: {
          role: 'assistant',
          content: '',
          tool_calls: [{ function: { name: 'desk_apply_recipe', arguments: { preset: 'coding' } } }]
        }
      }
    }
  }
  const events1 = []
  const t1 = createOllamaTransport({ stageBus, storage, requestFn })
  await t1.start((ev) => events1.push(ev))
  await t1.send('Switch layout')
  assert.ok(events1.some((e) => e.type === 'status' && e.status === 'awaiting-input'))
  t1.stop()

  const events2 = []
  const bodies = []
  const requestFn2 = async ({ url, body }) => {
    if (url.endsWith('/api/tags')) return { ok: true, status: 200, json: { models: [{ name: 'gemma4:e2b' }] } }
    bodies.push(JSON.parse(body))
    return { ok: true, status: 200, json: { message: { role: 'assistant', content: 'Back online.' } } }
  }
  const t2 = createOllamaTransport({ stageBus, storage, requestFn: requestFn2 })
  await t2.start((ev) => events2.push(ev))
  const snap = events2.find((e) => e.type === 'snapshot')
  const flatParts = snap.messages.reduce((all, m) => all.concat(m.parts || []), [])
  assert.ok(flatParts.some((p) => p.type === 'text' && p.text === OLLAMA_INTERRUPTED_NOTICE))
  assert.ok(flatParts.some((p) => p.type === 'questionnaire' && p.status === 'denied'), 'pending approval is closed')
  assert.ok(flatParts.some((p) => p.type === 'tool-result' && /interrupted/i.test(p.result)))
  await t2.send('Continue')
  const toolMsgs = bodies.at(-1).messages.filter((m) => m.role === 'tool')
  assert.equal(toolMsgs.length, 1, 'dangling tool_call gets a matching tool reply')
  assert.ok(/interrupted/i.test(toolMsgs[0].content))

  const raw = JSON.parse(storage.getItem(AGENT_LOG_STORAGE_KEY))
  assert.ok(raw.entries.some((e) => e.kind === 'turn-end' && e.reason === 'interrupted'))

  const events3 = []
  const t3 = createOllamaTransport({ stageBus, storage, requestFn: requestFn2 })
  await t3.start((ev) => events3.push(ev))
  t3.create()
  assert.equal(storage.getItem(AGENT_LOG_STORAGE_KEY), null, 'new chat clears durable log')
})

test('createOllamaTransport bounds snapshot results and trims old tool output from outbound history', async () => {
  const viewTitles = {}
  for (let i = 0; i < 80; i++) viewTitles[`v-${i}`] = `View ${i} ${'x'.repeat(120)}`
  const stageBus = {
    getRevision: () => 1,
    getSnapshot: () => ({
      activeDesk: 0,
      desks: [{ root: { tabs: [] } }],
      deskNames: ['Workspace 1'],
      stageRevision: 1,
      viewTitles,
      viewUris: {}
    }),
    runCommand: () => ({ ok: true, data: {} })
  }
  const bodies = []
  let calls = 0
  const requestFn = async ({ url, body }) => {
    if (url.endsWith('/api/tags')) return { ok: true, status: 200, json: { models: [{ name: 'gemma4:e2b' }] } }
    calls += 1
    bodies.push(JSON.parse(body))
    if (calls === 1) {
      return {
        ok: true,
        status: 200,
        json: {
          message: {
            role: 'assistant',
            content: '',
            tool_calls: [{ function: { name: 'stage_snapshot', arguments: {} } }]
          }
        }
      }
    }
    return { ok: true, status: 200, json: { message: { role: 'assistant', content: 'Noted.' } } }
  }
  const events = []
  const t = createOllamaTransport({ stageBus, requestFn })
  await t.start((ev) => events.push(ev))
  await t.send('Describe stage')
  const toolResult = events
    .filter((e) => e.message)
    .flatMap((e) => e.message.parts || [])
    .find((p) => p.type === 'tool-result')
  assert.ok(toolResult)
  assert.ok(toolResult.result.length <= OLLAMA_MAX_RESULT_CHARS, `bounded: ${toolResult.result.length}`)
  assert.ok(toolResult.result.includes('viewTitlesOmitted'))
  const payload = JSON.parse(toolResult.result)
  assert.ok(payload.viewTitlesOmitted >= 40)

  await t.send('Next')
  await t.send('And again')
  const latest = bodies.at(-1).messages
  const toolMsg = latest.find((m) => m.role === 'tool')
  assert.ok(/Earlier tool output omitted/.test(toolMsg.content), 'old large tool output is dropped from outbound history')
})
async function waitFor(predicate, timeoutMs = 2000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return
    await new Promise((r) => setTimeout(r, 15))
  }
  throw new Error('Timed out waiting for condition')
}
