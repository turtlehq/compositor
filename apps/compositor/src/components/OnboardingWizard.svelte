<script>
  // In-app TurtleOS onboarding (TRL-482). Replaces `turtle-brief onboard` on
  // desktop installs: profile, focus areas, pinned repos, LLM/delivery choices,
  // folders, connectors and optional pairing. Writes go through the bootstrap
  // controller (sources.jsonc + prompt.md + client.json credentialRefs).
  import { untrack } from 'svelte'
  import { AlertDialog } from '@turtle/svelte-qml/bits/index.js'
  import Input from '@turtle/svelte-qml/ui/Input.svelte'
  import Switch from '@turtle/svelte-qml/ui/Switch.svelte'
  import Textarea from '@turtle/svelte-qml/ui/Textarea.svelte'
  import { buttonVariants } from '@turtle/svelte-qml/ui/button-variants.js'
  import { DEFAULT_LLM_MODEL, DEFAULT_NOTIFIER, DEFAULT_SCOPE, DEFAULT_VIEWER } from '../runtime/client-config.js'

  let {
    open = $bindable(false),
    bounds = { width: 1440, height: 900 },
    initialAnswers = {},
    runtime = {},
    saving = false,
    error = '',
    onComplete = () => {},
    onCancel = () => {}
  } = $props()

  function textOf(value, fallback = '') {
    return typeof value === 'string' ? value : fallback
  }

  function readAnswers(raw) {
    const a = raw && typeof raw === 'object' ? raw : {}
    const c = a.connectors && typeof a.connectors === 'object' ? a.connectors : {}
    return {
      ownerName: textOf(a.ownerName),
      draftTo: textOf(a.draftTo),
      focusAreas: textOf(a.focusAreas),
      pinnedRepos: textOf(a.pinnedRepos),
      scope: textOf(a.scope, DEFAULT_SCOPE) || DEFAULT_SCOPE,
      llmCommand: textOf(a.llmCommand),
      llmModel: textOf(a.llmModel, DEFAULT_LLM_MODEL) || DEFAULT_LLM_MODEL,
      notifier: textOf(a.notifier, DEFAULT_NOTIFIER) || DEFAULT_NOTIFIER,
      viewer: textOf(a.viewer, DEFAULT_VIEWER) || DEFAULT_VIEWER,
      briefsDir: textOf(a.briefsDir),
      notesDir: textOf(a.notesDir),
      reposDir: textOf(a.reposDir),
      pairingHost: textOf(a.pairingHost),
      mail: c.mail !== false,
      calendar: c.calendar !== false,
      repos: c.repos !== false,
      notes: c.notes !== false
    }
  }

  const seeded = untrack(() => readAnswers(initialAnswers))
  let ownerName = $state(seeded.ownerName)
  let draftTo = $state(seeded.draftTo)
  let focusAreas = $state(seeded.focusAreas)
  let pinnedRepos = $state(seeded.pinnedRepos)
  let scope = $state(seeded.scope)
  let llmCommand = $state(seeded.llmCommand)
  let llmModel = $state(seeded.llmModel)
  let notifier = $state(seeded.notifier)
  let viewer = $state(seeded.viewer)
  let briefsDir = $state(seeded.briefsDir)
  let notesDir = $state(seeded.notesDir)
  let reposDir = $state(seeded.reposDir)
  let pairingHost = $state(seeded.pairingHost)
  let pairingTicket = $state('')
  let connectorMail = $state(seeded.mail)
  let connectorCalendar = $state(seeded.calendar)
  let connectorRepos = $state(seeded.repos)
  let connectorNotes = $state(seeded.notes)

  let wasOpen = false
  $effect(() => {
    const isOpen = open
    if (isOpen && !wasOpen) {
      untrack(() => {
        const next = readAnswers(initialAnswers)
        ownerName = next.ownerName
        draftTo = next.draftTo
        focusAreas = next.focusAreas
        pinnedRepos = next.pinnedRepos
        scope = next.scope
        llmCommand = next.llmCommand
        llmModel = next.llmModel
        notifier = next.notifier
        viewer = next.viewer
        briefsDir = next.briefsDir
        notesDir = next.notesDir
        reposDir = next.reposDir
        pairingHost = next.pairingHost
        pairingTicket = ''
        connectorMail = next.mail
        connectorCalendar = next.calendar
        connectorRepos = next.repos
        connectorNotes = next.notes
      })
    }
    wasOpen = isOpen
  })

  const dialogWidth = $derived(Math.max(320, Math.min(640, (bounds?.width || 1440) - 32)))
  const dialogHeight = $derived(Math.max(300, Math.min(640, (bounds?.height || 900) - 32)))
  const paths = $derived(runtime && runtime.paths ? runtime.paths : {})
  const runtimeHint = $derived.by(() => {
    if (!runtime || !runtime.available) return 'Local runtime unavailable'
    if (runtime.healthy && runtime.hubUrl) return `Local hub ready at ${runtime.hubUrl}`
    return `Local hub ${runtime.state || 'starting'}`
  })

  function cancel() {
    open = false
    onCancel()
  }

  function submit() {
    if (saving) return
    onComplete({
      ownerName,
      draftTo,
      focusAreas,
      pinnedRepos,
      scope,
      llmCommand,
      llmModel,
      notifier,
      viewer,
      briefsDir,
      notesDir,
      reposDir,
      connectors: {
        mail: connectorMail,
        calendar: connectorCalendar,
        repos: connectorRepos,
        notes: connectorNotes
      },
      pairingHost,
      pairingTicket
    })
  }
