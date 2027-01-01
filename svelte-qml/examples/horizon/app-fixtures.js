export const INITIAL_TITLES = {
  'v-main': 'Editor',
  'v-notes': 'Notes',
  'v-top': 'Preview',
  'v-bot': 'Logs',
  v0: 'Explorer',
  v1: 'Search',
  v2: 'Editor',
  v3: 'Diff',
  v4: 'Terminal',
  v5: 'Preview',
  v6: 'Inspector',
  'v-pin-note': 'Quick Note',
  'd2-scratch': 'Scratchpad.md',
  'd2-logs': 'Logs',
  'd3-shell': 'Shell',
  'd3-notes': 'notes.md',
  'd4-inbox': 'inbox.md',
  'd4-outbox': 'outbox.md',
  'd5-editor': 'Editor',
  'd5-preview': 'Preview'
}

export const INITIAL_ICONS = {
  'v-main': 'code',
  'v-notes': 'file',
  'v-top': 'circle',
  'v-bot': 'terminal',
  v0: 'folder',
  v1: 'search',
  v2: 'code',
  v3: 'code',
  v4: 'terminal',
  v5: 'circle',
  v6: 'layers',
  'v-pin-note': 'pin',
  'd2-scratch': 'file',
  'd2-logs': 'terminal',
  'd3-shell': 'terminal',
  'd3-notes': 'file',
  'd4-inbox': 'file',
  'd4-outbox': 'file',
  'd5-editor': 'code',
  'd5-preview': 'circle'
}

export const INITIAL_FAVICONS = {
  'v-main':
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAGUlEQVR42mP436DwnxLMMGrAqAGjBgwXAwBzz54fnpDAEAAAAABJRU5ErkJggg=='
}

// App-owned window toolbar descriptors (ADR 0048, 2026-12-30 ruling).
// Views listed here opt in to a strip directly under their pane's tab strip;
// unlisted views (terminals, logs, new tabs) decline and keep the full well.
export const VIEW_TOOLBARS = {
  'v-main': {
    label: 'Editor toolbar',
    controls: [{ id: 'find', icon: 'search', label: 'Find in file' }],
    field: { icon: 'code', text: 'main.svelte' },
    status: 'Saved'
  },
  'v-top': {
    label: 'Browser toolbar',
    controls: [
      { id: 'back', icon: 'arrow-left', label: 'Back' },
      { id: 'forward', icon: 'arrow-right', label: 'Forward' },
      { id: 'reload', icon: 'refresh-cw', label: 'Reload' }
    ],
    field: { icon: 'globe', text: 'https://localhost:4173/preview' },
    status: 'Live'
  },
  v5: {
    label: 'Browser toolbar',
    controls: [
      { id: 'back', icon: 'arrow-left', label: 'Back' },
      { id: 'forward', icon: 'arrow-right', label: 'Forward' },
      { id: 'reload', icon: 'refresh-cw', label: 'Reload' }
    ],
    field: { icon: 'globe', text: 'https://turtleos.local/docs' },
    status: 'Live'
  },
  'd5-preview': {
    label: 'Browser toolbar',
    controls: [
      { id: 'back', icon: 'arrow-left', label: 'Back' },
      { id: 'forward', icon: 'arrow-right', label: 'Forward' },
      { id: 'reload', icon: 'refresh-cw', label: 'Reload' }
    ],
    field: { icon: 'globe', text: 'https://localhost:4173/d5' },
    status: 'Live'
  }
}

// App-owned per-pane sidebar descriptors. A view opts in per side; Stage
// renders toggle buttons in the pane toolbar and cards beside the content
// with a 6px gap. Absent views get no toggles and no sidebar cards.
export const VIEW_SIDEBARS = {
  'v-main': {
    left: {
      label: 'Explorer',
      icon: 'panel-left',
      width: 176,
      defaultOpen: false,
      items: [
        { id: 'files', label: 'Files', icon: 'file', active: true },
        { id: 'search', label: 'Search', icon: 'search' }
      ]
    },
    right: {
      label: 'Outline',
      icon: 'panel-right',
      width: 164,
      defaultOpen: false,
      items: [
        { id: 'symbols', label: 'Symbols', icon: 'code', active: true },
        { id: 'problems', label: 'Problems', icon: 'alert-triangle' }
      ]
    }
  },
  'v-top': {
    right: {
      label: 'Page info',
      icon: 'panel-right',
      width: 176,
      defaultOpen: false,
      items: [
        { id: 'overview', label: 'Overview', icon: 'info', active: true },
        { id: 'console', label: 'Console', icon: 'terminal' }
      ]
    }
  },
  'v-notes': {
    left: {
      label: 'Pages',
      icon: 'panel-left',
      width: 168,
      defaultOpen: false,
      items: [
        { id: 'daily', label: 'Daily note', icon: 'file', active: true },
        { id: 'ideas', label: 'Ideas', icon: 'file' }
      ]
    }
  }
}

export const MOTION_TIERS = ['full', 'reduced', 'none']

// Dev arg `--overflow`: ten tabs in p-main (mirrors the tab-strip-overflow fixture).
export const OVERFLOW_TITLES = {
  o1: 'alpha-one.md',
  o2: 'alpha-two.ts',
  o3: 'alpha-three.css',
  o4: 'alpha-four.json',
  o5: 'alpha-five.ts',
  o6: 'alpha-six.md',
  o7: 'alpha-seven.css',
  o8: 'alpha-eight.ts',
  o9: 'alpha-nine.md',
  o10: 'alpha-ten.json'
}

