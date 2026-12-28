// The first thing on the Inlay site: a meeting next to its documents. The person of the demo is Jo
// Gray. Mina and Priya are simulated in the page: they have their own copies of each document.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { registerDestructor } from '@ember/destroyable'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import type Owner from '@ember/owner'
import {
  Button,
  DropdownMenu,
  Icon,
  Popover,
  Tabs,
  ToggleGroup,
  type IconNode,
} from '@ember-joinery/ember'
import type { DocHandle } from '@dovetail-ts/crdt'
import type { Kind, MeetingDocument } from '@inlay-ts/core'
import MeetingPanel, { type MeetingPanelTab } from '@inlay-ts/ember/components/inlay/meeting-panel'
import { modifier } from 'ember-modifier'
import Frame from '../../shared/frame.gts'
import { showInMeeting } from './office/app-window.gts'
import {
  CAMERA,
  CAMERA_OFF,
  HAND,
  KIND_ICONS,
  LEAVE,
  MIC,
  MIC_OFF,
  PANEL,
  PRESENT,
} from './meeting/icons.ts'
import Plan from './meeting/plan.gts'
import { JO, MeetingRoom, type OpenDocument } from './meeting/room.ts'
import type * as Samples from './meeting/samples.ts'
import Tile, { type TilePerson } from './meeting/tile.gts'
import './meeting/style.css'

const MINA: TilePerson = {
  id: 'mina',
  name: 'Mina Okafor',
  room: '#5d3526',
  skin: '#d9a184',
  speaks: true,
}
const PRIYA: TilePerson = { id: 'priya', name: 'Priya Nair', room: '#1f4b41', skin: '#b98c6a' }
const GUESTS: TilePerson[] = [
  { id: 'tove', name: 'Tove Lindqvist', room: '#3a3260', skin: '#e0b295' },
  { id: 'devon', name: 'Devon Marsh', room: '#2b3f5c', skin: '#a77b5c' },
]
const VIEWS = [
  { id: 'grid', label: 'Grid' },
  { id: 'stage', label: 'Stage' },
  { id: 'workspace', label: 'Workspace' },
]
const PANEL_TABS: readonly MeetingPanelTab[] = ['chat', 'hands', 'agenda', 'documents']
const TEXTS = {
  documents: 'Docs',
  writeMessage: 'Message',
  panel: 'Meeting panel',
  ownMessageName: 'You',
}

/** A tab of the workspace. The document of a tab loads with its editor, when a person opens it. */
interface Tab {
  id: string
  kind: Kind
  title: string
  document?: OpenDocument
}
const TABS: Tab[] = [
  { id: 'plan', kind: 'text', title: 'Cutting plan' },
  { id: 'costs', kind: 'sheet', title: 'Costs' },
  { id: 'review', kind: 'slides', title: 'Client review' },
  { id: 'sprint', kind: 'board', title: 'Sprint' },
]
const NEW: { kind: Kind; title: string }[] = [
  { kind: 'text', title: 'Notes' },
  { kind: 'whiteboard', title: 'Whiteboard' },
]

const is = (a: unknown, b: unknown) => a === b
const iconOf = (kind: string): IconNode => KIND_ICONS[kind] ?? KIND_ICONS['text']!
const pressed = (on: boolean) => (on ? 'true' : 'false')

export default class InlayDemo extends Component {
  readonly narrow = matchMedia('(width <= 760px)').matches
  readonly room = new MeetingRoom()
  readonly meeting = this.room.meeting
  @tracked tabs = TABS
  @tracked open = 'plan'
  @tracked samples: typeof Samples | null = null
  @tracked view = 'workspace'
  @tracked panel = !this.narrow
  @tracked microphone = true
  @tracked camera = false
  @tracked left = false
  @tracked guests: TilePerson[] = []
  /** The person who gets the ring of an invitation now. */
  @tracked asked: string | null = null
  @tracked private changes = 0

