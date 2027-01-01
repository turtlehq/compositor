#!/usr/bin/env node
// Repeatable live end-to-end dogfood smoke script for Horizon Compositor.
// Exercises the full self-editing loop against a running Qt compositor (:4320):
//   snapshot → entity.resolve → desk.applyRecipe → entity.open → formula.set →
//   problems.list → 3× stage.undo (always restoring the user's workspace in finally).
// Also probes turtle-agent (:4318) and the Horizon Web preview (:4175).
import assert from 'node:assert/strict'
import { createStageClient } from '../devtools/stage-client.mjs'

function getArg(name, fallback) {
  const args = process.argv.slice(2)
  const idx = args.indexOf(name)
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1]
  const prefix = `${name}=`
  const eq = args.find((a) => a.startsWith(prefix))
  if (eq) return eq.slice(prefix.length)
  return fallback
}

const stageUrl = getArg('--url', 'http://127.0.0.1:4320')
const agentUrl = getArg('--agent-url', 'http://127.0.0.1:4318')
const webUrl = getArg('--web-url', 'http://127.0.0.1:4175')

const REQUIRED_COMMANDS = [
  'desk.applyRecipe',
  'entity.resolve',
  'entity.open',
  'formula.set',
  'stage.undo',
  'stage.redo',
  'problems.list',
  'trellis.status'
]

const results = []
function record(step, ok, detail) {
  results.push({ step, ok, detail })
  const tag = ok ? 'PASS' : 'FAIL'
  console.log(`[${tag}] ${step} — ${detail}`)
}

async function probeHttp(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500) })
    return { reachable: true, status: res.status }
  } catch (err) {
    return { reachable: false, error: err instanceof Error ? err.message : String(err) }
  }
}

