<script>
  // Navigation menu and Link preview from src/bits, without a look. tst_navigation.qml and
  // e2e/navigation.spec.ts both do the same things to it.
  import { LinkPreview, NavigationMenu as Nav } from '../../src/bits/index.js'

  let value = $state('')
  let other = $state('')
  let inner = $state('one')
  let seen = $state(false)
  let log = $state('')
  let state = $derived(`value=${value} other=${other} inner=${inner} seen=${seen} log=${log}`)
  const say = (what) => (log = log ? `${log},${what}` : what)
  const PANEL = 'flex flex-col gap-1 p-1 bg-background border border-border'
</script>

{#snippet word(text)}<text class="text-foreground text-xs">{text}</text>{/snippet}

<box class="w-full h-full p-2 bg-background">
  <text objectName="state" class="text-foreground text-xs">{state}</text>
  <!-- With a Viewport. -->
  <Nav.Root objectName="nav" bind:value delayDuration={80} aria-label="Main" class="absolute left-2 top-8">
    <Nav.List class="flex gap-2">
      {#each [{ id: 'products', links: ['Phones', 'Tablets', 'Watches'], w: 'w-40' }, { id: 'help', links: ['Chat', 'Call'], w: 'w-52' }] as { id, links, w } (id)}
        <Nav.Item value={id}>
          <Nav.Trigger objectName={id} class="flex w-20 h-6">{@render word(id)}</Nav.Trigger>
          <Nav.Content objectName={`${id}-panel`} class={[PANEL, w]}>
            {#each links as link (link)}
              <Nav.Link objectName={link} class="flex w-full h-6" onSelect={() => say(link)}>{@render word(link)}</Nav.Link>
            {/each}
          </Nav.Content>
        </Nav.Item>
      {/each}
      <Nav.Item><Nav.Link objectName="home" active class="flex w-16 h-6" onSelect={() => say('home')}>{@render word('Home')}</Nav.Link></Nav.Item>
      <Nav.Indicator objectName="indicator" class="top-6 h-1 bg-primary" />
    </Nav.List>
    <Nav.Viewport
      objectName="viewport"
      class="absolute left-0 top-8 w-[var(--bits-navigation-menu-viewport-width)] h-[var(--bits-navigation-menu-viewport-height)] overflow-hidden" />
  </Nav.Root>
  <!-- Without one, and a menu in its panel. -->
  <Nav.Root bind:value={other} delayDuration={80} aria-label="Second" class="absolute left-2 top-48">
    <Nav.List class="flex gap-2">
      <Nav.Item value="more" openOnHover={false}>
        <Nav.Trigger objectName="more" class="flex w-20 h-6">{@render word('More')}</Nav.Trigger>
        <Nav.Content objectName="more-panel" class={[PANEL, 'absolute left-0 top-7 w-52']}>
          <Nav.Sub bind:value={inner} orientation="vertical">
            <Nav.List class="flex flex-col">
              {#each ['one', 'two'] as id (id)}
                <Nav.Item value={id}>
                  <Nav.Trigger objectName={id} class="flex w-20 h-6">{@render word(id)}</Nav.Trigger>
                  <Nav.Content objectName={`${id}-panel`} class="absolute left-24 top-0 w-20 h-12">
                    <Nav.Link objectName={`${id}-link`} class="flex h-6" onSelect={() => say(id)}>{@render word(`${id} link`)}</Nav.Link>
                  </Nav.Content>
                </Nav.Item>
              {/each}
            </Nav.List>
          </Nav.Sub>
        </Nav.Content>
      </Nav.Item>
    </Nav.List>
  </Nav.Root>
  <box class="absolute left-60 top-48">
    <LinkPreview.Root bind:open={seen} openDelay={80} closeDelay={120}>
      <LinkPreview.Trigger objectName="link" class="flex h-6 w-20">{@render word('A page')}</LinkPreview.Trigger>
      <LinkPreview.Portal>
        <LinkPreview.Content objectName="preview" side="bottom" sideOffset={6} class={[PANEL, 'w-32']}>
          {@render word('What it says')}
          <button objectName="follow" class="flex h-6" onclick={() => say('follow')}>{@render word('Follow')}</button>
        </LinkPreview.Content>
      </LinkPreview.Portal>
    </LinkPreview.Root>
  </box>
  <button objectName="after" class="absolute left-2 bottom-2 flex w-16 h-6">{@render word('After')}</button>
</box>
