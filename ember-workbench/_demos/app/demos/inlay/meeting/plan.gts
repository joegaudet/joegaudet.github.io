// The cutting plan: the document of the drawing. The text is a Tiptap editor on a Dovetail document,
// with the carets of Mina and Priya, and the comments at the side of their text.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { registerDestructor } from '@ember/destroyable'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import type Owner from '@ember/owner'
import { htmlSafe } from '@ember/template'
import { Button, DropdownMenu, Icon, Textarea, Toolbar } from '@ember-joinery/ember'
import type { DocHandle } from '@dovetail-ts/crdt'
import { modifier } from 'ember-modifier'
import type { Editor } from '@tiptap/core'
import { DocComments, type CommentThread } from '../office/doc-comments.ts'
import { COMMENT } from '../office/icons.ts'
import { peopleOf } from '../office/people.ts'
import { RichText } from '../office/rich-text.gts'
import { RichTextState, STYLES, type Mark } from '../office/rich-text-state.ts'
import Share from '../office/share.gts'

const MARKS: { name: Mark; label: string; letter: string }[] = [
  { name: 'bold', label: 'Bold', letter: 'B' },
  { name: 'italic', label: 'Italic', letter: 'I' },
  { name: 'strike', label: 'Strikethrough', letter: 'S' },
]
const pressed = (on: boolean) => (on ? 'true' : 'false')
const initials = (name: string) =>
  name
    .split(' ')
    .map(word => word[0])
    .join('')
const faceOf = (color: string) => htmlSafe(`background: ${color}`)
const firstName = (name: string) => name.split(' ')[0] ?? ''
/** The faces of the drawing: Mina, Priya, then the person of the demo. */
const FACES = ['mina', 'priya', 'jo']

interface Signature {
  Args: { handle: DocHandle; onUse: () => void }
}

export default class Plan extends Component<Signature> {
  readonly text: RichTextState
  readonly comments: DocComments
  /** The comment that the person answers, and the words. */
  @tracked answered: string | null = null
  @tracked draft = ''
  @tracked private presence = 0

  constructor(owner: Owner, args: Signature['Args']) {
    super(owner, args)
    this.text = new RichTextState({ onEdit: () => args.onUse() })
    this.comments = new DocComments(args.handle)
    const stop = args.handle.awareness.onChange(() => this.presence++)
    registerDestructor(this, () => {
      stop()
      this.comments.stop()
    })
  }

  get people() {
    void this.presence
    return peopleOf(this.args.handle.awareness)
  }

  get faces() {
    return FACES.flatMap(id => this.people.find(person => person.id === id) ?? [])
  }

  get styleName(): string {
    const { style } = this.text
    return style === 'paragraph'
      ? 'Normal text'
      : (STYLES.find(({ value }) => value === style)?.label ?? 'Normal text')
  }

  /** The words that the person selects now. */
  get selected(): string {
    void this.text.changes
    return this.comments.target ? '' : this.comments.selected
  }

  marks = modifier((_: HTMLElement, [editor]: [Editor | null]) => {
    if (!editor) return
    let stop: (() => void) | undefined
    let gone = false
    void Promise.resolve().then(() => {
      if (!gone) stop = this.comments.attach(editor)
    })
    return () => {
      gone = true
      stop?.()
    }
  })

  /** Puts each comment a little below its text. On a phone the comments are under the text. */
  beside = modifier((column: HTMLElement, _: [number, unknown[], unknown]) => {
    const place = () => {
      const page = column.parentElement
      if (!page) return
      const top = column.getBoundingClientRect().top
      let free = 0
      for (const card of column.querySelectorAll<HTMLElement>('.mt-note')) {
        const mark = page.querySelector(`[data-comment="${card.dataset['thread'] ?? ''}"]`)
        const at = mark ? mark.getBoundingClientRect().top - top + 30 : free
        card.style.marginTop = `${Math.max(0, at - free)}px`
        free = Math.max(at, free) + card.offsetHeight + 10
      }
    }
    const frame = requestAnimationFrame(place)
    return () => cancelAnimationFrame(frame)
  })

  comment = () => {
    this.args.onUse()
    if (this.comments.aim()) this.draft = ''
  }

  write = (event: Event) => (this.draft = (event.target as HTMLTextAreaElement).value)

  send = (event?: Event) => {
    event?.preventDefault()
    if (!this.draft.trim()) return
    if (this.comments.target) this.comments.add(this.draft)
    else if (this.answered) this.comments.answer(this.answered, this.draft)
    this.stop()
  }

  stop = () => {
    this.draft = ''
    this.answered = null
    if (this.comments.target) this.comments.drop()
  }

