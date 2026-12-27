<script lang="ts">
	import Icon from '$lib/icons/Icon.svelte';
	import { WORKSPACE_ICON_NAMES, type WorkspaceIconId } from './workspaceIcons.js';

	let { icon }: { icon: WorkspaceIconId } = $props();
</script>

<span class="horizon-layout-tabgroup__tab-icon" aria-hidden="true">
	<Icon name={WORKSPACE_ICON_NAMES[icon]} size={12} strokeWidth={2} />
</span>
