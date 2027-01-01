<script>
  import { runHorizonParitySuite } from './horizon-parity-fixtures.js'

  const json = runHorizonParitySuite()
</script>

<box class="flex flex-col">
  <text objectName="result">{json}</text>
</box>