  constructor(owner: Owner, args: object) {
    super(owner, args)
    showInMeeting(this.room.plan)
    for (const { id, kind, title } of TABS) this.meeting.openDocument({ id, doc: id, kind, title })
    const stop = this.meeting.onChange(() => this.changes++)
    registerDestructor(this, () => {
      stop()
      this.room.stop()
    })
  }

  get you(): TilePerson {
    return {
      id: 'jo',
      name: 'Jo Gray (you)',
      room: '#33366b',
      skin: '#d7a98c',
      muted: !this.microphone,
    }
  }

  /** The tiles beside the documents: the other people, and you when your camera is on. */
  get tiles(): TilePerson[] {
    return [MINA, PRIYA, ...this.guests, ...(this.camera ? [this.you] : [])]
  }

  get everyone(): TilePerson[] {
    return [MINA, PRIYA, ...this.guests, this.you]
  }

  get invitable(): TilePerson[] {
    return GUESTS.filter(guest => !this.guests.includes(guest))
  }

  get count(): string {
    return `${3 + this.guests.length} people`
  }

  get tab(): Tab {
    return this.tabs.find(tab => tab.id === this.open) ?? TABS[0]!
  }

  get handle(): DocHandle | undefined {
    return this.tab.document?.handle
  }

  get hand(): boolean {
    void this.changes
    return this.meeting.hasHand(JO.id)
  }

  /** The title of the document that the person presents, or nothing. */
  get presented(): string | undefined {
    void this.changes
    const shown = this.meeting.presentation()
    return shown?.user === JO.id
      ? this.tabs.find(tab => tab.id === shown.document)?.title
      : undefined
  }

  get wide(): boolean {
    return this.view !== 'workspace'
  }

  #samples = (): Promise<typeof Samples> => import('./meeting/samples.ts')

  /** The pointer on a tab: the editors start to load. */
  warm = () => void this.#samples()

  choose = async (id: string): Promise<void> => {
    this.open = id
    this.view = 'workspace'
    const tab = this.tabs.find(one => one.id === id)
    if (!tab || tab.id === 'plan' || tab.document) return
    const samples = await this.#samples()
    if (this.isDestroying) return
    this.samples = samples
    const document = this.room.open(
      tab.id,
      tab.kind,
      tab.title,
      samples.seedOf(tab.id.split('-')[0]!),
    )
    showInMeeting(document.handle)
    this.tabs = this.tabs.map(one => (one.id === id ? { ...one, document } : one))
  }

  add = (kind: Kind, title: string) => {
    const id = `${kind}-${this.tabs.length}`
    this.tabs = [...this.tabs, { id, kind, title }]
    this.meeting.openDocument({ id, doc: id, kind, title })
    void this.choose(id)
  }

  openDocument = (document: MeetingDocument) => void this.choose(document.id)

  setView = (view: string) => (this.view = view || this.view)
  toggleMicrophone = () => (this.microphone = !this.microphone)
  toggleCamera = () => (this.camera = !this.camera)
  togglePanel = () => (this.panel = !this.panel)

  toggleHand = () => {
    if (this.hand) this.meeting.lowerHand(JO.id)
    else this.meeting.raiseHand({ user: JO.id, name: JO.name, at: Date.now() })
  }

  togglePresent = () => {
    if (this.presented) this.meeting.stopPresenting(JO.id)
    else this.meeting.present({ user: JO.id, name: JO.name, document: this.open, at: Date.now() })
  }

  invite = (guest: TilePerson) => {
    if (this.asked) return
    this.asked = guest.id
    setTimeout(() => {
      if (this.isDestroying) return
      this.asked = null
      this.guests = [...this.guests, guest]
    }, 1200)
  }

  toggleLeft = () => (this.left = !this.left)

  use = () => void this.room.join()

