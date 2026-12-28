// Two cards from the mirror, and the link that the link pass found. Write a message: when it names
// the pull request, the link pass finds that one too.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { PULL, type Backend } from '../lib/backend.ts'
import Ask from '../lib/ask.gts'
import { Card, specOf } from '../lib/card.gts'
import Shell, { type NavItem } from '../lib/shell.gts'

const NAV: NavItem[] = [
  { label: 'Dashboard' },
  { label: 'Shipments' },
  { label: 'Carriers' },
  { label: 'Engineering', kind: 'head' },
  { label: 'Changes', here: true },
  { label: 'Incidents' },
  { label: 'Releases' },
]
const CRUMBS = ['Engineering', 'Changes', '#42']
const FIRST_NOTE = 'The link pass reads each message. It looks for an address or a key of a record.'

const linked = () =>
  specOf('BiscuitLinkedRecords', { ...PULL, title: 'Linked to this pull request' })

export default class Change extends Component<{ Args: { backend: Backend } }> {
  nav = NAV
  crumbs = CRUMBS
  pull = specOf('BiscuitRecordCard', { ...PULL })
  @tracked linked = [linked()]
  @tracked note = FIRST_NOTE

  say = async (text: string): Promise<void> => {
    const { backend } = this.args
    const { records } = backend.service.client
    const before = (await records.links(PULL)).length
    await backend.say(text)
    const count = (await records.links(PULL)).length
    // A new spec makes a new card, and the card reads the links again.
    if (count > before) this.linked = [linked()]
    this.note =
      count > before
        ? `The link pass found the pull request in the message. It has ${count} links now.`
        : 'The mirror has the message, but it names no record. So there is no new link.'
  }

  <template>
    <Shell
      @backend={{@backend}}
      @nav={{this.nav}}
      @crumbs={{this.crumbs}}
      @title="Change context"
      @lead="Records that the agent found for this change, across connected tools."
    >
      <div class="bl-grid">
        <section class="bl-panel">
          <p class="bl-panel-title">Pull request</p>
          <Card @spec={{this.pull}} />
        </section>
        <section class="bl-panel">
          {{#each this.linked as |spec|}}<Card @spec={{spec}} />{{/each}}
        </section>
      </div>
      <Ask
        @label="Write in #releases, in the fake Slack"
        @button="Send"
        @value="I will review https://github.com/acme/app/pull/42 after lunch."
        @note={{this.note}}
        @onSend={{this.say}}
      />
    </Shell>
  </template>
}
