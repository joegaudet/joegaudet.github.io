// The anchor of a comment: the rule of Lumberyard (app/app/lib/anchor.ts of its repo), as it is. A
// comment keeps its text and the text around it, so it finds its place again after an edit.
// Lumberyard is not on npm, so this is a copy of the parts that the demo needs.
/** The text parts of an anchor. */
export interface Quote {
  exact: string
  prefix: string
  suffix: string
}

/** The longest `exact`. */
export const MAX_EXACT = 1000
/** The length of `prefix` and of `suffix`. */
export const CONTEXT = 32

/** A place in a text: `text.slice(start, end)` is the `exact` of the anchor. */
export interface TextRange {
  start: number
  end: number
}

/** Changes each run of whitespace to one space, and trims the text. */
export function normalizeText(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

/**
 * Makes the text parts of an anchor for `text.slice(start, end)`. `text` must be a normalized
 * text (`normalizeText`). Throws when the range is empty, out of the text or longer than
 * `MAX_EXACT`.
 */
export function quoteOf(text: string, range: TextRange): Quote {
  const { start, end } = range
  if (!(start >= 0 && end <= text.length && start < end))
    throw new RangeError('no text in the range')
  if (end - start > MAX_EXACT) throw new RangeError(`the selection is longer than ${MAX_EXACT}`)
  return {
    exact: text.slice(start, end),
    prefix: text.slice(Math.max(0, start - CONTEXT), start),
    suffix: text.slice(end, end + CONTEXT),
  }
}

/** The count of characters that `a` and `b` have the same at their ends. */
export function sameAtEnd(a: string, b: string): number {
  let n = 0
  while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++
  return n
}

/** The count of characters that `a` and `b` have the same at their starts. */
export function sameAtStart(a: string, b: string): number {
  let n = 0
  while (n < a.length && n < b.length && a[n] === b[n]) n++
  return n
}

/**
 * Finds the anchor in a normalized text. Gives the range of `exact`, or null when `exact` is
 * not in the text (or is empty).
 */
export function findAnchor(text: string, anchor: Quote): TextRange | null {
  const { exact, prefix, suffix } = anchor
  if (exact === '') return null
  const whole = text.indexOf(prefix + exact + suffix)
  if (whole !== -1)
    return { start: whole + prefix.length, end: whole + prefix.length + exact.length }
  let best: number | null = null
  let bestScore = -1
  for (let at = text.indexOf(exact); at !== -1; at = text.indexOf(exact, at + 1)) {
    const before = text.slice(Math.max(0, at - prefix.length), at)
    const after = text.slice(at + exact.length, at + exact.length + suffix.length)
    const score = sameAtEnd(before, prefix) + sameAtStart(after, suffix)
    if (score > bestScore) {
      best = at
      bestScore = score
    }
  }
  return best === null ? null : { start: best, end: best + exact.length }
}

/** One character of a normalized text, and where it is in the DOM. */
interface Position {
  node: Text
  offset: number
}

/** The normalized text of an element, with the DOM position of each character. */
export interface TextMap {
  element: Element
  text: string
  positions: Position[]
}

const WHITESPACE = /\s/

/**
 * The normalized `textContent` of `element` (the text is `normalizeText(element.textContent)`),
 * and the DOM position of each of its characters.
 */
export function textMap(element: Element): TextMap {
  const doc = element.ownerDocument
  // 4 is NodeFilter.SHOW_TEXT. The global NodeFilter can be of another window (a frame).
  const walker = doc.createTreeWalker(element, 4)
  let text = ''
  const positions: Position[] = []
  let space: Position | null = null
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const textNode = node as Text
    const data = textNode.data
    for (let offset = 0; offset < data.length; offset++) {
      if (WHITESPACE.test(data.charAt(offset))) {
        // A space counts only between two other characters: not at the start or the end.
        if (text.length > 0 && !space) space = { node: textNode, offset }
        continue
      }
      if (space) {
        text += ' '
        positions.push(space)
        space = null
      }
      text += data.charAt(offset)
      positions.push({ node: textNode, offset })
    }
  }
  return { element, text, positions }
}

/** A DOM range of `text.slice(start, end)` of a text map. Null for an empty or bad range. */
export function rangeOf(map: TextMap, range: TextRange): Range | null {
  const first = map.positions[range.start]
  const last = map.positions[range.end - 1]
  if (range.end <= range.start || !first || !last) return null
  const dom = map.element.ownerDocument.createRange()
  dom.setStart(first.node, first.offset)
  dom.setEnd(last.node, last.offset + 1)
  return dom
}

/** The index in the normalized text of `element` of a DOM boundary point inside it. */
function indexOf(element: Element, container: Node, offset: number, length: number): number {
  const before = element.ownerDocument.createRange()
  before.setStart(element, 0)
  before.setEnd(container, offset)
  const raw = before.toString().replace(/\s+/g, ' ').replace(/^ /, '')
  return Math.min(raw.length, length)
}

/**
 * The text range of a DOM range in the text map of an element. The parts outside the element are
 * cut off, and so is whitespace at the two ends.
 */
export function spanOf(map: TextMap, range: Range): TextRange {
  const { element, text } = map
  const inside = (node: Node) => element === node || element.contains(node)
  let start = inside(range.startContainer)
    ? indexOf(element, range.startContainer, range.startOffset, text.length)
    : 0
  let end = inside(range.endContainer)
    ? indexOf(element, range.endContainer, range.endOffset, text.length)
    : text.length
  end = Math.max(start, end)
  while (start < end && text[start] === ' ') start++
  while (end > start && text[end - 1] === ' ') end--
  return { start, end }
}
