// The caret of a person who is in the text and does not type now. A Tiptap editor shows the caret of
// its person only while it has the focus, and a demo must not take the focus.
import type { DocHandle } from '@dovetail-ts/crdt'
import { YjsDocHandle } from '@dovetail-ts/crdt-yjs'
import * as Y from 'yjs'

/** The first text of the field that has the words `after`, and the place after them. */
export function placeAfter(
  handle: DocHandle,
  field: string,
  after: string,
): { text: Y.XmlText; index: number } | null {
  if (!(handle instanceof YjsDocHandle)) return null
  const walker = handle.doc
    .getXmlFragment(field)
    .createTreeWalker(node => node instanceof Y.XmlText)
  for (const text of walker) {
    if (!(text instanceof Y.XmlText)) continue
    const words = text
      .toDelta()
      .map((part: { insert?: unknown }) => part.insert)
      .join('')
    const at = words.indexOf(after)
    if (at >= 0) return { text, index: at + after.length }
  }
  return null
}

/** Shows the caret of the person of `handle` in `text`. */
export function caretAt(handle: DocHandle, text: Y.XmlText, index: number): void {
  const at = Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(text, index))
  handle.awareness.setLocalStateField('cursor', { anchor: at, head: at })
}

/** Shows the caret of the person of `handle` after the words `after`. */
export function idleCaret(handle: DocHandle, field: string, after: string): void {
  const place = placeAfter(handle, field, after)
  if (place) caretAt(handle, place.text, place.index)
}
