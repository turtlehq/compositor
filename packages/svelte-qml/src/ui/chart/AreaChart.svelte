<script>
  import LineChart from './LineChart.svelte'

  let props = $props()
</script>

<LineChart {...props} fillArea={true} />

