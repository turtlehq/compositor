<script>
  // Settings for every tooltip in it. Going from one trigger to the next doesn't wait again.
  import { DEFAULTS, TooltipProvider, providerContext } from './tooltip.svelte.js'

  let { children = undefined, ...props } = $props()

  const settings = {}
  for (const name of Object.keys(DEFAULTS)) Object.defineProperty(settings, name, { get: () => props[name] ?? DEFAULTS[name] })
  providerContext.set(new TooltipProvider(settings))
</script>

{@render children?.()}
