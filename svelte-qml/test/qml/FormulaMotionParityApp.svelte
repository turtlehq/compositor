<script>
  import { runFormulaMotionParitySuite } from './formula-motion-fixtures.js'

  const json = runFormulaMotionParitySuite()
</script>

<box class="flex flex-col">
  <text objectName="formula-result">{json}</text>
</box>
