// The room of the meeting: the three people, the documents that are open, and the simulated part of
// Mina and Priya. Each document has a copy for each side, and the copies sync in the page.
import type { DocHandle } from '@dovetail-ts/crdt'
import { YjsDocHandle } from '@dovetail-ts/crdt-yjs'
import { createDoc, openDoc } from '@inlay-ts/core'
import type { Kind, Meeting } from '@inlay-ts/core'
import * as Y from 'yjs'
import { COMMENTS } from '../office/doc-comments.ts'
import { caretAt, idleCaret, placeAfter } from '../office/idle-caret.ts'
import { DEMO_MAP, documentOf, link, type Person } from '../office/pair.ts'
import { heading, paragraph, writeRichText } from '../office/rich-text-state.ts'

export const JO: Person = { id: 'jo', name: 'Jo Gray', color: '#5b62c9' }
export const MINA: Person = { id: 'mina', name: 'Mina Okafor', color: '#a8553a' }
export const PRIYA: Person = { id: 'priya', name: 'Priya Nair', color: '#2f7d6b' }

/** The caret has the first name, as in the drawing. */
const short = (person: Person): Person => ({ ...person, name: person.name.split(' ')[0] ?? '' })

export interface OpenDocument {
  id: string
  kind: Kind
  title: string
  /** The copy of the person who uses the demo. */
  handle: DocHandle
}

/** The words that Mina writes when the person starts to use the text. */
const MINA_WRITES = 'Glue only the middle of each breadboard end.'
const PRIYA_SAYS = 'I can drill the draw bores on Tuesday.'
const ANSWERS = [
  'Good. I will tell the finishing room.',
  'Yes, that works for me.',
  'Can you add it to the agenda?',
]

const CARET_OF_PRIYA = 'then rest them for'
const COMMENTED = 'Leave 6 mm at each breadboard end'

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

const task = (text: string, checked: boolean) => ({
  type: 'taskItem',
  attrs: { checked },
  content: [paragraph(text)],
})

function seedPlan(handle: DocHandle): void {
  handle.map(DEMO_MAP).set('title', 'Cutting plan')
  writeRichText(handle, 'default', {
    type: 'doc',
    content: [
      heading(2, 'Oak dining table'),
      paragraph(
        `The top is five quartersawn boards, 2.2 m long. Mill them to 34 mm on Monday, ${CARET_OF_PRIYA} two days.`,
      ),
      paragraph(`${COMMENTED}, so the wood can move in winter.`),
      {
        type: 'taskList',
        content: [
          task('Joint and glue the top', true),
          task('Cut the tenons', true),
          task('Drill the draw bores', false),
        ],
      },
      { type: 'paragraph' },
    ],
  })
  const place = placeAfter(handle, 'default', COMMENTED)
  if (!place) return
  const anchor = (index: number) =>
    Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(place.text, index)) as string
  const at = Date.now() - 600_000
  const comments = handle.map(COMMENTS)
  comments.set('c1', {
    id: 'c1',
    name: JO.name,
    color: JO.color,
    at,
    text: 'Is 6 mm enough for a 1 m top?',
    quote: COMMENTED,
    from: anchor(1),
    to: anchor(place.index),
    inside: true,
  })
  comments.set('c2', {
    id: 'c2',
    name: 'Mina',
    color: MINA.color,
    at: at + 1,
    text: 'Yes, the boards are quartersawn.',
    parent: 'c1',
  })
}

/** Two minutes past two, today or yesterday: the message of the drawing. */
function earlier(): number {
  const at = new Date()
  at.setHours(14, 2, 0, 0)
  if (at.getTime() > Date.now()) at.setDate(at.getDate() - 1)
  return at.getTime()
}

function seedMeeting(meeting: Meeting): void {
  meeting.setup({ title: 'Order 1042', tenant: 'alder-and-finch', host: JO.id })
  meeting.addAgendaItem({ id: 'plan', title: 'The cutting plan', minutes: 10 })
  meeting.addAgendaItem({ id: 'costs', title: 'The cost of the oak', minutes: 5 })
  meeting.addAgendaItem({ id: 'client', title: 'The client review', minutes: 10 })
  meeting.say({
    id: 'boards',
    user: PRIYA.id,
    name: 'Priya',
    text: 'The boards came in this morning.',
    at: earlier(),
  })
}

