export default {
  name: 'svelte-qml smoke',
  app: ['qml6', '/home/trentbrew/svelte-qml/main.qml'],
  size: [1280, 900],
  async play(me: any) {
    // Counter tab is active by default
    await me.sees('Count: 0')

    // Click the Increment button — exercises full MouseArea → dispatchEvent → Svelte handler chain
    await me.click('Increment')
    await me.sees('Count: 1')
    await me.click('Increment')
    await me.sees('Count: 2')

    // Switch to Flexbox tab
    await me.click('Flexbox')
    await me.sees('flex-row')

    // Switch to Phase 1 primitives tab
    await me.click('P1')
    await me.sees('Lucide icons')

    // Scroll inside the <scroll> container
    await me.scroll('down', { amount: 200, over: 'Scroll item 1' })

    // Open portal overlay
    await me.click('Open portal')
    await me.sees('Portal overlay')
    await me.click('Dismiss')
    await me.gone('Portal overlay')

    // Switch back to Counter — state resets (Svelte {#if} destroys/recreates)
    await me.click('Counter')
    await me.sees('Count: 0')
  },
}
