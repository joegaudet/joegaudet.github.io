// The first thing on the Switchyard site: the class and its statechart. The machine runs: each event
// on the chart is a button, and the code of the event that ran has a light.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import type { TOC } from '@ember/component/template-only'
import { htmlSafe } from '@ember/template'
import { registerDestructor } from '@ember/destroyable'
import { Button } from '@ember-joinery/ember'
import { can, matches, send } from '@switchyard-ts/ember'
import Frame from '../../shared/frame.gts'
import { api, Attempt, Fetch, FetchState, MAX_RETRIES } from './fetch.ts'
import './style.css'

const not = (value: boolean) => !value
const eq = (a: unknown, b: unknown) => a === b
const shown = (value: string | undefined) => (value ? `"${value}"` : 'undefined')
const middle = (x: number, width: number) => x + width / 2

interface BoxArgs {
  x: number
  y: number
  w: number
  h: number
  on: boolean
  text: string
}

const Box: TOC<{ Args: BoxArgs }> = <template>
  <g class="sy-state" data-on={{if @on "true"}}>
    <rect x={{@x}} y={{@y}} width={{@w}} height={{@h}} rx="12" />
    <text x={{middle @x @w}} y={{baseline @y @h}} text-anchor="middle">{{@text}}</text>
  </g>
</template>

const baseline = (y: number, height: number) => y + height / 2 + 5

const Edge: TOC<{ Args: { d: string; tip: string } }> = <template>
  <path d={{@d}} fill="none" stroke="var(--fm)" stroke-width="1.6" />
  <path d="M-9 -4.5 0 0 -9 4.5Z" transform={{@tip}} fill="var(--fm)" />
</template>

export default class SwitchyardDemo extends Component {
  /** On a phone the chart has the width of the screen. */
  scale = htmlSafe(`--sy-scale: ${Math.min(1, innerWidth / 580)}`)
  @tracked fetch = new Fetch()
  /** The part of the code that the last event used. */
  @tracked ran?: string

  constructor(owner: never, args: object) {
    super(owner, args)
    // The chart starts in the state of the drawing: the first attempt is loading.
    this.fetch.start().fetch()
    registerDestructor(this, () => this.fetch.stop())
  }

  use = (part: string, event: () => void): void => {
    this.ran = part
    event()
  }

  answer = (): void => api.answer()
  fail = (): void => api.fail()
  wait = (): void => Fetch.clock.advance(3000)

  again = (): void => {
    this.fetch.stop()
    this.fetch = new Fetch().start()
    this.ran = undefined
  }

