// The demo of a deck: the Slides app of the office suite. Each slide is a record with a rank and
// a title. Its body is the Tiptap field `slide:<id>` (FR-7), so two people can type on one slide,
// and a move of a slide does not change its body. A person can follow the slide of another.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { registerDestructor } from '@ember/destroyable'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import type Owner from '@ember/owner'
import { Button, Icon } from '@ember-joinery/ember'
import type { DocHandle } from '@dovetail-ts/crdt'
import type { JSONContent } from '@tiptap/core'
import { modifier } from 'ember-modifier'
import { createDoc, openDoc, records, slideField, views } from '@inlay-ts/core'
import type { DocRecord, Records } from '@inlay-ts/core'
import Slides from '@inlay-ts/ember/components/inlay/slides'
import { DEMO_MAP } from './pair.ts'
import AppWindow from './app-window.gts'
import { DeckUndo } from './deck-undo.ts'
import { RecordHistory } from './history.ts'
import { focusOnce } from './focus-once.ts'
import EmptyState, { pasteOf, pastedLines } from './empty-state.gts'
import { PLUS, SLIDES } from './icons.ts'
import { initialOf } from './people.ts'
import { FormatToolbar, RichText } from './rich-text.gts'
import {
  bullets,
  drawRichText,
  paragraph,
  RichTextState,
  writeRichText,
} from './rich-text-state.ts'
import { onUndoKey } from './undo-key.ts'
import './slides-app.css'

/** The caret of Ana is after this text at the start. */
export const CARET_AFTER = 'Two people edit this deck at the same time. Ana types here.'

interface SlideSample {
  id: string
  title: string
  body: JSONContent[]
}

const SAMPLE: SlideSample[] = [
  {
    id: 'intro',
    title: 'Intro',
    body: [
      paragraph(CARET_AFTER),
      bullets('Type on a slide: the other window shows the text', 'Choose a slide in the list'),
    ],
  },
  {
    id: 'plan',
    title: 'Plan',
    body: [
      paragraph('The initials on a small slide are the people who look at it.'),
      bullets('Click Follow under the slide', 'Choose a slide again to stop'),
    ],
  },
  {
    id: 'ship',
    title: 'Ship',
    body: [
      paragraph('Click New slide to add a slide at the end of the deck.'),
      bullets('Alt+ArrowUp and Alt+ArrowDown move a slide'),
    ],
  },
]

export function seedSlides(handle: DocHandle, sample = SAMPLE, name = 'Launch deck'): void {
  createDoc(handle, 'slides')
  handle.map(DEMO_MAP).set('title', name)
  const slides = openDoc(handle, 'slides')
  for (const { id, title, body } of sample) {
    slides.put({ id, title })
    writeRichText(handle, slideField(id), { type: 'doc', content: body })
  }
}

const EMPTY_BODY = { type: 'doc', content: [{ type: 'paragraph' }] }

/** The focus goes to the title of a new slide, with its text selected. */
const startInTitle = modifier((input: HTMLInputElement, [slide]: [string | undefined]) => {
  if (focusOnce(input, slide)) input.select()
})

const titleOf = (slide: DocRecord) => (typeof slide['title'] === 'string' ? slide['title'] : '')

interface SlidesPaneArgs {
  handle: DocHandle
  name: string
}

/** The other people who look at a slide: the initial and the colour of each one. */
function facesOf(handle: DocHandle, slide: string): HTMLElement[] {
  return views(handle.awareness).flatMap(({ user, value }) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return []
    if (value['slide'] !== slide) return []
    const face = document.createElement('i')
    face.className = 'deck-face'
    face.style.background = user.color
    face.textContent = initialOf(user.name)
    return [face]
  })
}

/**
 * Puts a small picture of the slide on each button of the list of `<Slides>`, with the people who
 * look at it. The picture is for the eye only: the button keeps its name, the title of the slide.
 */
const pictures = modifier((deck: HTMLElement, [handle]: [DocHandle]) => {
  const drawn = new Map<Element, () => void>()
  const draw = () => {
    for (const button of deck.querySelectorAll<HTMLElement>('ol [data-id]')) {
      const id = button.dataset['id'] ?? ''
      if (!drawn.has(button)) {
        const picture = document.createElement('span')
        picture.className = 'deck-picture-text'
        picture.setAttribute('aria-hidden', 'true')
        const faces = document.createElement('span')
        faces.className = 'deck-faces'
        faces.setAttribute('aria-hidden', 'true')
        button.append(picture)
        button.after(faces)
        drawn.set(button, drawRichText(picture, handle, slideField(id)))
      }
      button.nextElementSibling?.replaceChildren(...facesOf(handle, id))
    }
    for (const [button, stop] of drawn) {
      if (button.isConnected) continue
      stop()
      drawn.delete(button)
    }
  }
  draw()
  const list = deck.querySelector('ol')
  const seen = new MutationObserver(draw)
  if (list) seen.observe(list, { childList: true })
  const stop = handle.awareness.onChange(draw)
  return () => {
    seen.disconnect()
    stop()
    for (const end of drawn.values()) end()
  }
})

