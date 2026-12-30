import test from 'node:test'
import assert from 'node:assert/strict'
import {
  dragChassisTargetRect,
  dragFollowRect,
  dragLandingRect,
  sampleDragSettle,
} from '../examples/horizon/drag-morph.js'

test('horizon drag morph: chassis follows pointer and morphs to drop previews', () => {
  const source = { x: 100, y: 80, w: 300, h: 200 }
  const follow = dragFollowRect(source, 40, 12, { x: 310, y: 96 })
  assert.deepEqual(follow, { x: 270, y: 84, w: 300, h: 200 })

  // No hover and tabbar hover keep the whole pane under the pointer.
  assert.deepEqual(dragChassisTargetRect(source, 40, 12, { x: 310, y: 96 }, null), follow)
  const tabbar = { kind: 'tabbar', ghostRect: { x: 5, y: 5, w: 24, h: 18 } }
  assert.deepEqual(dragChassisTargetRect(source, 40, 12, { x: 310, y: 96 }, tabbar), follow)

  // Edge/center hover morphs into the preview rect.
  const edge = { kind: 'edge', side: 'left', ghostRect: { x: 400, y: 60, w: 250, h: 420 } }
  assert.deepEqual(
    dragChassisTargetRect(source, 40, 12, { x: 310, y: 96 }, edge),
    { x: 400, y: 60, w: 250, h: 420 },
  )
  const center = { kind: 'center', ghostRect: { x: 500, y: 30, w: 400, h: 500 } }
  assert.deepEqual(
    dragChassisTargetRect(source, 40, 12, { x: 310, y: 96 }, center),
    { x: 500, y: 30, w: 400, h: 500 },
  )
})

test('horizon drag morph: landing rect accounts for split gap', () => {
  const pane = { x: 500, y: 40, w: 400, h: 300 }
  const left = dragLandingRect(
    { kind: 'edge', side: 'left', ghostRect: { x: 500, y: 40, w: 200, h: 300 } },
    8,
  )
  assert.deepEqual(left, { x: 500, y: 40, w: 196, h: 300 })
  const right = dragLandingRect(
    { kind: 'edge', side: 'right', ghostRect: { x: 700, y: 40, w: 200, h: 300 } },
    8,
  )
  assert.deepEqual(right, { x: 704, y: 40, w: 196, h: 300 })
  const top = dragLandingRect(
    { kind: 'edge', side: 'top', ghostRect: { x: 500, y: 40, w: 400, h: 150 } },
    8,
  )
  assert.deepEqual(top, { x: 500, y: 40, w: 400, h: 146 })
  const bottom = dragLandingRect(
    { kind: 'edge', side: 'bottom', ghostRect: { x: 500, y: 190, w: 400, h: 150 } },
    8,
  )
  assert.deepEqual(bottom, { x: 500, y: 194, w: 400, h: 146 })
  assert.deepEqual(dragLandingRect({ kind: 'center', ghostRect: pane }), pane)
  assert.deepEqual(
    dragLandingRect({ kind: 'tabbar', ghostRect: { x: 0, y: 0, w: 20, h: 20 }, pane }),
    pane,
  )
})

test('horizon drag morph: settle interpolation reaches target and fades late', () => {
  const from = { x: 100, y: 80, w: 300, h: 200 }
  const to = { x: 500, y: 40, w: 400, h: 300 }
  const start = sampleDragSettle(from, to, 0)
  assert.deepEqual(start.rect, from)
  assert.equal(start.opacity, 1)
  const end = sampleDragSettle(from, to, 1)
  assert.deepEqual(end.rect, to)
  assert.equal(end.opacity, 0)
  const mid = sampleDragSettle(from, to, 0.5)
  assert.ok(mid.rect.x > from.x && mid.rect.x < to.x)
  assert.ok(mid.progress > 0.5)
  assert.ok(mid.opacity > 0 && mid.opacity < 1)
})