  <template>
    <Frame @a="#4f6fe8" @at="#9eb0f2" @label="A statechart that runs" class="sy">
      {{! prettier-ignore }}
      <pre class="a f0 lr sy-code"><i class="k">class</i> Fetch <i class="k">extends</i> Machine<i class="f">&lt;FetchState</i>&gt; {
  <i class="f">@tracked</i> user?: string
  <i class="f">@tracked</i> retries = <i class="n">0</i>

<span data-on={{if (eq this.ran "fetch") "true"}}>  <i class="f">@transition</i>({ <i class="k">from</i>: <i class="n">FetchState</i>.Idle,
                to: <i class="n">FetchState</i>.Loading })
  fetch() {}</span>
<span data-on={{if (eq this.ran "retry") "true"}}>  <i class="f">@transition</i>({ <i class="k">from</i>: <i class="n">FetchState</i>.Failed,
                to: history(<i class="n">FetchState</i>.Loading),
                guard: (m: Fetch) =&gt; m.hasRetriesLeft })
  retry() { this.retries++ }</span>
<span data-on={{if (eq this.ran "load") "true"}}>  <i class="f">@invoke</i>(<i class="n">FetchState</i>.Loading, {
    onDone: <i class="n">FetchState</i>.Done,
    onError: <i class="n">FetchState</i>.Failed })
  <i class="k">async</i> load(signal: AbortSignal) {
    this.user = <i class="k">await</i> api.<i class="k">get</i>(signal)
  }</span>
<span data-on={{if (eq this.ran "slow") "true"}}>  <i class="f">@after</i>(<i class="n">3000</i>, { <i class="k">from</i>: <i class="n">Attempt</i>.First,
                 to: <i class="n">Attempt</i>.Retrying })
  slow() {}</span>}</pre>
      <div class="a dots sy-side" style={{this.scale}}>
        <div class="sy-chart">
          <svg viewBox="0 0 580 580" width="580" height="580" aria-hidden="true">
            <circle cx="60" cy="58" r="7" fill="var(--ft)" />
            <Edge @d="M67 58H102" @tip="translate(103 58)" />
            <Edge @d="M164 82V148" @tip="translate(164 149) rotate(90)" />
            <g class="sy-loading" data-on={{if (matches this.fetch FetchState.Loading) "true"}}>
              <rect x="60" y="150" width="330" height="150" rx="16" fill="var(--f2)" />
              <text x="80" y="178">Loading</text>
            </g>
            <text x="80" y="284" class="sy-mono">invokes load()</text>
            <Edge @d="M202 232H254" @tip="translate(255 232)" />
            <Edge @d="M140 300V404" @tip="translate(140 405) rotate(90)" />
            <Edge @d="M310 300V404" @tip="translate(310 405) rotate(90)" />
            <Edge @d="M370 430H470V226H392" @tip="translate(391 226) rotate(180)" />
            <Box
              @x={{104}}
              @y={{34}}
              @w={{120}}
              @h={{48}}
              @text="Idle"
              @on={{matches this.fetch FetchState.Idle}}
            />
            <Box
              @x={{84}}
              @y={{206}}
              @w={{118}}
              @h={{52}}
              @text="First"
              @on={{matches this.fetch Attempt.First}}
            />
            <Box
              @x={{256}}
              @y={{206}}
              @w={{112}}
              @h={{52}}
              @text="Retrying"
              @on={{matches this.fetch Attempt.Retrying}}
            />
            <Box
              @x={{80}}
              @y={{406}}
              @w={{120}}
              @h={{48}}
              @text="Done"
              @on={{matches this.fetch FetchState.Done}}
            />
            <Box
              @x={{250}}
              @y={{406}}
              @w={{120}}
              @h={{48}}
              @text="Failed"
              @on={{matches this.fetch FetchState.Failed}}
            />
            <text x="482" y="341" class="sy-mono">if retries</text>
            <text x="482" y="358" class="sy-mono">are left</text>
            <text x="60" y="520" class="sy-mono">npx switchyard diagram fetch.ts</text>
            <text x="60" y="545" class="sy-hint">You are the API and the clock. Use an event on the
              chart.</text>
          </svg>
          <Button
            @variant="outline"
            class="sy-event sy-fetch"
            disabled={{not (can this.fetch "fetch")}}
            {{on "click" (fn this.use "fetch" (send this.fetch "fetch"))}}
          >fetch</Button>
          <Button
            @variant="outline"
            class="sy-event sy-slow"
            aria-label="3 seconds go by"
            disabled={{not (matches this.fetch Attempt.First)}}
            {{on "click" (fn this.use "slow" this.wait)}}
          >3 s</Button>
          <Button
            @variant="outline"
            class="sy-event sy-done"
            aria-label="done: the API answers"
            disabled={{not (matches this.fetch FetchState.Loading)}}
            {{on "click" (fn this.use "load" this.answer)}}
          >done</Button>
          <Button
            @variant="outline"
            class="sy-event sy-error"
            aria-label="error: the API fails"
            disabled={{not (matches this.fetch FetchState.Loading)}}
            {{on "click" (fn this.use "load" this.fail)}}
          >error</Button>
          <Button
            @variant="outline"
            class="sy-event sy-retry"
            disabled={{not (can this.fetch "retry")}}
            {{on "click" (fn this.use "retry" (send this.fetch "retry"))}}
          >retry</Button>
          <p class="a mo m sy-context" aria-live="polite">
            user:
            {{shown this.fetch.user}}<br />
            retries:
            {{this.fetch.retries}}
            of
            {{MAX_RETRIES}}
          </p>
          <Button @variant="outline" class="a sy-again" {{on "click" this.again}}>new Fetch()</Button>
        </div>
      </div>
    </Frame>
  </template>
}
