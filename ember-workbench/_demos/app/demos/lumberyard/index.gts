// The first thing on the Lumberyard site: a page of a plan with comments on its text.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { htmlSafe } from '@ember/template'
import { modifier } from 'ember-modifier'
import type Owner from '@ember/owner'
import { Button } from '@ember-joinery/ember'
import { AvatarStack, LivePresence, Typing } from '@dovetail-ts/ember'
import { PresenceRoom } from '@dovetail-ts/core'
import { JsonAwareness } from '@dovetail-ts/crdt'
import Frame from '../../shared/frame.gts'
import { findAnchor, quoteOf, rangeOf, spanOf, textMap, type Quote } from './anchor.ts'
import { ANSWERS, PAGES, PEOPLE, THREADS, type Comment, type Page, type Thread } from './data.ts'
import './style.css'

const calm = matchMedia('(prefers-reduced-motion: reduce)')
const wait = (ms: number) => new Promise(done => setTimeout(done, calm.matches ? 0 : ms))
const is = (a: unknown, b: unknown) => a === b
const face = (by: Comment['by']) => htmlSafe(`background: ${PEOPLE[by].color}`)
const nameOf = (by: Comment['by']) => PEOPLE[by].name
const firstName = (by: Comment['by']) => (by === 'JG' ? 'You' : nameOf(by).split(' ')[0]!)
const first = (thread: Thread) => thread.comments[0]!
const replies = (thread: Thread) => thread.comments.slice(1)
const now = () => new Date().toTimeString().slice(0, 5)
const state = (by: 'AL' | 'BO', typing: boolean) => ({
  user: { id: by, ...PEOPLE[by] },
  status: 'online',
  typing,
  pointer: null,
})

export default class LumberyardDemo extends Component {
  @tracked page: Page = PAGES[1]!
  @tracked threads: Thread[] = THREADS
  @tracked activeId = 1
  @tracked draft = ''
  /** The text of a new comment, while the person writes it. */
  @tracked newQuote: Quote | null = null
  /** The selected text, and where its button goes. */
  @tracked selection: { quote: Quote; style: ReturnType<typeof htmlSafe> } | null = null
  @tracked showsResolved = false
  awareness = new JsonAwareness('jo')
  presence: LivePresence
  #body: HTMLElement | null = null
  #answers = 0

  constructor(owner: Owner, args: object) {
    super(owner, args)
    Object.assign(owner, { lookup: () => undefined })
    this.awareness.applyRemoteState('ana', state('AL', false))
    this.awareness.applyRemoteState('ben', state('BO', true))
    this.presence = new LivePresence(
      'page:queue',
      new PresenceRoom({
        awareness: this.awareness,
        user: { id: 'JG', ...PEOPLE.JG },
      }),
    )
  }

  get list(): Thread[] {
    return this.threads.filter(
      thread => thread.page === this.page.id && (this.showsResolved || !thread.isResolved),
    )
  }

  get openCount(): number {
    return this.threads.filter(({ page, isResolved }) => page === this.page.id && !isResolved)
      .length
  }

  get resolvedCount(): number {
    return this.threads.filter(({ page, isResolved }) => page === this.page.id && isResolved).length
  }

  get active(): Thread | undefined {
    return this.list.find(thread => thread.id === this.activeId)
  }

  get allOpen(): number {
    return this.threads.filter(thread => !thread.isResolved).length
  }

  get writeLabel(): string {
    if (this.newQuote) return 'Write a comment'
    if (!this.active) return 'Select text to comment'
    const { by } = first(this.active)
    return by === 'JG' ? 'Reply' : `Reply to ${firstName(by)}`
  }

  get cannotSend(): boolean {
    return !this.draft.trim() || !(this.newQuote || this.active)
  }

  /** Paints the text of each thread with the CSS Custom Highlight API, as Lumberyard does. */
  paint = modifier(
    (
      element: HTMLElement,
      [threads, activeId, newQuote]: [Thread[], number, Quote | null, Page],
    ) => {
      this.#body = element
      const highlights = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights
      if (!highlights) return
      const map = textMap(element)
      const find = (quote: Quote) => {
        const place = findAnchor(map.text, quote)
        return place ? rangeOf(map, place) : null
      }
      const put = (name: string, quotes: Quote[]) => {
        const ranges = quotes.map(find).filter(range => range !== null)
        highlights.set(name, new Highlight(...ranges))
      }
      const open = threads.filter(thread => !thread.isResolved)
      const isActive = (thread: Thread) => thread.id === activeId && !newQuote
      put(
        'ly-thread',
        open.filter(thread => !isActive(thread)).map(thread => thread.quote),
      )
      put('ly-active', newQuote ? [newQuote] : open.filter(isActive).map(thread => thread.quote))
    },
  )

