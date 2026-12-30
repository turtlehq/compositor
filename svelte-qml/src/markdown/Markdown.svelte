<script>
  // Markdown, in Qt and in a browser. `text` may grow, as a streamed reply does: only
  // its end is read and drawn again.
  import { MarkdownReader } from './parse.js'
  import Blocks from './Blocks.svelte'

  /**
   * `text`   the Markdown
   * `class`  for the body text: its size, line height and color
   * `breaks` keep single line breaks, as chat replies expect
   */
  let { text = '', class: className = 'text-base leading-relaxed text-foreground', breaks = false } = $props()

  const reader = new MarkdownReader()
  const blocks = $derived(reader.read(text, { breaks }))
</script>

<box class="flex w-full min-w-0 flex-col gap-3">
  <Blocks {blocks} body={className} />
</box>
