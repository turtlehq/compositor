<script lang="ts">
	import { Provider as TooltipProvider } from './ui/tooltip/index.js';

	let { children } = $props();
</script>

<!-- bits-ui tooltips require a Provider ancestor; the demo's top-bar tooltips
     (command palette / settings) rendered without one, which broke SSR. -->
<TooltipProvider>
	{@render children()}
</TooltipProvider>
