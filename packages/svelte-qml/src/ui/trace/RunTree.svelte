<script>
  import Part from '../Part.svelte'
  import Run from './Run.svelte'
  import Output from './Output.svelte'
  import Failure from './Failure.svelte'
  import Approval from './Approval.svelte'
  import Cancelled from './Cancelled.svelte'
  import Result from './Result.svelte'
  import { foldTraceEvents } from './model.js'

  let {
    ref = $bindable(null),
    node = undefined,
    events = undefined,
    initial = {},
    onapprove = undefined,
    ondecline = undefined,
    busy = false,
    open = true,
    showStatus = true,
    showPendingApproval = true,
    approveObjectName = undefined,
    declineObjectName = undefined,
    class: className = '',
    ...rest
  } = $props()

  let root = $derived.by(() => {
    if (node) return node;
    return foldTraceEvents(events ?? [], initial ?? {});
  })

  function nodeTitle(item) {
    if (!item) return 'Run';
    if (item.kind === 'worker') {
      const adapter = item.meta?.adapter;
      return adapter ? `Worker: ${adapter}` : item.title || 'Worker';
    }
    if (item.kind === 'verify') {
      const profile = item.meta?.profile;
      return profile ? `Verify: ${profile}` : item.title || 'Verify';
    }
    return item.title || 'Run';
  }

  function nodeSubtitle(item) {
    if (!item) return '';
    if (item.kind === 'verify') {
      const command = item.meta?.command;
      if (typeof command === 'string' && command) return command;
      if (Array.isArray(command) && command.length) return command.join(' ');
    }
    if (item.kind === 'worker') {
      const command = item.meta?.command;
      if (Array.isArray(command) && command.length) return command.join(' ');
      if (typeof command === 'string' && command) return command;
      return item.meta?.adapter ?? item.subtitle ?? '';
    }
    return item.subtitle || '';
  }

  function isStreaming(item) {
    return Boolean(item && item.status === 'running' && (item.kind === 'worker' || item.kind === 'verify'));
  }

  function summaryCoversOutput(item) {
    if (!item || item.kind !== 'tool' || !item.output) return false;
    const stdout = item.output.stdout;
    if (!stdout || item.output.stderr) return false;
    return stdout.trim() === String(item.subtitle ?? '').trim();
  }

  function showStdout(item) {
    if (!item?.output) return false;
    if (summaryCoversOutput(item)) return false;
    if (item.output.stdout) return true;
    return isStreaming(item);
  }

  function showFailure(item) {
    if (!item?.error) return false;
    if (item.approval?.state === 'declined') return false;
    if (item.cancelled) return false;
    return true;
  }

  function failureTitle(item) {
    const reason = item?.envelope?.reason;
    switch (reason) {
      case 'verify-failed':
        return 'Verification failed';
      case 'worker-failed':
        return 'Worker failed';
      case 'policy-violation':
        return 'Policy violation';
      case 'bind-failed':
        return 'Could not bind lane';
      default:
        return item?.kind === 'worker' ? 'Worker failed' : 'Run failed';
    }
  }

  function visibleChildren(item) {
    if (!item || !Array.isArray(item.children)) return [];
    if (showPendingApproval) return item.children;
    return item.children.filter(
      (child) => !child || child.kind !== 'approval' || child.status !== 'waiting',
    );
  }

  function hasBody(item) {
    if (!item) return false;
    if (item.approval || item.cancelled || item.envelope) return true;
    if (showFailure(item)) return true;
    if (showStdout(item)) return true;
    if (item.output?.stderr) return true;
    if (visibleChildren(item).length > 0) return true;
    return false;
  }
</script>

{#snippet nodeView(item, depth)}
  <Run
    title={nodeTitle(item)}
    subtitle={nodeSubtitle(item)}
    status={item.status}
    durationMs={item.durationMs}
    steps={item.steps}
    tokens={item.tokens}
    open={depth === 0 ? open : true}
    {showStatus}
    collapsible={hasBody(item)}
    showMeta={!item.envelope}>
    {#if item.approval}
      <Approval
        status={item.approval.state ?? 'waiting'}
        preview={item.preview ?? []}
        description={item.approval.state === 'waiting' ? 'Nothing is provisioned or spawned until this run is approved.' : undefined}
        {onapprove}
        {ondecline}
        {busy}
        {approveObjectName}
        {declineObjectName} />
    {/if}
    {#if item.cancelled}
      <Cancelled
        reason={item.cancelled.reason}
        message={item.error || item.cancelled.message} />
    {/if}
    {#if showStdout(item)}
      <Output
        text={item.output?.stdout ?? ''}
        stream="stdout"
        streaming={isStreaming(item)} />
    {/if}
    {#if item.output?.stderr}
      <Output
        text={item.output.stderr}
        stream="stderr"
        streaming={isStreaming(item)} />
    {/if}
    {#if showFailure(item)}
      <Failure
        title={failureTitle(item)}
        message={item.error}
        code={item.meta?.exitCode ?? undefined} />
    {/if}
    {#if item.envelope}
      <Result envelope={item.envelope} />
    {/if}
    {#each visibleChildren(item) as child (child.id)}
      {@render nodeView(child, depth + 1)}
    {/each}
  </Run>
{/snippet}

<Part
  bind:ref
  data-slot="trace-run-tree"
  base="flex w-full min-w-0 flex-col gap-2"
  class={className}
  {...rest}>
  {@render nodeView(root, 0)}
</Part>
