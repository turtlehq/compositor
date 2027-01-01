// Pure mention & entity-popup helpers for MentionInput and LocationBar.
// QV4-safe: no .at(), .findLast(), .flatMap(), .toSorted(), .toReversed(), .toSpliced(), structuredClone().

/**
 * Detects an active `@query` token at the end of `text`.
 * Must start at index 0 or follow whitespace, and contain no whitespace after `@`.
 */
export function extractMentionTrigger(text) {
  const s = typeof text === 'string' ? text : ''
  const at = s.lastIndexOf('@')
  if (at === -1) return { active: false }
  if (at > 0 && !/\s/.test(s.charAt(at - 1))) return { active: false }
  const query = s.slice(at + 1)
  if (/\s/.test(query)) return { active: false }
  return {
    active: true,
    start: at,
    end: s.length,
    query
  }
}

/**
 * Replaces the active `@query` token with `@[Title](uri) `.
 */
export function applyMentionSelection(text, trigger, ref) {
  const s = typeof text === 'string' ? text : ''
  if (!trigger || !trigger.active || !ref || typeof ref.uri !== 'string') return s
  const label = (typeof ref.title === 'string' && ref.title.trim()) || ref.id || ref.uri
  const insertion = `@[${label}](${ref.uri}) `
  return s.slice(0, trigger.start) + insertion + s.slice(trigger.end)
}

/**
 * Wraps selection index cleanly inside [0, count - 1], or 0 when empty.
 */
export function stepSelectionIndex(current, delta, count) {
  if (!Number.isInteger(count) || count <= 0) return 0
  const base = Number.isInteger(current) ? current : 0
  const step = Number.isInteger(delta) ? delta : 0
  return ((base + step) % count + count) % count
}
