<script>
  import { setTheme } from '#platform'
  import { Markdown } from '../../src/markdown/index.js'
  import { SAMPLE, LONG } from './markdown-sample.js'

  setTheme({ scheme: 'light', system: false })
  let text = $state(SAMPLE)
  let wide = $state(false)
</script>

<box class="flex h-full w-full flex-col bg-background">
  <scroll objectName="scroll" class="min-h-0 w-full flex-1 select-text">
    <box objectName="page" class={['flex flex-col p-5', wide ? 'w-[600px]' : 'w-full']}>
      <Markdown {text} breaks />
    </box>
  </scroll>
  <button objectName="grow" class="h-6 w-20" onclick={() => (text += ' More **words**.')}></button>
  <button objectName="long" class="h-6 w-20" onclick={() => (text = LONG)}></button>
  <button objectName="dark" class="h-6 w-20" onclick={() => setTheme({ scheme: 'dark' })}></button>
</box>