  select = (): void => {
    const element = this.#body
    const range = getSelection()?.rangeCount ? getSelection()!.getRangeAt(0) : null
    this.selection = null
    if (!element || !range || range.collapsed || !element.contains(range.startContainer)) return
    const map = textMap(element)
    const span = spanOf(map, range)
    if (span.end - span.start < 3) return
    const box = range.getBoundingClientRect()
    const around = element.getBoundingClientRect()
    const left = Math.max(0, Math.min(box.left - around.left, around.width - 130))
    this.selection = {
      quote: quoteOf(map.text, span),
      style: htmlSafe(`left: ${left}px; top: ${box.bottom - around.top + 6}px`),
    }
  }

  /** A click on a painted text opens its thread. */
  open = (event: MouseEvent): void => {
    const element = this.#body
    if (!element || !getSelection()?.isCollapsed) return
    const map = textMap(element)
    for (const thread of this.list) {
      const place = findAnchor(map.text, thread.quote)
      const boxes = place ? [...(rangeOf(map, place)?.getClientRects() ?? [])] : []
      const { clientX: x, clientY: y } = event
      if (boxes.some(b => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom))
        this.focus(thread)
    }
  }

  focus = (thread: Thread): void => {
    this.activeId = thread.id
    this.newQuote = null
  }

  start = (): void => {
    this.newQuote = this.selection?.quote ?? null
    this.selection = null
    getSelection()?.removeAllRanges()
    document.querySelector<HTMLInputElement>('.ly-write input')?.focus()
  }

  /** The keyboard way to comment: a comment on the title of the page. */
  startOnPage = (): void => {
    if (!this.#body) return
    const { text } = textMap(this.#body)
    this.newQuote = quoteOf(text, { start: 0, end: this.page.title.length })
    document.querySelector<HTMLInputElement>('.ly-write input')?.focus()
  }

  cancel = (): void => {
    this.newQuote = null
  }

  type = (event: Event): void => {
    this.draft = (event.target as HTMLInputElement).value
    this.presence.typing()
  }

  send = (event: Event): void => {
    event.preventDefault()
    if (this.cannotSend) return
    const comment: Comment = { by: 'JG', text: this.draft.trim(), time: now() }
    this.draft = ''
    this.presence.stopTyping()
    let id = this.active?.id ?? 0
    if (this.newQuote) {
      id = Math.max(...this.threads.map(thread => thread.id)) + 1
      const thread = {
        id,
        page: this.page.id,
        quote: this.newQuote,
        comments: [comment],
        isResolved: false,
      }
      this.threads = [...this.threads, thread]
      this.newQuote = null
      this.activeId = id
    } else this.#add(id, comment)
    void this.#answer(id)
  }

  #add(id: number, comment: Comment): void {
    this.threads = this.threads.map(thread =>
      thread.id === id ? { ...thread, comments: [...thread.comments, comment] } : thread,
    )
  }

  /** Ben answers. His states come from a script, as they come from a server in the app. */
  async #answer(id: number): Promise<void> {
    await wait(700)
    if (this.isDestroying) return
    this.awareness.applyRemoteState('ben', state('BO', true))
    await wait(1800)
    if (this.isDestroying) return
    this.#add(id, { by: 'BO', text: ANSWERS[this.#answers++ % ANSWERS.length]!, time: now() })
    this.awareness.applyRemoteState('ben', state('BO', false))
  }

  resolve = (thread: Thread): void => {
    this.threads = this.threads.map(other =>
      other.id === thread.id ? { ...other, isResolved: !other.isResolved } : other,
    )
    this.activeId = this.list.find(other => !other.isResolved)?.id ?? 0
  }

  toggleResolved = (): void => {
    this.showsResolved = !this.showsResolved
  }

  choose = (page: Page): void => {
    this.page = page
    this.selection = this.newQuote = null
    this.activeId = this.list[0]?.id ?? 0
  }

  willDestroy(): void {
    super.willDestroy()
    this.presence.destroy()
  }

