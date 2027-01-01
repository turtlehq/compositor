<script>
  let taps = $state(0)
</script>

<scroll objectName="list" class="flex h-full w-full flex-col">
  {#each Array(20) as _, i}
    <button objectName={`row-${i}`} class="h-16 shrink-0" onclick={() => taps++}>
      <text>Row {i}</text>
    </button>
  {/each}
  <text objectName="taps">{taps}</text>
</scroll>