export class MeetingRoom {
  readonly #jo = documentOf(JO)
  readonly #others = documentOf(MINA)
  readonly meeting = openDoc(this.#start(), 'meeting')
  readonly plan = documentOf(JO)
  readonly #mina = documentOf(short(MINA))
  readonly #priya = documentOf(short(PRIYA))
  readonly #handles: DocHandle[] = [this.#jo, this.#others, this.plan, this.#mina, this.#priya]
  readonly #stops: (() => void)[] = []
  #gone = false
  #wrote = false
  #answers = 0

  constructor() {
    this.#stops.push(link(this.#jo, this.#others))
    seedPlan(this.plan)
    this.#stops.push(link(this.plan, this.#mina, this.#priya))
    idleCaret(this.#priya, 'default', CARET_OF_PRIYA)
    const line = this.#line()
    if (line) this.#caretOfMina(line)
    this.#stops.push(this.#listen())
  }

  #start(): DocHandle {
    createDoc(this.#jo, 'meeting')
    seedMeeting(openDoc(this.#jo, 'meeting'))
    return this.#jo
  }

  /** The meeting on the side of the other people: the simulated people write here. */
  get #theirs(): Meeting {
    return openDoc(this.#others, 'meeting')
  }

  /** Makes a document of the meeting with its sample. Mina has it open too. */
  open(id: string, kind: Kind, title: string, seed: (handle: DocHandle) => void): OpenDocument {
    const handle = documentOf(JO)
    const theirs = documentOf(MINA)
    seed(handle)
    this.#stops.push(link(handle, theirs))
    this.#handles.push(handle, theirs)
    return { id, kind, title, handle }
  }

  /** The empty line of Mina: the last paragraph of the text, on her copy. */
  #line(): Y.XmlElement | null {
    if (!(this.#mina instanceof YjsDocHandle)) return null
    const nodes = this.#mina.doc.getXmlFragment('default').toArray()
    const last = nodes.at(-1)
    return last instanceof Y.XmlElement && last.nodeName === 'paragraph' ? last : null
  }

  #caretOfMina(line: Y.XmlElement): void {
    const text = line.get(0)
    if (text instanceof Y.XmlText) return caretAt(this.#mina, text, text.length)
    const at = Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(line, 0))
    this.#mina.awareness.setLocalStateField('cursor', { anchor: at, head: at })
  }

  /** The person uses the text: Mina writes in it too, one time. */
  join = async (): Promise<void> => {
    if (this.#wrote) return
    this.#wrote = true
    await wait(900)
    const line = this.#gone ? null : this.#line()
    // The person can write in the last line, or remove it. Then Mina leaves the text as it is.
    if (!line || line.length > 0) return
    const text = new Y.XmlText()
    line.insert(0, [text])
    for (const letter of calm.matches ? [MINA_WRITES] : MINA_WRITES) {
      if (this.#gone || !text.parent) return
      text.insert(text.length, letter)
      caretAt(this.#mina, text, text.length)
      if (!calm.matches) await wait(55)
    }
    await wait(1200)
    if (!this.#gone) this.#say('priya', PRIYA_SAYS)
  }

  #say(id: 'mina' | 'priya', text: string): void {
    const name = id === 'mina' ? 'Mina' : 'Priya'
    this.#theirs.say({ id: crypto.randomUUID(), user: id, name, text, at: Date.now() })
  }

  /** Priya answers each message of the person. */
  #listen(): () => void {
    let seen = this.meeting.messages().length
    return this.meeting.onChange(() => {
      const messages = this.meeting.messages()
      const last = messages.at(-1)
      if (messages.length > seen && last?.user === JO.id) {
        const answer = ANSWERS[this.#answers++ % ANSWERS.length] ?? ''
        void wait(1500).then(() => this.#gone || this.#say('priya', answer))
      }
      seen = messages.length
    })
  }

  stop(): void {
    this.#gone = true
    for (const stop of this.#stops) stop()
    // The panes read their document while they go away.
    setTimeout(() => this.#handles.forEach(handle => handle.destroy()))
  }
}
