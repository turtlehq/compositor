import test from 'node:test'
import assert from 'node:assert/strict'
import {
  resolveViewProjection,
  isBindableViewUri,
  BROWSER_HOST_ALLOWLIST
} from '../src/model/view-projection.js'

test('resolveViewProjection maps markdown file URIs to prose', () => {
  const p = resolveViewProjection('file://DESIGN.md', {})
  assert.equal(p.kind, 'prose')
  assert.equal(p.uri, 'file://DESIGN.md')
  assert.ok(p.fetchPath)
})

test('resolveViewProjection maps terminal and command URIs', () => {
  assert.equal(resolveViewProjection('terminal://demo', {}).kind, 'terminal')
  assert.equal(resolveViewProjection('command://status', {}).kind, 'terminal')
})

test('resolveViewProjection maps allowlisted https to browser', () => {
  const p = resolveViewProjection('https://example.com/', {})
  assert.equal(p.kind, 'browser')
  assert.ok(BROWSER_HOST_ALLOWLIST.has('example.com'))
})

test('resolveViewProjection uses terminal icon when uri missing', () => {
  const p = resolveViewProjection('', { icon: 'terminal' })
  assert.equal(p.kind, 'terminal')
  assert.equal(p.uri, 'terminal://local')
})

test('resolveViewProjection falls back to harness for unknown file URIs', () => {
  assert.equal(resolveViewProjection('file://apps/foo.txt', {}).kind, 'harness')
  assert.equal(resolveViewProjection('https://evil.test', {}).kind, 'harness')
})

test('resolveViewProjection honors meta.viewKind', () => {
  assert.equal(resolveViewProjection('', { meta: { viewKind: 'browser' } }).kind, 'browser')
})

test('isBindableViewUri accepts projection URIs outside ENTITY_SCHEMES', () => {
  assert.ok(isBindableViewUri('https://example.com'))
  assert.ok(isBindableViewUri('terminal://demo'))
  assert.equal(isBindableViewUri('not-a-uri'), false)
})