export class SlidesPane extends Component<{ Args: SlidesPaneArgs }> {
  readonly slides: Records
  readonly history: RecordHistory
  readonly text: RichTextState
  readonly undoing: DeckUndo
  @tracked count: number
  /** The id of the slide that this person added last: its title takes the focus. */
  @tracked added: string | null = null
  /** The field of the slide that shows. */
  #field = ''

  constructor(owner: Owner, args: SlidesPaneArgs) {
    super(owner, args)
    this.history = new RecordHistory(openDoc(args.handle, 'slides').map)
    this.slides = records(this.history.map)
    this.text = new RichTextState({ onEdit: () => this.undoing.textChanged() })
    this.undoing = new DeckUndo(this.history, this.text)
    this.count = this.slides.children(null).length
    const stops = [
      this.slides.onChange(() => (this.count = this.slides.children(null).length)),
      this.history.onChange(change => this.undoing.slidesChanged(change)),
    ]
    registerDestructor(this, () => stops.forEach(stop => stop()))
  }

  get status(): string {
    return this.count === 1 ? '1 slide' : `${this.count} slides`
  }

  get empty(): boolean {
    return this.count === 0
  }

  /** Puts a slide with an empty body at the end. The id is unique, so two people each keep theirs. */
  #put(title: string): string {
    const id = crypto.randomUUID()
    this.slides.put({ id, title })
    writeRichText(this.args.handle, slideField(id), EMPTY_BODY)
    return id
  }

  /** Adds a slide at the end, and shows it with its title selected: the person can type. */
  addSlide = (event?: Event) => {
    const button = event?.currentTarget
    const pane = button instanceof HTMLElement ? button.closest('.demo-window') : null
    const id = this.history.step(() => this.#put(`Slide ${this.count + 1}`))
    this.added = id
    // `<Slides>` keeps the open slide, so the choice goes through its button.
    requestAnimationFrame(() => pane?.querySelector<HTMLElement>(`ol [data-id="${id}"]`)?.click())
  }

  /** In an empty deck, a pasted outline makes a slide of each line. */
  paste = (event: ClipboardEvent) => {
    const text = this.empty ? pasteOf(event) : null
    if (text === null) return
    event.preventDefault()
    this.history.step(() => pastedLines(text).forEach(line => this.#put(line)))
  }

  /** Writes only the title, so a parallel move of the slide stays. */
  rename = (slide: DocRecord, event: Event) => {
    this.slides.setField(slide.id, 'title', (event.target as HTMLInputElement).value)
  }

  /** The id of a slide that this person added last, so its title takes the focus one time. */
  addedOf = (slide: DocRecord) => (slide.id === this.added ? slide.id : undefined)

  undo = () => this.undoing.undo()
  redo = () => this.undoing.redo()

  keydown = (event: KeyboardEvent) => onUndoKey(event, this)

  /** A different slide has a different editor: the text of the slide before it has no undo now. */
  fieldShown = modifier((_: HTMLElement, [field]: [string]) => {
    if (this.#field && this.#field !== field) this.undoing.opened()
    this.#field = field
  })

  <template>
    <AppWindow @app="Slides" @handle={{@handle}} @status={{this.status}}>
      <:toolbar>
        <div class="demo-slides-tools deck-tools">
          <Button class="deck-add" @variant="ghost" @size="sm" {{on "click" this.addSlide}}>
            <Icon @icon={{PLUS}} @size={{16}} />
            New slide
          </Button>
          {{#unless this.empty}}
            <span class="deck-line" aria-hidden="true"></span>
            <FormatToolbar
              @state={{this.text}}
              @label="Format of {{@name}}"
              @undo={{this.undo}}
              @redo={{this.redo}}
            />
          {{/unless}}
        </div>
      </:toolbar>
      <:default>
        <div
          class="deck-app"
          role="group"
          aria-label="Slides of {{@name}}"
          tabindex="-1"
          {{on "keydown" this.keydown}}
          {{on "paste" this.paste}}
        >
          {{#if this.empty}}
            <EmptyState
              @icon={{SLIDES}}
              @title="No slides yet"
              @hint="Start with a title, or paste an outline to get a slide per line"
              @action="New slide"
              @onStart={{this.addSlide}}
            />
          {{else}}
            <Slides
              class="deck"
              @slides={{this.slides}}
              @label="Deck of {{@name}}"
              @awareness={{@handle.awareness}}
              {{pictures @handle}}
              as |slide field|
            >
              <div class="demo-slide deck-slide" {{this.fieldShown field}}>
                <input
                  class="demo-slide-title"
                  aria-label="Slide title"
                  placeholder="Title"
                  autocomplete="off"
                  value={{titleOf slide}}
                  {{startInTitle (this.addedOf slide)}}
                  {{on "input" (fn this.rename slide)}}
                />
                <RichText
                  @state={{this.text}}
                  @handle={{@handle}}
                  @field={{field}}
                  @label="Slide of {{@name}}"
                />
              </div>
            </Slides>
          {{/if}}
        </div>
      </:default>
    </AppWindow>
  </template>
}
