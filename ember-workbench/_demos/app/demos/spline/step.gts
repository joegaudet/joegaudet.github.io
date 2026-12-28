// A step of the workflow: an icon, a title, a detail line, its data and its typed ports.
import type { TOC } from '@ember/component/template-only'
import { htmlSafe } from '@ember/template'
import { get } from '@ember/helper'
import { Handle, type NodeProps } from '@spline-ts/ember'
import { KINDS, type Port, type Step } from './model.ts'

/** On a phone the flow goes down, so its ports are at the top and at the bottom of a step. */
const narrow = matchMedia('(width <= 760px)').matches
const IN = narrow ? 'top' : 'left'
const OUT = narrow ? 'bottom' : 'right'

const kindOf = (data: Step['data']) => KINDS[data.kind] ?? KINDS['http']!
const iconStyle = (data: Step['data']) => htmlSafe(`background: ${kindOf(data).color}`)

/** The ports are at the places of the drawing: in the header, or in the middle of a tall step. */
const placed = (data: Step['data'], ports: readonly Port[]) =>
  ports.map((port, index) => {
    if (narrow)
      return { ...port, style: htmlSafe(`left: ${((index + 1) * 100) / (ports.length + 1)}%`) }
    const top = data.rows ? 68 : ports.length > 1 ? 16 + index * 24 : data.note ? 62 : 28
    return { ...port, style: htmlSafe(`top: ${top}px`) }
  })

const StepNode: TOC<{ Args: NodeProps<Step> }> = <template>
  {{#let (kindOf @data) as |kind|}}
    <div class="wf-step" data-kind={{@data.kind}} data-status={{@data.status}}>
      <div class="r wf-head">
        <span class="wf-icon" style={{iconStyle @data}} aria-hidden="true">{{kind.icon}}</span>
        <span class="wf-text">
          <b class="q">{{@data.label}}</b>
          <span class="mo m">{{@data.detail}}</span>
        </span>
      </div>
      {{#each @data.rows as |row|}}
        <div class="r sb lt wf-row">
          <span class="m">{{get row "0"}}</span><span class="num">{{get row "1"}}</span>
        </div>
      {{/each}}
      {{#if @data.note}}<p class="lt wf-note">{{@data.note}}</p>{{/if}}
    </div>
    {{#each (placed @data kind.inputs) as |port|}}
      <Handle @type="target" @position={{IN}} @id={{port.id}} style={{port.style}} />
    {{/each}}
    {{#each (placed @data kind.outputs) as |port|}}
      <Handle @type="source" @position={{OUT}} @id={{port.id}} style={{port.style}}>
        {{#if port.label}}<span
            class="mo wf-port"
            data-port={{port.id}}
          >{{port.label}}</span>{{/if}}
      </Handle>
    {{/each}}
  {{/let}}
</template>

export default StepNode