  /** The published panel has no time on a message. This puts the time of each one after its name. */
  times = modifier((panel: HTMLElement, _: [number]) => {
    let count = 0
    const write = () => {
      const messages = this.meeting.messages()
      const names = panel.querySelectorAll<HTMLElement>('[data-test-inlay-meeting-chat-name]')
      names.forEach((name, index) => {
        const at = messages[index]?.at
        if (at === undefined) return
        name.dataset['at'] = new Date(at).toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
        })
      })
      // A new message comes into view.
      if (names.length > count) {
        const log = panel.querySelector('[role="log"]')
        log?.scrollTo({ top: log.scrollHeight })
      }
      count = names.length
    }
    write()
    const seen = new MutationObserver(write)
    seen.observe(panel, { childList: true, subtree: true })
    return () => seen.disconnect()
  })

  <template>
    <Frame
      @a="#12a877"
      @at="#7dcfb4"
      @label="A meeting next to its documents"
      class="mt"
      data-panel={{if this.panel "open" "closed"}}
      data-view={{this.view}}
    >
      <header class="r sb lb mt-head">
        <span class="r mt-title"><b class="q">Order 1042</b><span class="m">{{this.count}}</span>
          <span class="m mt-note-top">Mina and Priya are simulated in this page</span></span>
        <span class="r mt-views">
          <ToggleGroup
            @type="single"
            @size="sm"
            @value={{this.view}}
            @onValueChange={{this.setView}}
            aria-label="View of the meeting"
            class="f0 mt-switch"
            as |g|
          >
            {{#each VIEWS as |view|}}<g.Item @value={{view.id}}>{{view.label}}</g.Item>{{/each}}
          </ToggleGroup>
          <Popover as |pop|>
            <Button @size="sm" @variant="outline" class="mt-invite" {{pop.trigger}}>Invite</Button>
            <pop.Content @align="end" class="mt-guests">
              <pop.Header>
                <pop.Title>Invite a person</pop.Title>
                <pop.Description>A simulated person joins the call in this page.</pop.Description>
              </pop.Header>
              {{#each this.invitable as |guest|}}
                <div class="r sb">
                  {{guest.name}}
                  <Button
                    @size="xs"
                    @variant="outline"
                    disabled={{if this.asked true false}}
                    aria-label="Invite {{guest.name}}"
                    {{on "click" (fn this.invite guest)}}
                  >{{if (is this.asked guest.id) "Calling…" "Invite"}}</Button>
                </div>
              {{else}}
                <p class="m">All the people of the shop are here.</p>
              {{/each}}
            </pop.Content>
          </Popover>
        </span>
      </header>

      {{#if this.left}}
        <section class="mt-left">
          <p class="q">You left the meeting</p>
          <p class="s">The documents stay. Mina and Priya are still in the call.</p>
          <Button @size="sm" {{on "click" this.toggleLeft}}>Join again</Button>
        </section>
      {{else}}
        <div class="lr f0 mt-rail" role="toolbar" aria-label="Call">
          <Button @variant="ghost" {{on "click" this.toggleMicrophone}}>
            <Icon @icon={{if this.microphone MIC MIC_OFF}} @size={{17}} />{{if
              this.microphone
              "Mute"
              "Unmute"
            }}
          </Button>
          <Button
            @variant="ghost"
            aria-pressed={{pressed this.camera}}
            {{on "click" this.toggleCamera}}
          >
            <Icon @icon={{if this.camera CAMERA_OFF CAMERA}} @size={{17}} />Camera
          </Button>
          <Button
            @variant="ghost"
            aria-pressed={{if this.presented "true" "false"}}
            {{on "click" this.togglePresent}}
          ><Icon @icon={{PRESENT}} @size={{17}} />Present</Button>
          <Button
            @variant="ghost"
            aria-pressed={{pressed this.hand}}
            {{on "click" this.toggleHand}}
          >
            <Icon @icon={{HAND}} @size={{17}} />Hand
          </Button>
          <Button
            @variant="ghost"
            aria-pressed={{pressed this.panel}}
            {{on "click" this.togglePanel}}
          >
            <Icon @icon={{PANEL}} @size={{17}} />Panel
          </Button>
          <Button @variant="ghost" class="no mt-leave" {{on "click" this.toggleLeft}}>
            <Icon @icon={{LEAVE}} @size={{17}} />Leave
          </Button>
        </div>

        <section class="mt-main" aria-label="Documents" hidden={{this.wide}}>
          <Tabs @value={{this.open}} @onValueChange={{this.choose}} class="mt-tabs" as |t|>
            <div class="r lb f0 mt-strip">
              <t.List @variant="line" aria-label="Documents of the meeting">
                {{#each this.tabs key="id" as |tab|}}
                  <t.Trigger @value={{tab.id}} {{on "pointerenter" this.warm}}>
                    <Icon @icon={{iconOf tab.kind}} @size={{15}} />{{tab.title}}
                  </t.Trigger>
                {{/each}}
              </t.List>
              <DropdownMenu as |menu|>
                <Button
                  @variant="ghost"
                  @size="icon-sm"
                  aria-label="Open a new document"
                  class="s mt-new"
                  {{menu.trigger}}
                >+</Button>
                <menu.Content @align="end">
                  {{#each NEW as |item|}}
                    <menu.Item @onSelect={{fn this.add item.kind item.title}}>
                      <Icon @icon={{iconOf item.kind}} @size={{15}} />{{item.title}}
                    </menu.Item>
                  {{/each}}
                </menu.Content>
              </DropdownMenu>
            </div>
            {{#if this.presented}}
              <p class="r mt-presented" role="status">
                <i class="d ok"></i>You present
                {{this.presented}}. Mina and Priya see it.
              </p>
            {{/if}}
            <div class="mt-doc demo-room" role="tabpanel" aria-label={{this.tab.title}}>
              {{#if (is this.open "plan")}}
                <Plan @handle={{this.room.plan}} @onUse={{this.use}} />
              {{else}}
                {{#each (panesOf this.tab) key="id" as |document|}}
                  {{#if this.samples}}
                    {{#if (is document.kind "sheet")}}
                      <this.samples.SheetPane
                        @handle={{document.handle}}
                        @label={{document.title}}
                        @values={{this.samples.costValues}}
                      />
                    {{else if (is document.kind "slides")}}
                      <this.samples.SlidesPane
                        @handle={{document.handle}}
                        @name={{document.title}}
                      />
                    {{else if (is document.kind "board")}}
                      <this.samples.BoardAppPane
                        @handle={{document.handle}}
                        @name={{document.title}}
                      />
                    {{else if (is document.kind "whiteboard")}}
                      <this.samples.WhiteboardPane
                        @handle={{document.handle}}
                        @label={{document.title}}
                      />
                    {{else}}
                      <this.samples.DocsPane @handle={{document.handle}} @name={{document.title}} />
                    {{/if}}
                  {{/if}}
                {{else}}
                  <p class="m mt-wait" role="status">{{this.tab.title}} opens…</p>
                {{/each}}
              {{/if}}
            </div>
          </Tabs>
        </section>

        {{#if this.wide}}
          <section
            class="mt-call"
            aria-label="People in the call"
            data-count={{this.everyone.length}}
          >
            {{#each this.everyone key="id" as |person|}}<Tile @person={{person}} />{{/each}}
          </section>
        {{/if}}

        <aside class="ll mt-side" aria-label="People and panel">
          {{#unless this.wide}}
            <div class="mt-tiles">
              {{#each this.tiles key="id" as |person|}}<Tile @person={{person}} />{{/each}}
            </div>
          {{/unless}}
          {{#if this.panel}}
            <MeetingPanel
              class="mt-panel"
              @meeting={{this.meeting}}
              @user="jo"
              @name="Jo Gray"
              @tabs={{PANEL_TABS}}
              @texts={{TEXTS}}
              @onOpenDocument={{this.openDocument}}
              {{this.times this.changes}}
            />
          {{/if}}
        </aside>
      {{/if}}
    </Frame>
  </template>
}

/** The document of a tab as a list of zero or one item: a different tab makes a new pane. */
const panesOf = (tab: Tab): OpenDocument[] => (tab.document ? [tab.document] : [])