export const OVERFLOW_ICONS = {
  o1: 'file',
  o2: 'code',
  o3: 'code',
  o4: 'file',
  o5: 'code',
  o6: 'file',
  o7: 'code',
  o8: 'code',
  o9: 'file',
  o10: 'file'
}

export const DESK_COUNT = 5
export const DESK_ICONS = ['layers', 'file', 'terminal', 'folder', 'code']
export const WS_ICON_CHOICES = [
  'layers',
  'file',
  'terminal',
  'folder',
  'code',
  'pin',
  'sliders',
  'square',
  'circle',
  'info',
  'alert-triangle',
  'maximize'
]

export function generatedDeskTitles(index) {
  const n = index + 1
  return { [`w${n}-editor`]: 'Editor', [`w${n}-preview`]: 'Preview' }
}

export function generatedDeskIcons(index) {
  const n = index + 1
  return { [`w${n}-editor`]: 'code', [`w${n}-preview`]: 'circle' }
}

export function parseStartupFlags(argv = []) {
  const args = Array.isArray(argv) ? argv : []
  return {
    startSeven: args.includes('--seven') || args.includes('--bench'),
    startOverflow: args.includes('--overflow'),
    startPinMode: args.includes('--pin-dock') ? 'dock' : args.includes('--pin') ? 'modal' : null,
    startSidebars: args.includes('--sidebars'),
    startGroup: args.includes('--group'),
    startSettings: args.includes('--settings')
  }
}

export function makeThreePaneConfig() {
  return {
    root: {
      direction: 'horizontal',
      splitPoints: [0.48],
      views: [
        { id: 'p-main', tabs: ['v-main', 'v-notes'], activeTabIndex: 0 },
        {
          direction: 'vertical',
          splitPoints: [0.5],
          views: [
            { id: 'p-top', tabs: ['v-top'], activeTabIndex: 0 },
            { id: 'p-bot', tabs: ['v-bot'], activeTabIndex: 0 }
          ]
        }
      ]
    }
  }
}

export function makeSevenPaneConfig() {
  return {
    root: {
      direction: 'horizontal',
      splitPoints: [0.3, 0.7],
      views: [
        {
          direction: 'vertical',
          splitPoints: [0.5],
          views: [
            { id: 'p0', tabs: ['v0'], activeTabIndex: 0 },
            { id: 'p1', tabs: ['v1'], activeTabIndex: 0 }
          ]
        },
        {
          direction: 'vertical',
          splitPoints: [0.34, 0.67],
          views: [
            { id: 'p2', tabs: ['v2'], activeTabIndex: 0 },
            { id: 'p3', tabs: ['v3'], activeTabIndex: 0 },
            { id: 'p4', tabs: ['v4'], activeTabIndex: 0 }
          ]
        },
        {
          direction: 'vertical',
          splitPoints: [0.5],
          views: [
            { id: 'p5', tabs: ['v5'], activeTabIndex: 0 },
            { id: 'p6', tabs: ['v6'], activeTabIndex: 0 }
          ]
        }
      ]
    }
  }
}

export function makeOverflowConfig() {
  return {
    root: {
      direction: 'horizontal',
      splitPoints: [0.5],
      views: [
        {
          id: 'p-main',
          tabs: ['o1', 'o2', 'o3', 'o4', 'o5', 'o6', 'o7', 'o8', 'o9', 'o10'],
          activeTabIndex: 7
        },
        {
          id: 'p-right',
          tabs: ['v-top', 'v-bot'],
          activeTabIndex: 0
        }
      ]
    }
  }
}

export function makeDeskConfig(index, { startSeven = false, startOverflow = false } = {}) {
  if (index === 0) {
    return startOverflow ? makeOverflowConfig() : startSeven ? makeSevenPaneConfig() : makeThreePaneConfig()
  }
  if (index === 1) {
    return {
      root: {
        direction: 'horizontal',
        splitPoints: [0.56],
        views: [
          { id: 'd2-p1', tabs: ['d2-scratch'], activeTabIndex: 0 },
          { id: 'd2-p2', tabs: ['d2-logs'], activeTabIndex: 0 }
        ]
      }
    }
  }
  if (index === 2) {
    return { root: { id: 'd3-p1', tabs: ['d3-shell', 'd3-notes'], activeTabIndex: 0 } }
  }
  if (index === 3) {
    return {
      root: {
        direction: 'horizontal',
        splitPoints: [0.5],
        views: [
          { id: 'd4-p1', tabs: ['d4-inbox'], activeTabIndex: 0 },
          { id: 'd4-p2', tabs: ['d4-outbox'], activeTabIndex: 0 }
        ]
      }
    }
  }
  if (index === 4) {
    return {
      root: {
        direction: 'vertical',
        splitPoints: [0.62],
        views: [
          { id: 'd5-p1', tabs: ['d5-editor'], activeTabIndex: 0 },
          { id: 'd5-p2', tabs: ['d5-preview'], activeTabIndex: 0 }
        ]
      }
    }
  }
  const n = index + 1
  return {
    root: {
      direction: 'horizontal',
      splitPoints: [0.5],
      views: [
        { id: `w${n}-p1`, tabs: [`w${n}-editor`], activeTabIndex: 0 },
        { id: `w${n}-p2`, tabs: [`w${n}-preview`], activeTabIndex: 0 }
      ]
    }
  }
}