  keys = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && !event.shiftKey) this.send(event)
    if (event.key !== 'Escape') return
    event.preventDefault()
    this.stop()
  }

  answer = (thread: CommentThread) => {
    this.stop()
    this.answered = thread.id
  }

  resolve = (thread: CommentThread) => this.comments.setResolved(thread.id, true)
  isAnswered = (thread: CommentThread) => thread.id === this.answered
  focus = modifier((field: HTMLElement) => field.focus({ preventScroll: true }))

  <template>
    <div class="r sb lb mt-tools">
      <Toolbar @size="sm" aria-label="Format of the cutting plan" class="mt-format" as |t|>
        <DropdownMenu as |menu|>
          <Button
            @variant="ghost"
            @size="sm"
            {{t.item}}
            {{menu.trigger}}
          >{{this.styleName}}</Button>
          <menu.Content @align="start">
            {{#each STYLES as |style|}}
              <menu.Item @onSelect={{fn this.text.setStyle style.value}}>{{style.label}}</menu.Item>
            {{/each}}
          </menu.Content>
        </DropdownMenu>
        {{#each MARKS as |mark|}}
          <Button
            @variant="ghost"
            @size="icon-sm"
            aria-label={{mark.label}}
            aria-pressed={{pressed (this.text.isActive mark.name)}}
            data-mark={{mark.name}}
            {{t.item}}
            {{on "click" (fn this.text.toggle mark.name)}}
          >{{mark.letter}}</Button>
        {{/each}}
        {{#if this.selected}}
          <Button @variant="ghost" @size="sm" {{t.item}} {{on "click" this.comment}}>
            <Icon @icon={{COMMENT}} @size={{15}} />Comment
          </Button>
        {{/if}}
      </Toolbar>
      <span class="r mt-people">
        <span class="r" role="img" aria-label="Mina, Priya and you are in this document">
          {{#each this.faces as |person|}}
            <i class="mt-face" style={{faceOf person.color}} title={{person.name}}>
              {{if (isShort person.name) (longInitials person.id) (initials person.name)}}
            </i>
          {{/each}}
        </span>
        <Share class="mt-share" @people={{this.people}} />
      </span>
    </div>
    <div class="mt-page" {{this.marks this.text.editor}}>
      {{! The focus of a person in the text brings Mina in. }}
      <div class="mt-text demo-room" {{on "focusin" @onUse}}>
        <RichText
          @state={{this.text}}
          @handle={{@handle}}
          @field="default"
          @label="The cutting plan"
        />
      </div>
      <div
        class="mt-notes"
        {{this.beside this.text.changes this.comments.open this.comments.target}}
      >
        {{#each this.comments.open key="id" as |thread|}}
          <article
            class="cd mt-note"
            data-thread={{thread.id}}
            aria-label="Comment of {{thread.name}}"
          >
            <div class="r">
              <i class="mt-face" style={{faceOf thread.color}} aria-hidden="true">{{initials
                  thread.name
                }}</i>
              <b class="q">{{thread.name}}</b>
            </div>
            <p>{{thread.text}}</p>
            {{#each thread.answers key="id" as |answer|}}
              <p class="s"><b class="q">{{firstName answer.name}}</b> {{answer.text}}</p>
            {{/each}}
            {{#if (this.isAnswered thread)}}
              <form {{on "submit" this.send}}>
                <Textarea
                  rows="2"
                  aria-label="Your answer"
                  value={{this.draft}}
                  {{this.focus}}
                  {{on "input" this.write}}
                  {{on "keydown" this.keys}}
                />
                <Button @size="xs" type="submit">Reply</Button>
                <Button @size="xs" @variant="ghost" {{on "click" this.stop}}>Cancel</Button>
              </form>
            {{else}}
              <div class="mt-acts">
                <Button
                  @size="xs"
                  @variant="ghost"
                  {{on "click" (fn this.answer thread)}}
                >Reply</Button>
                <Button
                  @size="xs"
                  @variant="ghost"
                  {{on "click" (fn this.resolve thread)}}
                >Resolve</Button>
              </div>
            {{/if}}
          </article>
        {{/each}}
        {{#if this.comments.target}}
          <form class="cd mt-note" data-thread="" {{on "submit" this.send}}>
            <Textarea
              rows="2"
              aria-label="Your comment on the selected text"
              placeholder="Write a comment"
              value={{this.draft}}
              {{this.focus}}
              {{on "input" this.write}}
              {{on "keydown" this.keys}}
            />
            <Button @size="xs" type="submit">Comment</Button>
            <Button @size="xs" @variant="ghost" {{on "click" this.stop}}>Cancel</Button>
          </form>
        {{/if}}
      </div>
    </div>
  </template>
}

const isShort = (name: string) => !name.includes(' ')
const longInitials = (id: string) => (id === 'mina' ? 'MO' : 'PN')
