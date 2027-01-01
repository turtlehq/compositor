<script>
  import {
    formulaSheetRevision,
    resetFormulas,
    sampleNamedCurve,
    setFormula,
    subscribeFormulaSheet
  } from '../motion/formula-sheet.js'

  let { duration = 0 } = $props()
  let formulaRev = $state(formulaSheetRevision())

  $effect(() => {
    formulaRev = formulaSheetRevision()
    return subscribeFormulaSheet((rev) => { formulaRev = rev })
  })

  const snappy = $derived.by(() => {
    formulaRev
    return sampleNamedCurve('snappy', 0.5)
  })

  function onFormulaCmdKey(ev) {
    const key = String(ev.key || '').toLowerCase()
    if (key === 'l') setFormula('curves.snappy', '$t')
    else if (key === 'i') setFormula('curves.snappy', '$unknown($t)')
    else if (key === 'd') setFormula('tree.tabsMove.durationMs', '240')
    else if (key === 'r') resetFormulas()
  }
</script>

<text objectName="formula-probe-snappy" class="absolute w-0 h-0 opacity-0 pointer-events-none">{snappy.toFixed(6)}</text>
<text objectName="formula-probe-duration" class="absolute w-0 h-0 opacity-0 pointer-events-none">{String(duration)}</text>
<box
  objectName="formula-cmd"
  tabindex={0}
  class="absolute left-0 top-0 w-px h-px opacity-0"
  onkeydown={onFormulaCmdKey}></box>
