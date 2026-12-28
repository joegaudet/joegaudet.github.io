// The first thing on the Skillsaw site: an interview. Each answer changes the plan at the right.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import type { TOC } from '@ember/component/template-only'
import { on } from '@ember/modifier'
import { Button, RadioGroup, Tabs } from '@ember-joinery/ember'
import Frame from '../../shared/frame.gts'
import Chart, { STATES } from './chart.gts'
import {
  OUTPUTS,
  TRANSPORTS,
  requirements,
  workItems,
  type Item,
  type Option,
  type Output,
  type Transport,
} from './plan.ts'
import './style.css'

const eq = (a: unknown, b: unknown): boolean => a === b

const Question: TOC<{
  Args: {
    text: string
    options: readonly Option<string>[]
    value: string
    onChange: (value: string) => void
  }
}> = <template>
  <p class="sk-ask" id="sk-ask">{{@text}}</p>
  <RadioGroup
    @value={{@value}}
    @onValueChange={{@onChange}}
    aria-labelledby="sk-ask"
    class="sk-options"
    as |group|
  >
    {{#each @options key="value" as |option|}}
      <div class="bx sk-option">
        <group.Item @value={{option.value}} aria-label="{{option.label}}. {{option.text}}" />
        <div class="r sb">
          <b class="q">{{option.label}}</b>
          {{#if option.recommended}}<span class="m">Recommended</span>{{/if}}
        </div>
        <p class="s">{{option.text}}</p>
      </div>
    {{/each}}
  </RadioGroup>
</template>

const Items: TOC<{ Args: { items: readonly Item[] } }> = <template>
  <ul class="sk-items">
    {{#each @items key="id" as |item|}}
      <li class="lt"><span class="mo m">{{item.id}}</span><span>{{item.text}}</span></li>
    {{/each}}
  </ul>
</template>

export default class SkillsawDemo extends Component {
  @tracked step = 1
  @tracked output: Output = 'page'
  @tracked transport: Transport = 'call'
  @tracked reached: ReadonlySet<string> = new Set(['Idle', 'Loading', 'Done'])

  get requirements(): Item[] {
    return requirements(this.output, this.decided)
  }

  get workItems(): Item[] {
    return workItems(this.output, this.decided)
  }

  /** The answer to question 2, when there is one. */
  get decided(): Transport | null {
    return this.step > 1 ? this.transport : null
  }

  get outputLabel(): string {
    return OUTPUTS.find(option => option.value === this.output)?.label ?? ''
  }

  get transportOption(): Option<Transport> {
    return TRANSPORTS.find(option => option.value === this.transport) ?? TRANSPORTS[0]!
  }

  get missing(): string[] {
    return STATES.filter(state => !this.reached.has(state))
  }

  get report(): string {
    const missing = this.missing
    return [
      '$ npx switchyard coverage',
      `Fetch: ${this.reached.size} of ${STATES.length} states`,
      ...(missing.length ? [`  not reached: ${missing.join(', ')}`] : ['  each state has a test']),
    ].join('\n')
  }

  setOutput = (value: string): void => {
    this.output = value as Output
  }

  setTransport = (value: string): void => {
    this.transport = value as Transport
  }

  next = (): void => {
    this.step++
  }

  toggle = (action: string, state: string | null): void => {
    if (action !== 'test' || !state) return
    const reached = new Set(this.reached)
    if (!reached.delete(state)) reached.add(state)
    this.reached = reached
  }

  <template>
    <Frame @a="#64748b" @at="#a9b6c8" @label="An interview and its plan" class="sk">
      <section class="sk-chat" aria-label="The interview">
        <p class="sk-user">Plan the <span class="mo">switchyard coverage</span> feature</p>
        <p class="sk-agent">I read the repo first. I found 9 answers in the repo, so I do not ask
          those questions.</p>
        <div class="lt sk-known">
          <p class="s">Who uses the feature?</p>
          <p class="q">Developers who test Switchyard machines</p>
        </div>
        <div class="lt sk-known">
          <p class="s">Does the feature change stored data?</p>
          <p class="q">No. The library has no database.</p>
        </div>
        <div class="lt sk-question" aria-live="polite">
          {{#if (eq this.step 1)}}
            <Question
              @text="What must the user see when the command runs?"
              @options={{OUTPUTS}}
              @value={{this.output}}
              @onChange={{this.setOutput}}
            />
          {{else}}
            <div class="sk-known">
              <p class="s">What must the user see when the command runs?</p>
              <p class="q">{{this.outputLabel}}</p>
            </div>
            {{#if (eq this.step 2)}}
              <div class="lt sk-second">
                <Question
                  @text="How do the results get from the test run to a file?"
                  @options={{TRANSPORTS}}
                  @value={{this.transport}}
                  @onChange={{this.setTransport}}
                />
              </div>
            {{else}}
              <div class="lt sk-known">
                <p class="s">How do the results get from the test run to a file?</p>
                <p class="q">{{this.transportOption.label}}</p>
              </div>
              <p class="lt sk-agent sk-done">The plan is ready for review: a one-pager, a PRD, one
                decision and
                {{this.workItems.length}}
                work items.</p>
            {{/if}}
          {{/if}}
        </div>
        <div class="r sb sk-foot">
          <span class="m">A real plan of Skillsaw. The interview is a replay.</span>
          {{#if (eq this.step 3)}}{{else}}
            <Button @size="xs" @variant="outline" {{on "click" this.next}}>Answer</Button>
          {{/if}}
        </div>
      </section>
      <section class="f0 sk-side" aria-label="The plan">
        <Tabs @defaultValue="one-pager" class="bx sk-plan" as |t|>
          <t.List @variant="line" class="lb sk-tabs">
            <t.Trigger @value="one-pager">One-pager</t.Trigger>
            <t.Trigger @value="prd">PRD</t.Trigger>
            <t.Trigger @value="decisions">Decisions</t.Trigger>
            <t.Trigger @value="work">Work items</t.Trigger>
          </t.List>
          <t.Content @value="one-pager" class="sk-page">
            <h4>See the states that no test reached</h4>
            <p class="s sk-lead">After a test run, a developer runs one command. It lists the states
              and the transitions that the tests missed.</p>
            {{#if (eq this.output "text")}}
              <pre class="cd sk-term">{{this.report}}</pre>
            {{else}}
              <Chart @reached={{this.reached}} @onToggle={{this.toggle}} />
            {{/if}}
            <p class="r sk-count">
              <span class="r ok"><span class="d"></span>{{this.reached.size}} reached</span>
              {{#if this.missing.length}}
                <span class="r no"><span class="d"></span>{{this.missing.length}}
                  {{if (eq this.missing.length 1) "has" "have"}}
                  no test</span>
              {{/if}}
            </p>
            <div class="lt sk-out">
              <b class="q">Not in scope</b>
              <p class="s">Browser runs, and a minimum that fails CI.</p>
            </div>
          </t.Content>
          <t.Content @value="prd" class="sk-page">
            <h4>Switchyard Coverage Command</h4>
            <p class="s sk-lead">What the command must do.</p>
            <Items @items={{this.requirements}} />
          </t.Content>
          <t.Content @value="decisions" class="sk-page">
            <h4>How the data goes to the command</h4>
            {{#if this.decided}}
              <p class="r sk-count"><span class="r wa"><span class="d"></span>Proposed</span>
                <span class="mo m">ADR-0001</span></p>
              <p class="sk-lead q">{{this.transportOption.label}}</p>
              <p class="s">{{this.transportOption.text}}</p>
            {{else}}
              <p class="s sk-lead">No decision yet. The second question of the interview gives it.</p>
            {{/if}}
          </t.Content>
          <t.Content @value="work" class="sk-page">
            <h4>{{this.workItems.length}} work items</h4>
            <p class="s sk-lead">In the order that they ship.</p>
            <Items @items={{this.workItems}} />
          </t.Content>
        </Tabs>
      </section>
    </Frame>
  </template>
}