</script>

<AlertDialog.Root bind:open>
  <AlertDialog.Portal>
    <AlertDialog.Overlay
      objectName="onboarding-catcher"
      class="flex w-full h-full items-center justify-center bg-background/60">
      <AlertDialog.Content
        objectName="onboarding-dialog"
        width={dialogWidth}
        height={dialogHeight}
        onclick={(ev) => ev?.stopPropagation?.()}
        class="relative flex flex-col overflow-hidden rounded-[16px] border border-border bg-popover text-foreground shadow-2xl outline-none">
        <AlertDialog.Title objectName="onboarding-title" class="absolute w-px h-px opacity-0 overflow-hidden pointer-events-none">
          <text>TurtleOS setup</text>
        </AlertDialog.Title>
        <AlertDialog.Description objectName="onboarding-description" class="absolute w-px h-px opacity-0 overflow-hidden pointer-events-none">
          <text>Set up your local TurtleOS runtime profile and daily brief.</text>
        </AlertDialog.Description>
        <box class="flex flex-col flex-1 min-h-0 min-w-0 w-full gap-3 p-4">
          <box class="flex flex-col gap-0.5 shrink-0">
            <text class="text-[16px] font-semibold leading-[22px] text-foreground">Set up TurtleOS</text>
            <text class="text-[12px] leading-[18px] text-muted-foreground">
              Your local hub runs on this machine. These answers shape your daily brief and can be edited later in Settings.
            </text>
          </box>

          <scroll objectName="onboarding-scroll" class="flex flex-col flex-1 min-h-0 gap-3 pr-1 scrollbar-none">
            <box class="flex flex-col gap-2 w-full shrink-0">
              <box class="flex flex-col gap-2 p-3 rounded-[10px] border border-border/60 bg-card/80">
                <text class="text-[12px] font-semibold leading-[16px] text-foreground">Profile</text>
                <box class="flex flex-col gap-1 min-w-0">
                  <text class="text-[12px] font-medium leading-[16px] text-foreground">Your name</text>
                  <Input
                    objectName="onboarding-owner-name"
                    aria-label="Your name"
                    placeholder="Ada Lovelace"
                    bind:value={ownerName}
                    class="h-8 text-[12px]" />
                </box>
                <box class="flex flex-col gap-1 min-w-0">
                  <text class="text-[12px] font-medium leading-[16px] text-foreground">Draft briefs to</text>
                  <text class="text-[11px] leading-[15px] text-muted-foreground">Optional email for Gmail drafts; leave blank to disable.</text>
                  <Input
                    objectName="onboarding-draft-to"
                    aria-label="Draft briefs to"
                    placeholder="you@example.com"
                    bind:value={draftTo}
                    class="h-8 text-[12px]" />
                </box>
              </box>

              <box class="flex flex-col gap-2 p-3 rounded-[10px] border border-border/60 bg-card/80">
                <text class="text-[12px] font-semibold leading-[16px] text-foreground">Brief focus</text>
                <box class="flex flex-col gap-1 min-w-0">
                  <text class="text-[12px] font-medium leading-[16px] text-foreground">Focus areas</text>
                  <text class="text-[11px] leading-[15px] text-muted-foreground">Format: "Work: project, client; Events: summit, rsvp".</text>
                  <Textarea
                    objectName="onboarding-focus-areas"
                    aria-label="Focus areas"
                    placeholder="Work: project, client; Events: summit, rsvp"
                    bind:value={focusAreas}
                    class="h-[60px] min-h-[60px] text-[12px]" />
                </box>
                <box class="flex flex-col gap-1 min-w-0">
                  <text class="text-[12px] font-medium leading-[16px] text-foreground">Pinned repos</text>
                  <text class="text-[11px] leading-[15px] text-muted-foreground">Comma-separated repo paths or names surfaced first in the brief.</text>
                  <Input
                    objectName="onboarding-pinned-repos"
                    aria-label="Pinned repos"
                    placeholder="owner/repo, ~/repos/app"
                    bind:value={pinnedRepos}
                    class="h-8 text-[12px]" />
                </box>
                <box class="flex flex-row gap-3">
                  <box class="flex flex-col gap-1 flex-1 min-w-0">
                    <text class="text-[12px] font-medium leading-[16px] text-foreground">Scope</text>
                    <Input
                      objectName="onboarding-scope"
                      aria-label="Brief scope"
                      placeholder="all"
                      bind:value={scope}
                      class="h-8 text-[12px]" />
                  </box>
                  <box class="flex flex-col gap-1 flex-1 min-w-0">
                    <text class="text-[12px] font-medium leading-[16px] text-foreground">Notifier</text>
                    <Input
                      objectName="onboarding-notifier"
                      aria-label="Notifier"
                      placeholder="auto/omarchy/notify-send/none"
                      bind:value={notifier}
                      class="h-8 text-[12px]" />
                  </box>
                </box>
              </box>

              <box class="flex flex-col gap-2 p-3 rounded-[10px] border border-border/60 bg-card/80">
                <text class="text-[12px] font-semibold leading-[16px] text-foreground">LLM &amp; delivery</text>
                <box class="flex flex-col gap-1 min-w-0">
                  <text class="text-[12px] font-medium leading-[16px] text-foreground">LLM command</text>
                  <text class="text-[11px] leading-[15px] text-muted-foreground">Blank uses the default claude wrapper.</text>
                  <Input
                    objectName="onboarding-llm-command"
                    aria-label="LLM command"
                    placeholder="claude"
                    bind:value={llmCommand}
                    class="h-8 text-[12px]" />
                </box>
                <box class="flex flex-row gap-3">
                  <box class="flex flex-col gap-1 flex-1 min-w-0">
                    <text class="text-[12px] font-medium leading-[16px] text-foreground">LLM model</text>
                    <Input
                      objectName="onboarding-llm-model"
                      aria-label="LLM model"
                      placeholder={DEFAULT_LLM_MODEL}
                      bind:value={llmModel}
                      class="h-8 text-[12px]" />
                  </box>
                  <box class="flex flex-col gap-1 flex-1 min-w-0">
                    <text class="text-[12px] font-medium leading-[16px] text-foreground">URL opener</text>
                    <Input
                      objectName="onboarding-viewer"
                      aria-label="URL opener"
                      placeholder="auto/omarchy/xdg/none"
                      bind:value={viewer}
                      class="h-8 text-[12px]" />
                  </box>
                </box>
              </box>

              <box class="flex flex-col gap-2 p-3 rounded-[10px] border border-border/60 bg-card/80">
                <text class="text-[12px] font-semibold leading-[16px] text-foreground">Folders</text>
                <text class="text-[11px] leading-[15px] text-muted-foreground">Leave blank to use the default TurtleOS folders.</text>
                <box class="flex flex-col gap-1 min-w-0">
                  <text class="text-[12px] font-medium leading-[16px] text-foreground">Briefs folder</text>
                  <Input
                    objectName="onboarding-briefs-dir"
                    aria-label="Briefs folder"
                    placeholder={paths.briefsDir || '~/Documents/TurtleOS/briefs'}
                    bind:value={briefsDir}
                    class="h-8 text-[12px]" />
                </box>
                <box class="flex flex-col gap-1 min-w-0">
                  <text class="text-[12px] font-medium leading-[16px] text-foreground">Notes folder</text>
                  <Input
                    objectName="onboarding-notes-dir"
                    aria-label="Notes folder"
                    placeholder={paths.notesDir || '~/Documents/TurtleOS/notes'}
                    bind:value={notesDir}
                    class="h-8 text-[12px]" />
                </box>
                <box class="flex flex-col gap-1 min-w-0">
                  <text class="text-[12px] font-medium leading-[16px] text-foreground">Repos folder</text>
                  <Input
                    objectName="onboarding-repos-dir"
                    aria-label="Repos folder"
                    placeholder={paths.reposDir || '~/repos'}
                    bind:value={reposDir}
                    class="h-8 text-[12px]" />
                </box>
              </box>

              <box class="flex flex-col gap-2 p-3 rounded-[10px] border border-border/60 bg-card/80">
                <text class="text-[12px] font-semibold leading-[16px] text-foreground">Connectors</text>
                <box class="flex flex-row gap-4">
                  <box class="flex flex-row items-center justify-between gap-2 flex-1 min-w-0">
                    <text class="text-[12px] text-foreground">Mail</text>
                    <Switch
                      objectName="onboarding-connector-mail"
                      checked={connectorMail}
                      aria-label="Mail connector"
                      onCheckedChange={(v) => { connectorMail = Boolean(v) }} />
                  </box>
                  <box class="flex flex-row items-center justify-between gap-2 flex-1 min-w-0">
                    <text class="text-[12px] text-foreground">Calendar</text>
                    <Switch
                      objectName="onboarding-connector-calendar"
                      checked={connectorCalendar}
                      aria-label="Calendar connector"
                      onCheckedChange={(v) => { connectorCalendar = Boolean(v) }} />
                  </box>
                </box>
                <box class="flex flex-row gap-4">
                  <box class="flex flex-row items-center justify-between gap-2 flex-1 min-w-0">
                    <text class="text-[12px] text-foreground">Repos</text>
                    <Switch
                      objectName="onboarding-connector-repos"
                      checked={connectorRepos}
                      aria-label="Repos connector"
                      onCheckedChange={(v) => { connectorRepos = Boolean(v) }} />
                  </box>
                  <box class="flex flex-row items-center justify-between gap-2 flex-1 min-w-0">
                    <text class="text-[12px] text-foreground">Notes</text>
                    <Switch
                      objectName="onboarding-connector-notes"
                      checked={connectorNotes}
                      aria-label="Notes connector"
                      onCheckedChange={(v) => { connectorNotes = Boolean(v) }} />
                  </box>
                </box>
              </box>

              <box class="flex flex-col gap-2 p-3 rounded-[10px] border border-border/60 bg-card/80">
                <text class="text-[12px] font-semibold leading-[16px] text-foreground">Pairing (optional)</text>
                <text class="text-[11px] leading-[15px] text-muted-foreground">Connect this client to another TurtleOS peer. The ticket is stored only in the OS keychain.</text>
                <box class="flex flex-col gap-1 min-w-0">
                  <text class="text-[12px] font-medium leading-[16px] text-foreground">Peer host</text>
                  <Input
                    objectName="onboarding-pairing-host"
                    aria-label="Peer host"
                    placeholder="turtle.local"
                    bind:value={pairingHost}
                    class="h-8 text-[12px]" />
                </box>
                <box class="flex flex-col gap-1 min-w-0">
                  <text class="text-[12px] font-medium leading-[16px] text-foreground">Pairing ticket</text>
                  <Input
                    objectName="onboarding-pairing-ticket"
                    aria-label="Pairing ticket"
                    type="password"
                    placeholder="Paste ticket"
                    bind:value={pairingTicket}
                    class="h-8 text-[12px]" />
                </box>
              </box>
            </box>
          </scroll>

          <box class="flex flex-col gap-2 shrink-0 pt-1">
            {#if error}
              <text objectName="onboarding-error" role="alert" class="text-[12px] leading-[16px] text-destructive">{error}</text>
            {/if}
            <box class="flex flex-row items-center justify-between gap-3">
              <text objectName="onboarding-runtime-hint" class="text-[11px] leading-[15px] text-muted-foreground">{runtimeHint}</text>
              <box class="flex flex-row items-center gap-2 shrink-0">
                <button
                  objectName="onboarding-cancel"
                  class={buttonVariants({ variant: 'outline', size: 'sm' })}
                  onclick={cancel}>
                  <text class="text-xs font-medium">Skip for now</text>
                </button>
                <button
                  objectName="onboarding-finish"
                  disabled={saving}
                  class={buttonVariants({ variant: 'default', size: 'sm' })}
                  onclick={submit}>
                  <text class="text-xs font-medium">{saving ? 'Saving…' : 'Finish setup'}</text>
                </button>
              </box>
            </box>
          </box>
        </box>
      </AlertDialog.Content>
    </AlertDialog.Overlay>
  </AlertDialog.Portal>
</AlertDialog.Root>
