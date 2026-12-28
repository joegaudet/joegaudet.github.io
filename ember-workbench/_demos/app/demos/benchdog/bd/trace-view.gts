// The three views of one trace, with the tools over them: the flame graph, the waterfall and the span
// list. The trace page and the first demo of the site use it.
import Component from '@glimmer/component'
import { cached, tracked } from '@glimmer/tracking'
import { on } from '@ember/modifier'
import { Input } from '@ember-joinery/ember'
import FlameGraph from './flame-graph.gts'
import Segmented from './segmented.gts'
import ServiceLegend from './service-legend.gts'
import SpanList from './span-list.gts'
import TraceWaterfall from './trace-waterfall.gts'
import { errorPaths, matchSpans, type TraceModel } from './trace-model.ts'

const VIEWS = [
  { value: 'flame', label: 'Flame graph' },
  { value: 'waterfall', label: 'Waterfall' },
  { value: 'list', label: 'Span list' },
]
const eq = (a: unknown, b: unknown) => a === b

export default class TraceView extends Component<{
  Args: { trace: TraceModel; selected: string; onSelect: (id: string) => void }
}> {
  @tracked view = 'flame'
  @tracked query = ''
  @tracked errorsOnly = false
  @tracked critical = false
  @tracked from = 0
  @tracked to = 0

  /** The spans at full colour, or `null` when no span is dimmed. */
  @cached
  get kept(): Set<string> | null {
    const { trace } = this.args
    const sets: Set<string>[] = []
    if (this.query.trim()) sets.push(matchSpans(trace, this.query))
    if (this.errorsOnly) sets.push(errorPaths(trace))
    const [first] = sets
    return first ? new Set([...first].filter(id => sets.every(set => set.has(id)))) : null
  }

  get matches(): string {
    return this.kept ? `${this.kept.size} of ${this.args.trace.spanCount} spans` : ''
  }

  get spans() {
    return this.args.trace.nodes.map(node => node.span)
  }

  get zoomed(): boolean {
    return this.to > this.from
  }

  setView = (view: string) => (this.view = view)
  find = (event: Event) => (this.query = (event.target as HTMLInputElement).value)
  toggleErrors = (event: Event) => (this.errorsOnly = (event.target as HTMLInputElement).checked)
  toggleCritical = (event: Event) => (this.critical = (event.target as HTMLInputElement).checked)

  zoom = (from: number, to: number) => {
    this.from = from
    this.to = to
  }

  zoomOut = () => this.zoom(0, 0)

  <template>
    <div class="bd-trace-tools">
      <Segmented
        aria-label="View"
        @value={{this.view}}
        @options={{VIEWS}}
        @onChange={{this.setView}}
      />
      <Input
        type="search"
        class="bd-trace-find"
        placeholder="service:shop-api status:error duration:>100ms"
        aria-label="Find a span"
        value={{this.query}}
        {{on "input" this.find}}
      />
      <label><input type="checkbox" checked={{this.errorsOnly}} {{on "change" this.toggleErrors}} />
        Errors only</label>
      <label><input type="checkbox" checked={{this.critical}} {{on "change" this.toggleCritical}} />
        Critical path</label>
      {{#if this.matches}}<span class="bd-muted" role="status">{{this.matches}}</span>{{/if}}
      {{#if this.zoomed}}
        <button type="button" class="bd-elsewhere" {{on "click" this.zoomOut}}>Show the full trace</button>
      {{/if}}
    </div>
    <ServiceLegend @services={{@trace.services}} />
    <div class="bd-trace-view">
      {{#if (eq this.view "flame")}}
        <FlameGraph
          @trace={{@trace}}
          @selected={{@selected}}
          @onSelect={{@onSelect}}
          @from={{this.from}}
          @to={{this.to}}
          @onZoom={{this.zoom}}
          @dimmed={{this.kept}}
          @critical={{this.critical}}
        />
      {{else if (eq this.view "list")}}
        <SpanList @trace={{@trace}} @onSelect={{@onSelect}} />
      {{else}}
        <TraceWaterfall
          @spans={{this.spans}}
          @selected={{@selected}}
          @onSelect={{@onSelect}}
          @critical={{this.critical}}
          @controls={{true}}
        />
      {{/if}}
    </div>
  </template>
}
