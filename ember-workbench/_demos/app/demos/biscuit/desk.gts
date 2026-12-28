import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import type { Approval, Connection, ConnectionStatus, Link, StoredRecord } from '@biscuit-ts/core'
import { BiscuitConnect } from '@biscuit-ts/ember'
import '@biscuit-ts/ember/styles/biscuit.css'
import { Button, Dialog, Input } from '@ember-joinery/ember'
import Frame from '../../shared/frame.gts'
import { PULL, type Backend } from './lib/backend.ts'
import SignIn from './lib/sign-in.gts'
import './style.css'

export interface DeskBackend extends Backend {
  pull: StoredRecord
  message: StoredRecord
  approval: Approval
}

const STATUS: Partial<Record<ConnectionStatus, [text: string, tone: string]>> = {
  live: ['Connected', 'ok'],
  backfill: ['Syncing', 'wa'],
  'needs-reauth': ['Needs a new sign-in', 'no'],
}
/** What the mirror holds, as the first screen shows it. The numbers are samples. */
const COUNTS: Record<string, string> = {
  github: '214 pull requests',
  slack: '38 channels',
  linear: '1,204 of 2,960',
}
const OUTCOME: Partial<Record<Approval['state'], [text: string, tone: string]>> = {
  approved: ['posted', 'ok'],
  rejected: ['rejected', 'no'],
  failed: ['failed', 'no'],
}

