const DEFAULT_MAX = 20

/**
 * Per-workspace LIFO of closed tabs for reopen chords.
 *
 * @param {{ maxDepth?: number }} [opts]
 */
export function createClosedTabStack(opts = {}) {
  const maxDepth = opts.maxDepth ?? DEFAULT_MAX
  /** @type {Record<number, Array<{ viewId: string, restore?: Record<string, unknown> }>>} */
  const byDesk = {}

  return {
    /**
     * @param {number} deskIndex
     * @param {{ viewId: string, restore?: Record<string, unknown> }} entry
     */
    push(deskIndex, entry) {
      if (!entry?.viewId) return
      const stack = byDesk[deskIndex] ? [...byDesk[deskIndex]] : []
      stack.push(entry)
      while (stack.length > maxDepth) stack.shift()
      byDesk[deskIndex] = stack
    },
    /**
     * @param {number} deskIndex
     */
    pop(deskIndex) {
      const stack = byDesk[deskIndex]
      if (!stack?.length) return null
      const next = [...stack]
      const entry = next.pop() ?? null
      if (next.length) byDesk[deskIndex] = next
      else delete byDesk[deskIndex]
      return entry
    },
    /** @param {number} deskIndex */
    peek(deskIndex) {
      const stack = byDesk[deskIndex]
      return stack?.length ? stack[stack.length - 1] : null
    },
  }
}