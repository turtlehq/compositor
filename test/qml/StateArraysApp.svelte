<script>
  import { differences } from './state-arrays.svelte.js'

  let items = $state(['a'])
  let objects = $state([{ n: 1 }])
  const total = $derived(objects.reduce((sum, o) => sum + o.n, 0))
</script>

<box class="flex flex-col">
  <text objectName="differences">{differences().join('\n')}</text>
  <text objectName="items">{items.join(' ')}</text>
  <text objectName="json">{JSON.stringify(objects)}</text>
  <text objectName="total">{total}</text>
  {#each items as item}<text objectName="row">{item}</text>{/each}
  <button objectName="push" class="w-20 h-6" onclick={() => { items.push('b', 'c'); objects.push({ n: 2 }) }}></button>
  <button objectName="shift" class="w-20 h-6" onclick={() => items.shift()}></button>
  <button objectName="unshift" class="w-20 h-6" onclick={() => items.unshift('z')}></button>
  <button objectName="deep" class="w-20 h-6" onclick={() => { objects[1].n = 5 }}></button>
  <button objectName="clear" class="w-20 h-6" onclick={() => { items.length = 0 }}></button>
</box>