/** The text of a message in three parts: before the address of the pull request, it, and after. */
function parts(text: string): [string, string, string] {
  const match = /(?:https:\/\/github\.com\/)?(acme\/app(?:\/pull\/|#)42)/.exec(text)
  if (!match) return [text, '', '']
  return [text.slice(0, match.index), match[1]!, text.slice(match.index + match[0].length)]
}

export default class Desk extends Component<{ Args: { backend: DeskBackend } }> {
  @tracked approval: Approval = this.args.backend.approval
  @tracked message: StoredRecord = this.args.backend.message
  @tracked links: readonly Link[] = [
    { from: this.message, to: PULL, relation: 'mentions', source: 'url' },
  ]
  @tracked busy = false
  @tracked signIn: { connector: string; kind: 'user' | 'install' } | undefined
  @tracked isConnecting = false

  get service() {
    return this.args.backend.service
  }

  get connections() {
    const names = this.service.connectorList.value ?? []
    const all = this.service.connectionList.value ?? []
    return names.map(({ id, name }) => {
      const own = all.filter(({ connector }) => connector === id)
      const connection: Connection | undefined =
        own.find(({ status }) => status === 'needs-reauth') ?? own[0]
      const [text, tone] = (connection && STATUS[connection.status]) ?? ['Not connected', 'm']
      const count = own.length > 1 ? `${own.length} accounts` : (COUNTS[id] ?? '')
      return {
        id,
        name,
        letter: name[0],
        text,
        tone,
        count: connection?.status === 'needs-reauth' || !connection ? '' : count,
        needsSignIn: connection?.status === 'needs-reauth',
      }
    })
  }

  get pull() {
    const { id, title, shared } = this.args.backend.pull
    const item = shared?.type === 'work-item' ? shared : undefined
    const [repo, number] = id.split('#')
    return { title: `#${number} ${item?.title ?? title ?? ''}`, repo }
  }

  get text(): [string, string, string] {
    const { shared, text } = this.message
    return parts(shared?.type === 'message' ? shared.body : (text ?? ''))
  }

  get relation(): string {
    const relation = this.links[0]?.relation ?? 'mentions'
    return this.links.length > 1 ? `${relation} · ${this.links.length}` : relation
  }

  get isPending(): boolean {
    return this.approval.state === 'pending'
  }

  get input(): string {
    return (this.approval.input as { text: string }).text
  }

  get outcome(): [text: string, tone: string] {
    return OUTCOME[this.approval.state] ?? ['waits for you', 'wa']
  }

  /** Reads the newest message that mentions the pull request, and the links, from the mirror. */
  #reload = async (): Promise<void> => {
    const { client } = this.service
    this.links = await client.records.links(PULL)
    const { records } = await client.query({
      connectors: ['slack'],
      type: 'message',
      order: 'updated-desc',
    })
    const linked = this.links.map(({ from, to }) => (from.connector === 'slack' ? from.id : to.id))
    this.message = records.find(({ id }) => linked.includes(id)) ?? this.message
  }

  #busy = async (work: () => Promise<void>): Promise<void> => {
    if (this.busy) return
    this.busy = true
    try {
      await work()
    } finally {
      this.busy = false
    }
  }

  approve = (): Promise<void> =>
    this.#busy(async () => {
      this.approval = await this.service.approve(this.approval.id)
      await this.#reload()
    })

  reject = (): Promise<void> =>
    this.#busy(async () => {
      this.approval = await this.service.reject(this.approval.id)
    })

  ask = (event: SubmitEvent): Promise<void> => {
    event.preventDefault()
    const data = new FormData(event.target as HTMLFormElement)
    const text = String(data.get('text') ?? '').trim()
    return this.#busy(async () => {
      if (text) this.approval = await this.args.backend.ask(text)
    })
  }

  openSignIn = (connector: string): void => {
    this.signIn = { connector, kind: 'install' }
  }

  setConnecting = (open: boolean): void => {
    this.isConnecting = open
  }

  /** `<BiscuitConnect>` gives the address of the sign-in page. The demo shows a page of its own. */
  navigate = (url: string): void => {
    this.isConnecting = false
    const [connector, kind] = new URL(url).pathname.split('/').slice(-2)
    this.signIn = { connector: connector!, kind: kind === 'install' ? 'install' : 'user' }
  }

  closeSignIn = (): void => {
    this.signIn = undefined
  }

  allow = async (): Promise<void> => {
    const { signIn } = this
    this.signIn = undefined
    if (signIn) await this.args.backend.signIn(signIn.connector, signIn.kind)
  }

  <template>
    <Frame @a="#8f3fd4" @at="#c195e7" @label="An app with Biscuit" class="bt">
      <section class="lr bt-side" aria-label="Connections">
        <div class="r sb lb bt-bar">
          <h4>Connections</h4>
          <Dialog @open={{this.isConnecting}} @onOpenChange={{this.setConnecting}} as |dialog|>
            <Button {{dialog.trigger}}>Connect</Button>
            <dialog.Content class="bt-connect">
              <dialog.Header>
                <dialog.Title>Connect a service</dialog.Title>
                <dialog.Description>
                  The services are fake and nothing leaves the page. Do not paste a real token: any
                  text works.
                </dialog.Description>
              </dialog.Header>
              <BiscuitConnect @navigate={{this.navigate}} />
            </dialog.Content>
          </Dialog>
        </div>
        <ul>
          {{#each this.connections key="id" as |row|}}
            <li class="r lt bt-row">
              <span class="f3 q bt-letter" aria-hidden="true">{{row.letter}}</span>
              <span class="bt-who">
                <b class="q">{{row.name}}</b>
                {{#if row.needsSignIn}}
                  <button type="button" class="r no" {{on "click" (fn this.openSignIn row.id)}}>
                    <span class="d"></span>{{row.text}}
                  </button>
                {{else}}
                  <span class="r {{row.tone}}"><span class="d"></span>{{row.text}}</span>
                {{/if}}
              </span>
              <span class="m num bt-count">{{row.count}}</span>
            </li>
          {{/each}}
        </ul>
        <div class="lt bt-note">
          <p class="s">
            The mirror runs in your own Postgres. No token reaches the browser, a log or a tool
            result.
          </p>
          <p class="m bt-label">
            Here it runs in this page, with fake services and sample numbers.
          </p>
        </div>
      </section>
      <section class="dots f0 bt-main" aria-label="Linked records">
        <div class="bt-canvas">
          <svg class="a" width="660" height="600" aria-hidden="true">
            <path
              d="M178 178C178 232 420 190 420 246"
              fill="none"
              stroke="var(--a)"
              stroke-width="2.5"
            />
          </svg>
          <article class="bx bt-pull">
            <p class="m">GitHub pull request</p>
            <b class="q">{{this.pull.title}}</b>
            <p class="mo m">{{this.pull.repo}}</p>
            <p class="r ok bt-open"><span class="d"></span>Open</p>
          </article>
          <article class="bx bt-message">
            <p class="m">Slack message in #releases</p>
            {{#let this.text as |text|}}
              <p class="bt-text">{{get0 text}}<span class="ac">{{get1 text}}</span>{{get2 text}}</p>
            {{/let}}
          </article>
          <span class="bx mo ac bt-relation">{{this.relation}}</span>
          <article class="bx bt-approval" data-state={{this.approval.state}}>
            <div class="r sb">
              <b class="q">release-bot wants to post in #releases</b>
              <span class={{get1 this.outcome}} role="status">{{get0 this.outcome}}</span>
            </div>
            {{#if this.isPending}}
              <p class="cd">{{this.input}}</p>
              <div class="r sb">
                <span class="r bt-actions">
                  <Button disabled={{this.busy}} {{on "click" this.approve}}>Approve</Button>
                  <Button
                    @variant="outline"
                    disabled={{this.busy}}
                    {{on "click" this.reject}}
                  >Reject</Button>
                </span>
                <span class="mo m">slack_chat_postMessage</span>
              </div>
            {{else}}
              <p class="cd">{{this.input}}</p>
              <form class="r bt-actions" {{on "submit" this.ask}}>
                <Input
                  name="text"
                  aria-label="The next message of release-bot"
                  value="acme/app#42 is live."
                />
                <Button type="submit" @variant="outline" disabled={{this.busy}}>Ask again</Button>
              </form>
            {{/if}}
          </article>
        </div>
      </section>
      <SignIn
        @connector={{this.signIn.connector}}
        @onAllow={{this.allow}}
        @onClose={{this.closeSignIn}}
      />
    </Frame>
  </template>
}

const get0 = (list: readonly string[]): string => list[0] ?? ''
const get1 = (list: readonly string[]): string => list[1] ?? ''
const get2 = (list: readonly string[]): string => list[2] ?? ''