async function main() {
  const client = createStageClient({ url: stageUrl })

  // 1. Snapshot + command catalog check
  const snapRes = await client.snapshot()
  assert.equal(snapRes?.ok, true, `stage snapshot failed: ${JSON.stringify(snapRes)}`)
  const initialSnap = snapRes.value
  const activeDesk = initialSnap.activeDesk ?? 0
  const initialDeskName = initialSnap.deskNames?.[activeDesk] ?? `Workspace ${activeDesk + 1}`

  const cmdsRes = await client.listCommands()
  assert.equal(cmdsRes?.ok, true, `listCommands failed: ${JSON.stringify(cmdsRes)}`)
  const cmdIds = (cmdsRes.value || []).map((c) => c.id)
  const missing = REQUIRED_COMMANDS.filter((id) => !cmdIds.includes(id))
  assert.deepEqual(missing, [], `Missing required commands: ${missing.join(', ')}`)

  const initialFormulaRes = await client.runCommand('formula.read', { path: 'geometry.radiusLayer2' })
  assert.equal(initialFormulaRes?.ok && initialFormulaRes?.value?.ok, true, 'formula.read failed')
  const initialRadius = initialFormulaRes.value.data?.expression ?? '10'
  record(
    '1. snapshot & commands',
    true,
    `${cmdIds.length} commands, active="${initialDeskName}", radiusLayer2=${initialRadius}, rev=${initialSnap.stageRevision}`
  )

  let pushes = 0
  let caughtErr = null
  try {
    // 2. Multi-provider entity.resolve
    const mentionRes = await client.runCommand('entity.resolve', { query: '@Horizon' })
    assert.equal(mentionRes?.value?.ok, true, 'entity.resolve(@Horizon) failed')
    const mentionUris = (mentionRes.value.data?.items || []).map((i) => i.uri)
    assert.ok(mentionUris.includes('trellis://entity/horizon-roadmap'), `missing roadmap ref in ${mentionUris}`)

    const cmdRes = await client.runCommand('entity.resolve', { query: '>recipe' })
    assert.equal(cmdRes?.value?.ok, true, 'entity.resolve(>recipe) failed')
    const cmdUris = (cmdRes.value.data?.items || []).map((i) => i.uri)
    assert.ok(cmdUris.includes('command://desk.applyRecipe'), `missing desk.applyRecipe in ${cmdUris}`)
    record('2. entity.resolve', true, `@Horizon=${mentionUris.length} hits, >recipe=${cmdUris[0]}`)

    // 3. desk.applyRecipe
    const recipeRes = await client.runCommand('desk.applyRecipe', {
      preset: 'coding',
      name: 'Dogfood Desk'
    })
    assert.equal(recipeRes?.value?.ok, true, `desk.applyRecipe failed: ${JSON.stringify(recipeRes)}`)
    pushes += 1
    assert.equal(recipeRes.value.data?.paneCount, 3)

    const afterRecipeSnap = (await client.snapshot()).value
    assert.equal(afterRecipeSnap.deskNames?.[activeDesk], 'Dogfood Desk')
    record('3. desk.applyRecipe', true, `preset=coding (3 panes, ${recipeRes.value.data?.tabCount} tabs)`)

    // 4. entity.open
    const openRes = await client.runCommand('entity.open', {
      uri: 'trellis://entity/horizon-roadmap',
      title: 'Horizon Roadmap'
    })
    assert.equal(openRes?.value?.ok, true, `entity.open failed: ${JSON.stringify(openRes)}`)
    pushes += 1
    const viewId = openRes.value.data?.viewId
    assert.ok(viewId, 'entity.open did not return viewId')

    const tabSearch = await client.runCommand('entity.resolve', { query: '#Horizon Roadmap' })
    assert.equal(tabSearch?.value?.ok, true)
    assert.ok(
      (tabSearch.value.data?.items || []).some((i) => i.uri === 'trellis://entity/horizon-roadmap'),
      'opened entity not found via #Horizon Roadmap'
    )
    record('4. entity.open', true, `viewId=${viewId} bound to trellis://entity/horizon-roadmap`)

    // 5. formula.set geometry.radiusLayer2 → 18 (derived wellRadius → 12)
    const setRes = await client.runCommand('formula.set', {
      path: 'geometry.radiusLayer2',
      expression: '18'
    })
    assert.equal(setRes?.value?.ok, true, `formula.set failed: ${JSON.stringify(setRes)}`)
    pushes += 1

    const readAfter = await client.runCommand('formula.read', { path: 'geometry.radiusLayer2' })
    assert.equal(readAfter?.value?.ok, true)
    assert.equal(readAfter.value.data?.expression, '18')
    const wellVal = readAfter.value.data?.sheet?.geometry?.wellRadius?.value
    assert.equal(wellVal, 12, `expected derived wellRadius=12, got ${wellVal}`)
    record('5. formula.set geometry', true, `radiusLayer2=18px, derived wellRadius=${wellVal}px`)

    // 6. problems.list
    const probsRes = await client.runCommand('problems.list', {})
    assert.equal(probsRes?.value?.ok, true)
    const errs = (probsRes.value.data || []).filter((p) => p.severity === 'error')
    assert.equal(errs.length, 0, `unexpected error problems: ${JSON.stringify(errs)}`)
    record('6. problems.list', true, `${(probsRes.value.data || []).length} total, 0 errors`)
  } catch (err) {
    caughtErr = err
  } finally {
    // 7. Always restore the user's live workspace via stage.undo
    const undone = []
    for (let i = 0; i < pushes; i++) {
      const u = await client.undo()
      undone.push(u?.value?.data?.command || u?.value?.error?.code || 'err')
    }
    const finalSnap = (await client.snapshot()).value
    const finalFormula = await client.runCommand('formula.read', { path: 'geometry.radiusLayer2' })
    const finalRadius = finalFormula?.value?.data?.expression
    const finalWell = finalFormula?.value?.data?.sheet?.geometry?.wellRadius?.value
    const finalName = finalSnap?.deskNames?.[activeDesk]
    const restoredOk = finalName === initialDeskName && finalRadius === initialRadius
    record(
      '7. stage.undo restore',
      restoredOk,
      `undone=[${undone.join(', ')}] → desk="${finalName}", radiusLayer2=${finalRadius}, wellRadius=${finalWell}`
    )
    if (!caughtErr && !restoredOk) {
      caughtErr = new Error(`Workspace restore mismatch: expected "${initialDeskName}"/${initialRadius}, got "${finalName}"/${finalRadius}`)
    }
  }

  // 8. Companion service reachability probes
  const agentProbe = await probeHttp(`${agentUrl}/api/health`)
  const webProbe = await probeHttp(webUrl)
  console.log(
    `[INFO] turtle-agent (${agentUrl}): ${agentProbe.reachable ? `reachable (HTTP ${agentProbe.status})` : `unreachable (${agentProbe.error})`}`
  )
  console.log(
    `[INFO] web preview (${webUrl}): ${webProbe.reachable ? `reachable (HTTP ${webProbe.status})` : `unreachable (${webProbe.error})`}`
  )

  if (caughtErr) {
    console.error(`\nDogfood smoke FAILED: ${caughtErr.message}`)
    process.exit(1)
  }
  console.log(`\nDogfood smoke PASSED (${results.length}/${results.length} live stage checks).`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
