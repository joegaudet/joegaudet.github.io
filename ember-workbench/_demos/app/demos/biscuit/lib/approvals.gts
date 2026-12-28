// A write of the agent that waits for a person, and the channel after the write ran. The first two
// screens of it are the two last pictures of the landing page.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import type { Approval } from '@biscuit-ts/core'
import { BiscuitRecord, query } from '@biscuit-ts/ember'
import Ask from './ask.gts'
import type { Backend } from './backend.ts'
import { Card, specOf } from './card.gts'
import Shell, { type NavItem } from './shell.gts'

export interface WriteBackend extends Backend {
  approval: Approval
}

/** Asks for the write. With `isApproved`, a person already approved it. */
export async function prepareWrite(backend: Backend, isApproved: boolean): Promise<WriteBackend> {
  const { service } = backend
  const approval = await backend.ask('I can review acme/app#42 today.')
  await Promise.all([service.connectionList.reload(), service.loadActionMeta(approval.action)])
  return { ...backend, approval: isApproved ? await service.approve(approval.id) : approval }
}

/** The messages of the channel. Each new one of this component reads the mirror again. */
class Channel extends Component {
  messages = query(this, () => ({ connectors: ['slack'], type: 'message', order: 'updated-asc' }))

  <template>
    <ul class="bl-messages">
      {{#each this.messages.records key="id" as |message|}}
        <li><BiscuitRecord @record={{message}} /></li>
      {{/each}}
    </ul>
  </template>
}

const CRUMBS = ['Inbox', 'Approvals']

export default class Approvals extends Component<{ Args: { backend: WriteBackend } }> {
  @tracked asked: Approval = this.args.backend.approval

  /** The newest copy: the card gives its decision to the service. */
  get approval(): Approval {
    return this.args.backend.service.latestApproval(this.asked)
  }

  get isPending(): boolean {
    return this.approval.state === 'pending'
  }

  get isApproved(): boolean {
    return this.approval.state === 'approved'
  }

  get cards() {
    return [specOf('BiscuitApproval', { approvalId: this.asked.id })]
  }

  get nav(): NavItem[] {
    return [
      { label: 'Dashboard' },
      { label: 'Inbox' },
      { label: 'Approvals', kind: 'sub', here: true, count: this.isPending ? 1 : 0 },
      { label: 'Mentions', kind: 'sub' },
      { label: 'Shipments' },
      { label: 'Carriers' },
      { label: 'Invoices' },
    ]
  }

  get crumbs(): string[] {
    return this.isPending ? CRUMBS : [...CRUMBS, 'Post a message']
  }

  get title(): string {
    return this.isPending ? 'Approvals' : 'Post a message'
  }

  get lead(): string {
    if (this.isPending) return 'The agent waits for a person before it writes to a shared tool.'
    return this.isApproved
      ? 'The approved write and the channel that got it.'
      : 'The write did not run, so the channel has no new message.'
  }

  ask = async (text: string): Promise<void> => {
    this.asked = await this.args.backend.ask(text)
    window.scrollTo(0, 0)
  }

  <template>
    <Shell
      @backend={{@backend}}
      @nav={{this.nav}}
      @crumbs={{this.crumbs}}
      @title={{this.title}}
      @lead={{this.lead}}
    >
      <div class={{if this.isPending "bl-narrow" "bl-grid"}}>
        {{#unless this.isPending}}
          <div>
            <section class="bl-panel">
              <p class="bl-panel-title">#releases</p>
              <Channel />
            </section>
            <Ask
              @label="Let the scripted agent ask again"
              @button="Ask to post"
              @value="The release is ready."
              @note="The policy of the app asks a person before each public write."
              @onSend={{this.ask}}
            />
          </div>
        {{/unless}}
        <section>
          {{#each this.cards key="@index" as |spec|}}<Card @spec={{spec}} />{{/each}}
        </section>
      </div>
    </Shell>
  </template>
}
