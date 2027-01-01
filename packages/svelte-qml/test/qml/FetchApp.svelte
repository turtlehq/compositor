<script>
  import { getAbortSignal } from 'svelte'
  import { setBaseUrl } from '#platform'
  import { differences } from '../fetch-cases.js'
  import { base } from '../../dist/fetch/base.js'

  setBaseUrl(base)
  let cases = $state('running')
  differences(base).then((wrong) => { cases = wrong.join('\n') || 'all the same' })

  let id = $state('1')
  async function load(id) {
    const res = await fetch(`/items/${id}?ms=${id === 'slow' ? 2000 : 100}`, { signal: getAbortSignal() })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  }

  let old = $state('')
  function refusals() {
    const asks = { redirect: 'manual' , credentials: 'omit', integrity: 'sha256-x' }
    const all = Object.keys(asks).map((k) => fetch('/echo', { [k]: asks[k] }))
    all.push(fetch('/echo', { method: 'DELETE', body: 'x' }), fetch('/echo', { method: 'POST', body: {} }), fetch('file:///etc/hosts'))
    all.push(globalThis.fetch('/echo', { method: 'TRACE' }))
    Promise.all(all.map((p) => p.then(() => 'sent', (e) => e.name))).then((names) => { old = names.join(' ') })
  }
</script>

<box class="flex flex-col">
  <text objectName="cases">{cases}</text>
  <text objectName="refused">{old}</text>
  <svelte:boundary>
    <text objectName="item">{(await load(id)).name}</text>
    {#snippet pending()}<text objectName="item">loading</text>{/snippet}
    {#snippet failed(error)}<text objectName="item">failed: {error.message}</text>{/snippet}
  </svelte:boundary>
  {#await fetch('/items/9').then((r) => r.json())}
    <text objectName="block">loading</text>
  {:then item}
    <text objectName="block">{item.name}</text>
  {/await}
  <button objectName="slow" onclick={() => { id = 'slow' }}></button>
  <button objectName="2" onclick={() => { id = '2' }}></button>
  <button objectName="bad" onclick={() => { id = 'bad' }}></button>
  <button objectName="refuse" onclick={refusals}></button>
</box>
