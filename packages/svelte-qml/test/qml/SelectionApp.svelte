<script>
  let reply = $state('A coach leaves Central at 4:42 and reaches Millbrook at 6:31.\n\nThe seat is $19.50.')
  let shown = $state(true)
  let clicks = $state(0)
  let value = $state('typing')
</script>

<box class="flex h-full w-full flex-col bg-white">
  <scroll objectName="scroll" class="h-[380px] w-full select-text">
    <box class="flex flex-col gap-4 p-5">
      <text objectName="title" class="text-2xl leading-tight font-semibold">What’s going on with my train today?</text>
      {#if shown}
        <text objectName="reply" class="text-base leading-relaxed">{reply}</text>
      {/if}
      <text objectName="time" class="select-none text-xs">12:41</text>
      <button objectName="button" class="p-2" onclick={() => clicks++}><text objectName="label">Press me</text></button>
      <text objectName="code" class="select-all text-sm">npm install</text>
      <text objectName="last" class="text-sm">Your cancelled train is refundable, so you’d end up $4.50 ahead.</text>
      <box class="h-[400px]"></box>
      <text objectName="end">The very end.</text>
    </box>
  </scroll>
  <text objectName="outside">Not selectable</text>
  <input objectName="input" class="h-[30px] w-[200px]" {value} />
  <text objectName="clicks">{clicks}</text>
  <text objectName="more" onclick={() => (reply += ' Shall I buy it?')}>more</text>
  <text objectName="change" onclick={() => (reply = 'Something else.')}>change</text>
  <text objectName="hide" onclick={() => (shown = false)}>hide</text>
</box>
