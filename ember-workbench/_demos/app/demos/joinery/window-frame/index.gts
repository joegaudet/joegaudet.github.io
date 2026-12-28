// The window-frame-demo example of the guide, as in the picture: a small mail app. Its messages are
// examples.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import {
  Button,
  Icon,
  StatusBar,
  TitleBar,
  Toolbar,
  WindowFrame,
  toast,
} from '@ember-joinery/ember'
import { Archive, ChevronLeft, Reply } from '../_kit/icons.ts'
import Stage from '../_kit/stage.gts'
import './style.css'

type Box = 'Inbox' | 'Drafts' | 'Sent'
interface Mail {
  id: number
  box: Box
  title: string
  text: string
}

const BOXES: Box[] = ['Inbox', 'Drafts', 'Sent']
const MAILS: Mail[] = [
  {
    id: 1,
    box: 'Inbox',
    title: 'Welcome to Joinery',
    text: 'The body scrolls. The bars and the sidebar stay.',
  },
  { id: 2, box: 'Inbox', title: 'Oak for order 1042', text: 'The boards are at the shop.' },
  { id: 3, box: 'Inbox', title: 'Friday pickup', text: 'The van is at the door at ten.' },
  { id: 4, box: 'Drafts', title: 'A price for the bench', text: 'Hello, the bench is $640.' },
  { id: 5, box: 'Sent', title: 'The shelf is on its way', text: 'It is with you on Tuesday.' },
]

export default class WindowFrameDemo extends Component {
  @tracked mails = MAILS
  @tracked box: Box = 'Inbox'
  /** The message on the screen, or none: then the screen has the list. */
  @tracked openId: number | undefined = 1

  get list(): Mail[] {
    return this.mails.filter(mail => mail.box === this.box)
  }
  get mail(): Mail | undefined {
    return this.list.find(mail => mail.id === this.openId)
  }
  get count(): string {
    const { length } = this.list
    return length === 1 ? '1 message' : `${length} messages`
  }

  variant = (box: Box) => (box === this.box ? 'secondary' : 'ghost')
  current = (box: Box) => (box === this.box ? 'page' : undefined)
  showBox = (box: Box) => {
    this.box = box
    this.openId = undefined
  }
  openMail = (mail: Mail) => (this.openId = mail.id)
  back = () => (this.openId = undefined)

  archive = () => {
    const { mail, mails } = this
    if (!mail) return
    this.mails = mails.filter(({ id }) => id !== mail.id)
    this.openId = undefined
    toast(`“${mail.title}” archived`, {
      action: { label: 'Undo', onClick: () => (this.mails = mails) },
    })
  }

  reply = () => {
    const { mail } = this
    if (!mail) return
    const id = Math.max(...this.mails.map(other => other.id)) + 1
    const draft: Mail = { id, box: 'Drafts', title: `Re: ${mail.title}`, text: 'Thank you.' }
    this.mails = [...this.mails, draft]
    this.box = 'Drafts'
    this.openId = id
  }

  <template>
    <Stage>
      <WindowFrame
        @titleId="window-frame-demo-title"
        @fullHeightSidebar={{true}}
        class="h-96 max-w-2xl jp-window"
        as |frame|
      >
        <frame.Sidebar class="w-48">
          <TitleBar @variant="unified-compact" @scrollEdge="none" @inactive={{false}} as |bar|>
            <bar.TrafficLights />
          </TitleBar>
          <nav aria-label="Mailboxes" class="flex flex-col gap-1 p-2">
            {{#each BOXES as |box|}}
              <Button
                @variant={{this.variant box}}
                @size="sm"
                class="justify-start"
                aria-current={{this.current box}}
                {{on "click" (fn this.showBox box)}}
              >{{box}}</Button>
            {{/each}}
          </nav>
        </frame.Sidebar>
        <frame.TitleBar>
          <TitleBar @variant="unified-compact" @inactive={{false}} as |bar|>
            <bar.Title id="window-frame-demo-title" @as="h2">{{this.box}}</bar.Title>
            <bar.Trailing>
              <Toolbar @size="sm" aria-label="Message" as |t|>
                <Button
                  @variant="ghost"
                  @size="icon-sm"
                  aria-label="Reply"
                  disabled={{if this.mail false true}}
                  {{t.item}}
                  {{on "click" this.reply}}
                >
                  <Icon @icon={{Reply}} />
                </Button>
                <Button
                  @variant="ghost"
                  @size="icon-sm"
                  aria-label="Archive"
                  disabled={{if this.mail false true}}
                  {{t.item}}
                  {{on "click" this.archive}}
                >
                  <Icon @icon={{Archive}} />
                </Button>
              </Toolbar>
            </bar.Trailing>
          </TitleBar>
        </frame.TitleBar>
        {{#if this.mail}}
          <frame.Body class="p-4 text-sm">
            <p class="font-medium">{{this.mail.title}}</p>
            <p class="text-muted-foreground">{{this.mail.text}}</p>
            <Button @variant="outline" @size="sm" class="jp-more" {{on "click" this.back}}>
              <Icon @icon={{ChevronLeft}} data-icon="inline-start" />
              All messages
            </Button>
          </frame.Body>
        {{else}}
          <frame.Body class="text-sm">
            {{#each this.list key="id" as |mail|}}
              <button type="button" class="jp-row" {{on "click" (fn this.openMail mail)}}>
                {{mail.title}}<small>{{mail.text}}</small>
              </button>
            {{else}}
              <p class="p-4 text-muted-foreground">No messages.</p>
            {{/each}}
          </frame.Body>
        {{/if}}
        <frame.StatusBar>
          <StatusBar as |bar|>
            <bar.Leading><bar.Item>{{this.count}}</bar.Item></bar.Leading>
            <bar.Trailing><bar.Item>Updated now</bar.Item></bar.Trailing>
          </StatusBar>
        </frame.StatusBar>
      </WindowFrame>
    </Stage>
  </template>
}
