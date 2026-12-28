// The first thing on the Railyard site: a stack in code that you can edit and deploy again.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn, get } from '@ember/helper'
import { htmlSafe } from '@ember/template'
import { on } from '@ember/modifier'
import type Owner from '@ember/owner'
import { Button } from '@ember-joinery/ember'
import Frame from '../../shared/frame.gts'
import { deployStack, type ServiceResult } from './deploy.ts'
import { SimulatedRailway } from './railway.ts'
import './style.css'

const at = (row: readonly string[], index: number): string => row[index] ?? ''

const FIRST = {
  tag: '25.3',
  database: 'benchdog',
  mount: '/var/lib/clickhouse',
  port: '4318',
}
type Spec = typeof FIRST

const width = (text: string) => htmlSafe(`width: ${Math.max(text.length, 1) + 0.2}ch`)
const short = (image: string) => (image.length > 36 ? `${image.slice(0, 34)}…` : image)

export default class RailyardDemo extends Component {
  @tracked spec: Spec = FIRST
  @tracked deployed: Spec = FIRST
  @tracked results: ServiceResult[] = []
  @tracked calls: string[] = []
  @tracked busy = false
  @tracked runs = 1
  railway = new SimulatedRailway(name => {
    if (this.busy) this.calls = [...this.calls, name]
  })

  constructor(owner: Owner, args: object) {
    super(owner, args)
    // The drawing shows the project after the first run. So the first run is before the first paint.
    void Promise.resolve().then(async () => {
      this.results = await this.#deploy(FIRST)
      this.railway.wait = 170
    })
  }

  async #deploy(spec: Spec): Promise<ServiceResult[]> {
    const { services } = await deployStack(this.railway, {
      projectId: 'demo',
      environmentId: 'production',
      services: {
        clickhouse: {
          image: `clickhouse/clickhouse-server:${spec.tag}`,
          variables: { CLICKHOUSE_DB: spec.database },
          volume: { mountPath: spec.mount },
        },
        collector: {
          image: 'otel/opentelemetry-collector-contrib:0.120.0',
          domain: { port: Number(spec.port) },
        },
      },
    })
    return services
  }

  set = (key: keyof Spec, event: Event): void => {
    this.spec = { ...this.spec, [key]: (event.target as HTMLInputElement).value }
  }

  get isEdited(): boolean {
    return (Object.keys(FIRST) as (keyof Spec)[]).some(key => this.spec[key] !== this.deployed[key])
  }

  get problem(): string {
    const { spec } = this
    return !spec.tag.trim() || !spec.database.trim() ? 'A value in the code is empty.' : ''
  }

  run = async (): Promise<void> => {
    if (this.busy || this.problem) return
    this.calls = []
    this.busy = true
    const { spec } = this
    this.results = await this.#deploy(spec)
    this.deployed = spec
    this.runs++
    this.busy = false
  }

  key = (event: KeyboardEvent): void => {
    if (event.key === 'Enter') void this.run()
  }

  get cards() {
    const rows = {
      collector: [['Domain', `port ${this.deployed.port}`]],
      clickhouse: [
        ['Volume', this.deployed.mount],
        ['CLICKHOUSE_DB', this.deployed.database],
      ],
    }
    return (['collector', 'clickhouse'] as const).map(name => {
      const result = this.results.find(entry => entry.name === name)
      const service = this.railway.services.find(entry => entry.name === name)
      const changes = result?.changes ?? []
      const state = changes.includes('create')
        ? 'Created'
        : changes.length
          ? 'Updated'
          : 'No change'
      return {
        name,
        state,
        color: state === 'Created' ? 'ok' : state === 'Updated' ? 'inf' : 'm',
        image: short(service?.image ?? ''),
        title: service?.image ?? '',
        changes: changes.filter(change => change !== 'create').join(', '),
        rows:
          name === 'collector'
            ? [...rows.collector, ['Deploy', result?.deploymentId ? 'one' : 'none']]
            : rows.clickhouse,
      }
    })
  }

  get lastCall(): string {
    return this.calls.at(-1) ?? 'project'
  }

  get message(): string {
    if (this.problem) return this.problem
    if (this.isEdited) return 'You changed the code. Deploy it.'
    if (this.runs === 1) return 'Run it again, and nothing changes.'
    const changed = this.results.filter(result => result.changes.length)
    if (!changed.length) return 'Nothing changed. No deploy started.'
    return `${changed.map(result => `${result.name}: new ${result.changes.join(', ')}`).join('. ')}. One deploy.`
  }

  <template>
    <Frame @a="#8a3fcc" @at="#bf95e3" @label="A stack in code, and its Railway project" class="ry">
      <div class="f0 ry-code">
        <pre><i class="k">import</i> { createClient, deployStack }
  <i class="k">from</i> <i class="t">'@railyard-ts/core'</i>

<i class="k">const</i> railway = createClient()

<i class="k">await</i> deployStack(railway, {
  projectId: <i class="t">'…'</i>,
  environmentId: <i class="t">'…'</i>,
  services: {
    clickhouse: {
      image: <i class="t">'clickhouse/clickhouse-server:<input
              type="text"
              aria-label="Version of the ClickHouse image"
              spellcheck="false"
              size="1"
              style={{width this.spec.tag}}
              value={{this.spec.tag}}
              {{on "input" (fn this.set "tag")}}
              {{on "keydown" this.key}}
            />'</i>,
      variables: { CLICKHOUSE_DB: <i class="t">'<input
              type="text"
              aria-label="CLICKHOUSE_DB"
              spellcheck="false"
              size="1"
              style={{width this.spec.database}}
              value={{this.spec.database}}
              {{on "input" (fn this.set "database")}}
              {{on "keydown" this.key}}
            />'</i> },
      volume: { mountPath: <i class="t">'/var/lib/clickhouse'</i> },
    },
    collector: {
      image: <i class="t">'otel/opentelemetry-collector-contrib:0.120.0'</i>,
      domain: { port: <i class="n">4318</i> },
    },
  },
})</pre>
        <p class="m ry-hint">Change the version or the database in the code, then deploy.</p>
      </div>
      <div class="dots ry-project" aria-label="The Railway project" role="group">
        <svg class="ry-line" width="24" height="60" fill="none" aria-hidden="true">
          <path d="M12 0V48" stroke="var(--a)" stroke-width="2.5" />
          <path d="M6 40l6 9 6-9Z" fill="var(--a)" />
        </svg>
        {{#each this.cards key="name" as |card|}}
          <section class="bx ry-card" data-name={{card.name}} aria-label={{card.name}}>
            <div class="r sb">
              <b class="q">{{card.name}}</b>
              <span class="r ry-state {{card.color}}"><span class="d"></span>{{card.state}}</span>
            </div>
            <p class="mo m" title={{card.title}}>{{card.image}}</p>
            {{#each card.rows as |row|}}
              <div class="r sb lt ry-row">
                <span class="m">{{at row 0}}</span><span class="mo">{{at row 1}}</span>
              </div>
            {{/each}}
          </section>
        {{/each}}
        <div class="cd r ry-foot">
          <p class="s" role="status">
            {{#if this.busy}}<span
                class="mo"
              >{{this.lastCall}}</span>{{else}}{{this.message}}{{/if}}
          </p>
          <Button
            @size="sm"
            disabled={{if this.problem true this.busy}}
            {{on "click" this.run}}
          >{{if this.isEdited "Deploy" "Run it again"}}</Button>
        </div>
        <p class="m ry-note">The real <code>deployStack</code>, on a simulated project.</p>
      </div>
    </Frame>
  </template>
}
