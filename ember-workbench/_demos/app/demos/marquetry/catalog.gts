// The catalog of the app: the four parts that a model can use, and the component of each part. They
// are Joinery components.
import type { TOC } from '@ember/component/template-only'
import { fn } from '@ember/helper'
import { htmlSafe } from '@ember/template'
import { ChartContainer, ChartTooltipContent } from '@ember-joinery/chart'
import { Select, Skeleton as Line, Table } from '@ember-joinery/ember'
import { defineCatalog } from '@ember-marquetry/core'
import {
  defineRegistry,
  type FallbackSignature,
  type MarquetryComponentSignature,
  type SkeletonSignature,
} from '@ember-marquetry/ember'
import { z } from 'zod'
import { ORDERS, STATUS_COLOR, STATUSES, usd, type Status } from '../../shared/shop.ts'
import { REGIONS } from './state.ts'

const byRegion = z.record(z.string(), z.array(z.number()))
const card = z.strictObject({ title: z.string() })
const select = z.strictObject({ label: z.string(), value: z.string() })
const barChart = z.strictObject({ title: z.string(), data: byRegion, region: z.string() })
const table = z.strictObject({ rows: byRegion, region: z.string() })

export const catalog = defineCatalog({
  components: {
    Card: { description: 'A box with a title.', props: card, children: true },
    Select: { description: 'A choice of the region.', props: select },
    BarChart: { description: 'The number of orders of each status.', props: barChart },
    Table: { description: 'The newest orders.', props: table },
  },
})

type Part<T extends z.ZodType> = TOC<MarquetryComponentSignature<z.output<T>>>

const config = { orders: { label: 'Orders' } }
const margin = { top: 32, right: 0, bottom: 0, left: 0 }
const radius = [7, 7, 3, 3] as const
const bars = ({ data, region }: z.output<typeof barChart>) =>
  STATUSES.map((status, index) => ({
    status,
    orders: data[region]?.[index] ?? 0,
    fill: STATUS_COLOR[status],
  }))
const ordersOf = ({ rows, region }: z.output<typeof table>) =>
  ORDERS.filter(({ id }) => rows[region]?.includes(id))
const dot = (status: Status) => htmlSafe(`color: ${STATUS_COLOR[status]}`)

const CardPart: Part<typeof card> = <template>
  <div class="bx mq-card" ...attributes>
    <p class="q">{{@props.title}}</p>
    {{yield}}
  </div>
</template>

const SelectPart: Part<typeof select> = <template>
  <div class="mq-select" ...attributes>
    <Select @value={{@props.value}} @onValueChange={{fn @update "value"}} as |s|>
      <s.Trigger aria-label={{@props.label}}><s.Value /></s.Trigger>
      <s.Content>
        {{#each REGIONS as |region|}}
          <s.Item @value={{region.value}}>{{region.label}}</s.Item>
        {{/each}}
      </s.Content>
    </Select>
  </div>
</template>

const BarChartPart: Part<typeof barChart> = <template>
  <ChartContainer @config={{config}} class="mq-chart" ...attributes as |chart|>
    <chart.BarChart @data={{bars @props}} @margin={{margin}} @title={{@props.title}} as |c|>
      <c.XAxis @dataKey="status" @tickLine={{false}} @axisLine={{false}} @tickMargin={{8}} />
      <c.ChartTooltip @cursor={{false}} @content={{component ChartTooltipContent}} />
      <c.Bar @dataKey="orders" @barSize={{46}} @radius={{radius}} as |bar|>
        <bar.LabelList @position="top" @offset={{9}} @class="mq-value" @fontSize={{13}} />
      </c.Bar>
    </chart.BarChart>
  </ChartContainer>
</template>

const TablePart: Part<typeof table> = <template>
  <div class="lt mq-table" ...attributes>
    <Table aria-label="The newest orders" as |t|>
      <t.Body>
        {{#each (ordersOf @props) as |order|}}
          <t.Row>
            <t.Cell class="m num">{{order.id}}</t.Cell>
            <t.Cell>{{order.item}}</t.Cell>
            <t.Cell><span class="r"><span
                  class="d"
                  style={{dot order.status}}
                ></span>{{order.status}}</span></t.Cell>
            <t.Cell class="num mq-end">{{usd order.total}}</t.Cell>
          </t.Row>
        {{/each}}
      </t.Body>
    </Table>
  </div>
</template>

export const registry = defineRegistry(catalog, {
  Card: CardPart,
  Select: SelectPart,
  BarChart: BarChartPart,
  Table: TablePart,
})

/** The place of a part that did not arrive. */
export const Skeleton: TOC<SkeletonSignature> = <template>
  <div class="lt mq-wait" data-part={{@id}} role="status" aria-busy="true" ...attributes>
    <span class="sr">{{@label}}</span>
    <Line /><Line /><Line />
  </div>
</template>

/** The place of a part that is not in the catalog. */
export const Fallback: TOC<FallbackSignature> = <template>
  <p class="lt no mq-unknown" role="note" ...attributes>
    Not rendered: this part is not in the catalog.
  </p>
</template>