  <template>
    <Frame @a="#a26f3c" @at="#ccb094" @label="A page of a plan, with comments" class="ly">
      <nav class="f0 ly-side" aria-label="Lumberyard">
        <p class="q ly-brand">Lumberyard</p>
        <dl>
          <div><dt>Pages</dt><dd class="m num">{{PAGES.length}}</dd></div>
          <div><dt>Comments</dt><dd class="m num">{{this.allOpen}}</dd></div>
        </dl>
        <p class="q ly-group">Order desk</p>
        <div class="ly-pages">
          {{#each PAGES as |page|}}
            <button
              type="button"
              aria-current={{if (is page this.page) "page"}}
              {{on "click" (fn this.choose page)}}
            ><span class="mo m">{{page.kind}}</span><span>{{page.name}}</span></button>
          {{/each}}
        </div>
        <p class="m ly-sim">Ana and Ben are simulated.</p>
      </nav>
      <article class="ly-page">
        <div class="r sb lb ly-bar">
          <h2>{{this.page.title}}</h2>
          <span class="r"><span class="m">{{this.page.kind}}</span><span
              class="m"
            >{{this.page.state}}</span>
            <Button @size="sm" @variant="outline" {{on "click" this.startOnPage}}>Comment on the
              page</Button></span>
        </div>
        {{! template-lint-disable no-invalid-interactive }}
        <div
          class="ly-body"
          {{on "pointerup" this.select}}
          {{on "keyup" this.select}}
          {{on "click" this.open}}
        >
          <div class="ly-text">
            {{#each (this.pages) key="id" as |page|}}
              <div {{this.paint this.list this.activeId this.newQuote page}}>
                <h1>{{page.title}}</h1>
                <p class="m ly-source">{{page.source}}</p>
                {{#each page.paragraphs as |text|}}<p>{{text}}</p>{{/each}}
                <div class="cd ly-decision"><b class="q">Decision</b><br />{{page.decision}}</div>
              </div>
            {{/each}}
            {{#if this.selection}}
              <Button
                class="ly-add"
                @size="sm"
                style={{this.selection.style}}
                {{on "click" this.start}}
              >Add comment</Button>
            {{/if}}
          </div>
          <p class="m ly-tip">Select some text to comment on it.</p>
        </div>
      </article>
      <aside class="ll f0 ly-margin" aria-label="Comments">
        <div class="r sb ly-head">
          <h2>Comments <span class="m">{{this.openCount}} open</span></h2>
          <AvatarStack @presence={{this.presence}} @includeSelf={{false}} />
        </div>
        <div class="ly-threads">
          {{#each this.list key="id" as |thread|}}
            <section
              class="cd ly-thread"
              data-active={{if (is thread.id this.activeId) "true"}}
              data-resolved={{if thread.isResolved "true"}}
            >
              {{#let (first thread) as |comment|}}
                <button type="button" class="ly-open" {{on "click" (fn this.focus thread)}}>
                  <span class="r">
                    <span
                      class="ly-face"
                      style={{face comment.by}}
                      aria-hidden="true"
                    >{{comment.by}}</span>
                    <b class="q">{{nameOf comment.by}}</b>
                    <span class="m ly-time">{{comment.time}}</span>
                  </span>
                  <span class="ly-say">{{comment.text}}</span>
                </button>
              {{/let}}
              {{#each (replies thread) as |reply|}}
                <p class="s ly-reply"><b class="q">{{firstName reply.by}}</b> {{reply.text}}</p>
              {{/each}}
              {{#if (is thread.id this.activeId)}}
                <Button
                  @size="xs"
                  @variant="ghost"
                  class="ly-resolve"
                  {{on "click" (fn this.resolve thread)}}
                >{{if thread.isResolved "Open again" "Resolve"}}</Button>
              {{/if}}
            </section>
          {{else}}
            <p class="m">No open comment on this page.</p>
          {{/each}}
          {{#if this.newQuote}}
            <p class="ly-quote">“{{this.newQuote.exact}}”
              <Button @size="xs" @variant="ghost" {{on "click" this.cancel}}>Cancel</Button></p>
          {{/if}}
          <form class="in ly-write" {{on "submit" this.send}}>
            <input
              type="text"
              autocomplete="off"
              aria-label={{this.writeLabel}}
              placeholder={{this.writeLabel}}
              value={{this.draft}}
              {{on "input" this.type}}
            />
            {{#if this.draft}}
              <Button type="submit" @size="sm" disabled={{this.cannotSend}}>Send</Button>
            {{/if}}
          </form>
          <Typing class="ly-typing" @presence={{this.presence}} />
          {{#if this.resolvedCount}}
            <Button @size="xs" @variant="ghost" {{on "click" this.toggleResolved}}>{{if
                this.showsResolved
                "Hide"
                "Show"
              }}
              {{this.resolvedCount}}
              resolved</Button>
          {{/if}}
        </div>
      </aside>
    </Frame>
  </template>

  /** One item, so that a new page gets new elements and a new anchor map. */
  pages = (): Page[] => [this.page]
}
