// The picture of the Code page: the spans, the errors and the logs of each line of a file. The page
// reads them from the sample trace.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import type { CodeLine } from '@benchdog-ts/core'
import { Form, type ErrorMap } from '@ember-formwright/ember'
import '@ember-formwright/ember/theme.css'
import Frame from '../../../shared/frame.gts'
import { hosted } from '../../formwright/shared/hosted.gts'
import CodeLink from '../bd/code-link.gts'
import DataGrid from '../bd/data-grid.gts'
import Elsewhere from '../bd/elsewhere.gts'
import { TRACE_ID, codeOf, releaseOf, type CodeFile } from '../bd/failed-order.ts'
import Segmented from '../bd/segmented.gts'
import { settings } from '../bd/settings.ts'
import '../bd/bd.css'
import './style.css'

const RANGES = [
  { value: '1', label: '1 day' },
  { value: '7', label: '7 days' },
  { value: '14', label: '14 days' },
]
/** The other files of the sample trace, for a person who has no path to type. */
const FILES = [
  'app/services/payment_service.rb',
  'app/controllers/orders_controller.rb',
  'app/jobs/payment_failed_job.rb',
]
/** The sample order failed three days ago, so it is not in a range of one day. */
const AGE_DAYS = 3

class Search {
  @tracked target = 'app/services/payment_service.rb:27'
}

const validate = (search: Search): ErrorMap<Search> =>
  search.target.trim() ? {} : { target: ['Type a file, or a file and a line.'] }

const parse = (target: string) => {
  const [, file = '', line] = /^(.*?)(?::(\d+))?$/.exec(target.trim()) ?? []
  return { file, line: line ? Number(line) : null }
}

const lineOf = (line: CodeLine) => line.line
const functionOf = (line: CodeLine) => line.function
const spansOf = (line: CodeLine) => line.spans
const p95 = (line: CodeLine) => line.p95Ms
const p95Text = (value: unknown) => (Number(value) > 0 ? `${String(value)} ms` : '')
const errors = (line: CodeLine) => line.errors
const logsOf = (line: CodeLine) =>
  Object.entries(line.logs)
    .map(([level, count]) => `${level} ${count}`)
    .join(' ')
const idOf = (line: CodeLine) => String(line.line)
const plus = (a: number, b: number) => a + b
const eq = (a: unknown, b: unknown) => a === b

class CodeDemo extends Component {
  readonly search = new Search()
  @tracked days = '7'
  @tracked found: CodeFile | null = codeOf('app/services/payment_service.rb')
  @tracked asked = 'app/services/payment_service.rb'
  @tracked line: number | null = 27

  constructor(owner: ConstructorParameters<typeof Component>[0], args: object) {
    super(owner, args)
    settings.reset()
  }

  get file(): CodeFile | null {
    return Number(this.days) > AGE_DAYS ? this.found : null
  }

  get selected(): CodeLine | undefined {
    return this.file?.lines.find(line => line.line === this.line)
  }

  get release() {
    return releaseOf(this.found?.service ?? '')
  }

  get command(): string {
    return `benchdog code ${this.found?.file ?? this.asked}${this.line ? `:${this.line}` : ''}`
  }

  show = () => {
    const { file, line } = parse(this.search.target)
    this.asked = file
    this.found = codeOf(file)
    this.line = line ?? this.found?.lines[0]?.line ?? null
  }

  open = (file: string) => {
    this.search.target = file
    this.show()
  }

  select = (id: string) => {
    this.line = Number(id)
    this.search.target = `${this.found?.file ?? this.asked}:${id}`
  }

  tone = (line: CodeLine) => (line.line === this.line ? 'selected' : undefined)
  setDays = (days: string) => (this.days = days)

