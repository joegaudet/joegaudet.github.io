// The first thing on the Benchdog site: the dashboard. The flags, their evaluation, the approval, the
// audit log and the trace views are the ones of Benchdog. The data is a sample.
import type { TOC } from '@ember/component/template-only'
import Component from '@glimmer/component'
import { cached, tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import type Owner from '@ember/owner'
import { MemoryApprovalStore, type Flag } from '@benchdog-ts/core'
import { Button, Input, Popover, ToggleGroup } from '@ember-joinery/ember'
import Frame from '../../shared/frame.gts'
import DataGrid from './bd/data-grid.gts'
import FlameGraph from './bd/flame-graph.gts'
import type * as Pages from './pages.ts'
import { TraceModel, durationText } from './bd/trace-model.ts'
import {
  AUDIT,
  FLAGS,
  HEALTH,
  clickSpans,
  servingText,
  withShare,
  type Entry,
  type FlagRow,
} from './model.ts'
import Serving from './serving.gts'
import './bd/bd.css'
import './style.css'

const GROUPS = [
  { name: 'Release', pages: ['Flags', 'Approvals', 'Health'] },
  { name: 'Product', pages: ['Experiments'] },
  { name: 'Observe', pages: ['Issues', 'Traces', 'Logs'] },
  { name: 'Trust', pages: ['Audit log', 'Access'] },
]
/** The pages with the trace, stack and log views. Their code loads when a person opens one. */
const HEAVY = ['Issues', 'Traces', 'Logs']
const PEOPLE = [
  {
    id: 'jo',
    name: 'Jo Gray',
    role: 'Release manager',
    can: 'Changes flags, and approves changes',
  },
  { id: 'ana', name: 'Ana Silva', role: 'Developer', can: 'Changes flags, and asks for approval' },
]
const PRODUCTION = 'production'
const RAMP = 'ramp-new-checkout'

const keyOf = (row: FlagRow) => row.flag.key
const exposures = (row: FlagRow) => row.exposures
const serving = (row: FlagRow) => servingText(row.flag)
const changed = (row: FlagRow) => row.changed
const count = (value: unknown) => Number(value).toLocaleString('en-US')
const is = (a: unknown, b: unknown) => a === b
const pressed = (on: boolean) => (on ? 'page' : undefined)

/** The change that waits for a second person. Two pages show it. */
const Ask: TOC<{ Args: { by: string; can: boolean; onApprove: () => void } }> = <template>
  <b class="q">Ramp to 50%</b>
  {{#if @by}}
    <p class="s" role="status">Approved by {{@by}}. new-checkout serves 50% of actors.</p>
  {{else}}
    <p class="s">Ana asks. A release manager must approve.</p>
    <span class="r bo-approve">
      <Button @size="sm" disabled={{if @can false true}} {{on "click" @onApprove}}>Approve</Button>
      {{#unless @can}}<span class="m">Not as Ana Silva</span>{{/unless}}
    </span>
  {{/if}}
</template>

export default class BenchdogDemo extends Component {
  readonly trace = new TraceModel(clickSpans)
  readonly #approvals = new MemoryApprovalStore()
  @tracked page = 'Flags'
  @tracked pages: typeof Pages | null = null
  @tracked rows = FLAGS
  @tracked selected = 'new-checkout'
  @tracked span = ''
  /** The person who approved the ramp, or nothing. */
  @tracked approvedBy = ''
  @tracked person = 'jo'
  @tracked audit = AUDIT
  @tracked newKey = ''
  /** The serving of each flag before the last change that is in the audit log. */
  #logged = new Map(FLAGS.map(row => [row.flag.key, servingText(row.flag)]))

  constructor(owner: Owner, args: object) {
    super(owner, args)
    const { flag } = FLAGS[0]!
    void this.#approvals.create({
      id: RAMP,
      environment: PRODUCTION,
      state: 'pending',
      requestedBy: 'ana',
      requestedAt: new Date(Date.now() - 360_000).toISOString(),
      reason: 'The first 25% had no new payment errors.',
      decidedBy: null,
      change: { type: 'flag', key: flag.key, before: flag, after: withShare(flag, 50) } as never,
    })
  }

  get me() {
    return PEOPLE.find(person => person.id === this.person) ?? PEOPLE[0]!
  }

  countOf = (page: string): string => {
    if (page === 'Flags') return String(this.rows.length)
    if (page === 'Approvals') return this.approvedBy ? '' : '1'
    return page === 'Experiments' || page === 'Issues' ? '2' : ''
  }

  get isFlags(): boolean {
    return this.page === 'Flags'
  }

  get sub(): string {
    if (this.isFlags) return `${this.rows.length} in production`
    return 'Alder and Finch, production'
  }

  @cached
  get spanText(): string {
    const node = this.trace.node(this.span)
    return node ? `${node.name} · ${node.service} · ${durationText(node.durationMs)}` : ''
  }

  get newKeyProblem(): string {
    const key = this.newKey.trim()
    if (!key) return ''
    if (!/^[a-z][a-z0-9-]*$/.test(key)) return 'Use small letters, numbers and dashes.'
    return this.rows.some(row => row.flag.key === key) ? 'There is a flag with this key.' : ''
  }

  get canAdd(): boolean {
    return this.newKey.trim() !== '' && !this.newKeyProblem
  }

  open = async (page: string): Promise<void> => {
    this.page = page
    if (HEAVY.includes(page) && !this.pages) {
      const pages = await import('./pages.ts')
      if (!this.isDestroying) this.pages = pages
    }
  }

  #log(what: string): void {
    const entry: Entry = { who: this.me.name, what, when: 'now' }
    this.audit = [entry, ...this.audit]
  }

  change = (flag: Flag, done: boolean) => {
    this.rows = this.rows.map(row =>
      row.flag.key === flag.key ? { ...row, flag, changed: done ? 'now' : row.changed } : row,
    )
    const text = servingText(flag)
    if (!done || this.#logged.get(flag.key) === text) return
    this.#logged.set(flag.key, text)
    this.#log(
      flag.enabled === false ? `killed ${flag.key}` : `set ${flag.key}: ${text.toLowerCase()}`,
    )
  }

  select = (key: string) => (this.selected = key)
  tone = (row: FlagRow) => (row.flag.key === this.selected ? 'selected' : undefined)
  pick = (id: string) => (this.span = id === this.span ? '' : id)
  noZoom = () => {}

  typeKey = (event: Event) => (this.newKey = (event.target as HTMLInputElement).value)

  add = (close: () => void, event: Event) => {
    event.preventDefault()
    if (!this.canAdd) return
    const key = this.newKey.trim()
    const flag: Flag = { key, owner: 'You', enabled: true, gates: { percentageOfActors: 0 } }
    this.rows = [{ flag, exposures: 0, changed: 'now' }, ...this.rows]
    this.#logged.set(key, servingText(flag))
    this.selected = key
    this.newKey = ''
    this.#log(`made the flag ${key}`)
    close()
  }

  /** A second person approves, and the change applies. The store takes only one decision. */
  approve = async (): Promise<void> => {
    const decided = await this.#approvals.decide(PRODUCTION, RAMP, {
      state: 'approved',
      decidedBy: this.person,
      decidedAt: new Date().toISOString(),
    })
    const row = this.rows.find(({ flag }) => flag.key === 'new-checkout')
    if (!decided || !row) return
    this.approvedBy = this.me.name
    this.#log("approved Ana's change")
    this.change(withShare(row.flag, 50), true)
    await this.#approvals.setState(PRODUCTION, RAMP, 'applied')
  }

  act = (person: string) => (this.person = person || this.person)

  <template>
    <Frame @a="#23994c" @at="#86c79d" @label="The Benchdog dashboard" class="bd bo">
      <nav class="lr f0 bo-nav" aria-label="Benchdog">
        <p class="q bo-brand">Benchdog</p>
        {{#each GROUPS as |group|}}
          <p class="m bo-group">{{group.name}}</p>
          {{#each group.pages as |page|}}
            <button
              type="button"
              class="r sb s"
              aria-current={{pressed (is page this.page)}}
              {{on "click" (fn this.open page)}}
            ><span>{{page}}</span><span class="m num">{{this.countOf page}}</span></button>
          {{/each}}
        {{/each}}
        <p class="m bo-sample">Sample data, in your browser</p>
      </nav>
      <div class="bo-main">
        <header class="r sb lb bo-head">
          <h4>{{this.page}} <span class="m">{{this.sub}}</span></h4>
          {{#if this.isFlags}}
            <Popover as |pop|>
              <Button @size="sm" class="bo-new" {{pop.trigger}}>New flag</Button>
              <pop.Content @align="end" class="bo-panel">
                <pop.Header>
                  <pop.Title>New flag</pop.Title>
                  <pop.Description>It starts at 0% of actors, so nobody gets it.</pop.Description>
                </pop.Header>
                <form {{on "submit" (fn this.add (fn pop.setOpen false))}}>
                  <Input
                    aria-label="Key of the flag"
                    placeholder="gift-wrap"
                    autocomplete="off"
                    aria-invalid={{if this.newKeyProblem "true"}}
                    value={{this.newKey}}
                    {{on "input" this.typeKey}}
                  />
                  <p class="no" role="status">{{this.newKeyProblem}}</p>
                  <Button @size="sm" type="submit" disabled={{if this.canAdd false true}}>Make the
                    flag</Button>
                </form>
              </pop.Content>
            </Popover>
          {{/if}}
        </header>

        {{#if this.isFlags}}
          <div class="bo-flags">
            <DataGrid
              @label="Flags"
              @rows={{this.rows}}
              @rowId={{keyOf}}
              @rowPx={{48}}
              @maxRows={{4}}
              @rowTone={{this.tone}}
              @onRowActivate={{this.select}}
              as |g|
            >
              <g.Column
                @id="flag"
                @label="Flag"
                @value={{keyOf}}
                @sortable={{true}}
                @minSize={{150}}
              >
                <:cell as |c|><span class="bo-flag"><span class="mo">{{c.data.flag.key}}</span><span
                      class="m"
                    >{{c.data.flag.owner}}</span></span></:cell>
              </g.Column>
              <g.Column
                @id="serving"
                @label="Serving"
                @value={{serving}}
                @size={{230}}
                @minSize={{200}}
                @flex={{0}}
              >
                <:cell as |c|><Serving @flag={{c.data.flag}} @onChange={{this.change}} /></:cell>
              </g.Column>
              <g.Column
                @id="exposures"
                @label="Exposures, 24 h"
                @value={{exposures}}
                @format={{count}}
                @sortable={{true}}
                @align="end"
                @size={{136}}
                @minSize={{120}}
                @flex={{0}}
              />
              <g.Column
                @id="changed"
                @label="Changed"
                @value={{changed}}
                @align="end"
                @size={{124}}
                @minSize={{110}}
                @flex={{0}}
              />
            </DataGrid>
          </div>
          <div class="bo-below">
            <section class="lt lr bo-click">
              <div class="r sb">
                <h4>One click, from the browser to the job</h4>
                <span class="mo m">{{durationText this.trace.totalMs}}</span>
              </div>
              <FlameGraph
                @trace={{this.trace}}
                @selected={{this.span}}
                @onSelect={{this.pick}}
                @from={{0}}
                @to={{0}}
                @onZoom={{this.noZoom}}
                @dimmed={{null}}
                @critical={{false}}
              />
              <p class="r m">
                <span class="mo">new-checkout = on</span>
                <span role="status">{{if this.spanText this.spanText "on each span"}}</span>
              </p>
            </section>
            <section class="lt bo-result">
              <h4>Checkout conversion</h4>
              <p><b class="q ok bo-effect">+4.1%</b></p>
              <svg
                viewBox="0 0 264 60"
                width="264"
                height="60"
                role="img"
                aria-label="95 percent interval from +1.2 to +7.0 percent"
              >
                <path d="M40 6V54" stroke="var(--fl2)" stroke-width="1.5" stroke-dasharray="3 4" />
                <path
                  d="M76 30H238M76 22v16M238 22v16"
                  stroke="var(--ok)"
                  stroke-width="2.5"
                  stroke-linecap="round"
                />
                <circle cx="157" cy="30" r="7" fill="var(--ok)" />
              </svg>
              <p class="s">95% interval from +1.2% to +7.0%. The result is significant.</p>
              <div class="lt bo-ask">
                <Ask
                  @by={{this.approvedBy}}
                  @can={{is this.person "jo"}}
                  @onApprove={{this.approve}}
                />
              </div>
            </section>
          </div>
        {{else if (is this.page "Approvals")}}
          <div class="bo-page"><div class="cd bo-card"><Ask
                @by={{this.approvedBy}}
                @can={{is this.person "jo"}}
                @onApprove={{this.approve}}
              /></div></div>
        {{else if (is this.page "Health")}}
          <div class="bo-page">
            <p class="s">A guard kills its flag when the number goes over the limit.</p>
            {{#each HEALTH as |guard|}}
              <div class="cd bo-card r sb"><span><b class="mo">{{guard.flag}}</b><br /><span
                    class="m"
                  >{{guard.guard}}</span></span><span class="num"><b class="ok">{{guard.now}}</b>
                  <span class="m">limit {{guard.limit}}</span></span></div>
            {{/each}}
          </div>
        {{else if (is this.page "Experiments")}}
          <div class="bo-page">
            <div class="cd bo-card"><b class="q">Checkout conversion</b>
              <span class="mo m">new-checkout</span>
              <p class="s"><b class="ok">+4.1%</b>
                95% interval from +1.2% to +7.0%. Significant.</p></div>
            <div class="cd bo-card"><b class="q">Time to book a delivery</b>
              <span class="mo m">cut-list-v2</span>
              <p class="s"><b>−0.6%</b>
                95% interval from −2.4% to +1.2%. Not significant yet.</p></div>
          </div>
        {{else if (is this.page "Audit log")}}
          <ol class="bo-page bo-audit">
            {{#each this.audit as |entry|}}
              <li class="lb r sb"><span><b class="q">{{entry.who}}</b> {{entry.what}}</span><span
                  class="m"
                >{{entry.when}}</span></li>
            {{/each}}
          </ol>
        {{else if (is this.page "Access")}}
          <div class="bo-page">
            <p class="s">Use the dashboard as one of these people. Then try to approve the ramp.</p>
            <ToggleGroup
              @type="single"
              @variant="outline"
              @value={{this.person}}
              @onValueChange={{this.act}}
              aria-label="Use the dashboard as"
              as |g|
            >
              {{#each PEOPLE as |person|}}<g.Item
                  @value={{person.id}}
                >{{person.name}}</g.Item>{{/each}}
            </ToggleGroup>
            {{#each PEOPLE as |person|}}
              <div class="cd bo-card r sb"><span><b class="q">{{person.name}}</b><br /><span
                    class="m"
                  >{{person.can}}</span></span><span class="s">{{person.role}}</span></div>
            {{/each}}
          </div>
        {{else if this.pages}}
          {{#let this.pages as |pages|}}
            <div class="bo-page bo-observe">
              {{#if (is this.page "Traces")}}
                <pages.TraceView
                  @trace={{this.trace}}
                  @selected={{this.span}}
                  @onSelect={{this.pick}}
                />
              {{else if (is this.page "Logs")}}
                <pages.LogGrid @logs={{pages.logs}} />
              {{else}}
                <pages.Issue />
              {{/if}}
            </div>
          {{/let}}
        {{else}}
          <p class="m bo-page" role="status">{{this.page}} opens…</p>
        {{/if}}
      </div>
    </Frame>
  </template>
}
