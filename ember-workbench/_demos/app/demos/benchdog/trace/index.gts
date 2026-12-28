// The picture of the trace page: the flame graph of a failed order, its logs, and the panel of the
// span that the person chose.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import Frame from '../../../shared/frame.gts'
import Elsewhere from '../bd/elsewhere.gts'
import { CHARGE, TRACE_ID, logs, releasesByKey, spans } from '../bd/failed-order.ts'
import LogGrid from '../bd/log-grid.gts'
import { settings } from '../bd/settings.ts'
import SpanPanel from '../bd/span-panel.gts'
import { TraceModel, durationText } from '../bd/trace-model.ts'
import TraceView from '../bd/trace-view.gts'
import '../bd/bd.css'
import './style.css'

const time = (epochMs: number) => {
  const iso = new Date(epochMs).toISOString()
  return `${iso.slice(0, 10)} ${iso.slice(11, 23)}`
}

export default class TraceDemo extends Component {
  readonly trace = new TraceModel(spans)
  readonly logs = logs
  readonly start = time(this.trace.startEpochMs)
  readonly total = durationText(this.trace.totalMs)
  @tracked selected = CHARGE

  constructor(owner: ConstructorParameters<typeof Component>[0], args: object) {
    super(owner, args)
    settings.reset()
  }

  get node() {
    return this.trace.node(this.selected) ?? this.trace.root!
  }

  select = (id: string) => (this.selected = id)

  <template>
    <Frame @a="#23994c" @at="#86c79d" @label="A trace" class="bd bd-16 tr">
      <header>
        <h1 class="bd-mono">POST api.stripe.com/v1/tokens
          <span class="bd-svc" style="--c: var(--bd-svc-2)"><i
              aria-hidden="true"
            ></i>shop-web</span>
          <span class="bd-pill" data-tone="error">200 ·
            {{this.trace.errors.length}}
            error spans</span></h1>
        <ul class="bd-trace-facts">
          <li><b>{{this.total}}</b> total</li>
          <li><b>{{this.trace.spanCount}}</b> spans</li>
          <li><b>6</b> services</li>
          <li>{{this.start}}</li>
          <li>Release <b>1.2</b></li>
          <li class="bd-mono">{{TRACE_ID}}</li>
          <li class="tr-replay">
            <Elsewhere @text="Watch the replay">
              The session replay opens at the start of this span. This demo has no replay.
            </Elsewhere>
            at the span
            {{this.node.name}}
          </li>
          <li class="tr-sample">Sample data</li>
        </ul>
      </header>
      <div class="tr-box">
        <section aria-label="Views of the trace">
          <TraceView @trace={{this.trace}} @selected={{this.selected}} @onSelect={{this.select}} />
        </section>
        <SpanPanel
          @node={{this.node}}
          @logs={{this.logs}}
          @replayId="replay-checkout"
          @releases={{releasesByKey}}
        />
      </div>
      <h2>Logs</h2>
      <div class="tr-logs"><LogGrid @logs={{this.logs}} /></div>
    </Frame>
  </template>
}
