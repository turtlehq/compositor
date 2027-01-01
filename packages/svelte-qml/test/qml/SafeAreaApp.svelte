<script>
  let on = $state(true)
</script>

<box class="h-full w-full">
  <box class="absolute left-0 top-0 h-[300px] w-[200px] p-safe"><box objectName="p" class="h-full w-full"></box></box>
  <box class="absolute left-0 top-0 h-[300px] w-[200px] px-safe-offset-2 pt-safe-or-4 pb-safe-or-20"><box objectName="mixed" class="h-full w-full"></box></box>
  <box class="absolute left-0 top-0 flex h-[300px] w-[200px]"><box objectName="margin" class="flex-1 mt-safe ml-safe-offset-[3px]"></box></box>
  <box objectName="inset" class="absolute inset-safe"></box>
  <box objectName="float" class="absolute bottom-safe-offset-4 right-safe h-[10px] w-[10px]"></box>
  <box objectName="removed" class={['absolute left-0 h-[10px] w-[10px]', on ? 'top-safe' : 'top-0']}></box>
  <text objectName="text" class="absolute left-0 top-0 pt-safe pl-4">x</text>
  <button objectName="toggle" onclick={() => (on = !on)}></button>
</box>