  <template>
    <Frame
      @a="#23994c"
      @at="#86c79d"
      @label="The Code page"
      class="bd bd-16 co"
      data-fw-scheme="dark"
    >
      <header class="co-head">
        <div>
          <h1>Code</h1>
          <p class="bd-muted">The spans, errors and logs of a file or a line of code, in the last
            {{this.days}}
            {{if (eq this.days "1") "day" "days"}}. The SDKs record where each one starts.</p>
        </div>
        <Segmented
          aria-label="Range"
          @value={{this.days}}
          @options={{RANGES}}
          @onChange={{this.setDays}}
        />
      </header>
      <section class="co-card co-search">
        <Form
          @model={{this.search}}
          @name="code-search"
          @validator={{validate}}
          @onSubmit={{this.show}}
          as |f|
        >
          <f.Field
            @for="target"
            @label="File or line"
            @hint="A path in the repository, or the end of a path."
          />
          <f.Submit>Show the telemetry</f.Submit>
        </Form>
        <p class="bd-muted">In a terminal: <code class="bd-mono">{{this.command}}</code></p>
      </section>
      <div class="co-lines">
        <section>
          {{#if this.file}}
            <h2 class="bd-mono">{{this.file.file}}
              <span class="bd-muted">· {{this.file.service}}</span></h2>
            <div class="co-card co-grid">
              {{! Different rows for a different file: the grid starts again. }}
              <DataGrid
                @label="Lines"
                @rows={{this.file.lines}}
                @rowId={{idOf}}
                @onRowActivate={{this.select}}
                @rowTone={{this.tone}}
                as |g|
              >
                <g.Column
                  @id="line"
                  @label="Line"
                  @value={{lineOf}}
                  @sortable={{true}}
                  @minSize={{72}}
                >
                  <:cell as |c|><button
                      type="button"
                      class="bd-elsewhere bd-mono co-line"
                      aria-label="Line {{c.data.line}}"
                      {{on "click" (fn this.select (idOf c.data))}}
                    >{{c.data.line}}</button></:cell>
                </g.Column>
                <g.Column
                  @id="function"
                  @label="Function"
                  @value={{functionOf}}
                  @sortable={{true}}
                  @flex={{3}}
                  @minSize={{190}}
                >
                  <:cell as |c|><span class="bd-mono">{{c.data.function}}</span></:cell>
                </g.Column>
                <g.Column
                  @id="spans"
                  @label="Spans"
                  @value={{spansOf}}
                  @sortable={{true}}
                  @minSize={{76}}
                />
                <g.Column
                  @id="p95"
                  @label="p95"
                  @value={{p95}}
                  @format={{p95Text}}
                  @sortable={{true}}
                  @minSize={{84}}
                />
                <g.Column
                  @id="errors"
                  @label="Errors"
                  @value={{errors}}
                  @sortable={{true}}
                  @minSize={{76}}
                />
                <g.Column @id="logs" @label="Logs" @value={{logsOf}} @minSize={{90}} />
              </DataGrid>
            </div>
          {{else}}
            <p class="bd-muted co-none">No spans, errors or logs from this file in the last
              {{this.days}}
              {{if (eq this.days "1") "day" "days"}}.</p>
          {{/if}}
          <p class="bd-muted co-files">The data is a sample. Its files:
            {{#each FILES as |file|}}
              <button
                type="button"
                class="bd-elsewhere bd-mono"
                {{on "click" (fn this.open file)}}
              >{{file}}</button>
            {{/each}}
          </p>
        </section>
        {{#if this.selected}}
          <aside class="co-card co-detail" aria-label="Line {{this.selected.line}}">
            <h2 class="bd-mono">Line
              {{this.selected.line}}
              <span class="bd-muted">{{this.selected.function}}</span></h2>
            <p><CodeLink
                @file={{if this.found this.found.file ""}}
                @line={{this.selected.line}}
                @release={{this.release}}
                @releaseName="1.2"
              /></p>
            <p class="bd-span-links">
              {{#each this.selected.issues as |issue|}}
                <Elsewhere @text="Issue">The issue
                  {{issue}}
                  opens, with its stack. The picture of the issue is above.</Elsewhere>
              {{/each}}
              <Elsewhere @text="Newest trace">The trace
                <code>{{TRACE_ID}}</code>
                opens. The picture of the trace is above.</Elsewhere>
            </p>
            {{#if this.selected.context}}
              <div class="bd-code" role="group" tabindex="0" aria-label="Code of the newest error">
                {{#each this.selected.context.lines as |text index|}}
                  {{#let (plus this.selected.context.start index) as |number|}}
                    <div data-hit={{if (eq number this.selected.context.hit) "true"}}><span
                      >{{number}}</span><span>{{text}}</span></div>
                  {{/let}}
                {{/each}}
              </div>
              <p class="bd-muted">The code comes from the context lines of the newest error.
                Benchdog does not read the repository.</p>
            {{else}}
              <p class="bd-muted">No error on this line, so there are no context lines to show.</p>
            {{/if}}
          </aside>
        {{/if}}
      </div>
    </Frame>
  </template>
}

export default hosted(CodeDemo)
