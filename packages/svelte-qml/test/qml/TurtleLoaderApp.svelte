<script>
  // The animated Turtle mark, exercised by tst_turtle_loader.qml (Qt) and
  // e2e/turtle-loader.spec.ts (Chromium).
  import { TurtleLoader } from '../../src/ui/index.js'
  import { setTheme } from '../../src/theme/theme.js'

  let accent = $state(false)

  function toggleAccent() {
    accent = !accent
    setTheme({ colors: accent ? { primary: '#ff0000' } : {} })
  }
</script>

<box class="flex h-full w-full flex-col gap-3 bg-background p-4">
  <box class="flex items-center gap-4">
    <TurtleLoader objectName="loader" />
    <TurtleLoader objectName="loader-slow" duration={400} label="Fetching" class="size-8" />
    <button objectName="accent-btn" class="h-6 bg-secondary px-2" onclick={toggleAccent}>
      <text>Accent</text>
    </button>
  </box>
  <text objectName="state" class="text-foreground text-xs">acc={accent ? '1' : '0'}</text>
</box>
