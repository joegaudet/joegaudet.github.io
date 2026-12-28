// A recorded stream: the lines that a model sent for the prompt, and the text that the panel shows
// for each line. No model runs in this demo.
import type { PatchOp } from '@ember-marquetry/core'
import type { State } from './state.ts'

export interface Line {
  patch: PatchOp
  /** The line with line breaks. "…" is in the place of the props that the panel does not show. */
  text: string
  /** What comes after this line. */
  next: string
}

const element = (id: string, value: object): PatchOp => ({
  op: 'add',
  path: `/elements/${id}`,
  value,
})

export const PROMPT = 'Show me the orders of the west region'

export const LINES: Line[] = [
  {
    patch: { op: 'add', path: '/root', value: 'page' },
    text: '{"op":"add","path":"/root","value":"page"}',
    next: 'The region is next',
  },
  {
    patch: { op: 'add', path: '/state/region', value: 'west' },
    text: '{"op":"add","path":"/state/region","value":"west"}',
    next: 'The card is next',
  },
  {
    patch: element('page', {
      type: 'Card',
      props: { title: 'Orders by status' },
      children: ['region', 'chart', 'table'],
    }),
    text: `{"op":"add","path":"/elements/page","value":{
  "type":"Card",
  "props":{"title":"Orders by status"},
  "children":["region","chart","table"]}}`,
    next: 'The select is next',
  },
  {
    patch: element('region', {
      type: 'Select',
      props: { label: 'Region', value: { $bind: '/region' } },
    }),
    text: `{"op":"add","path":"/elements/region","value":{
  "type":"Select","props":{"label":"Region",
  "value":{"$bind":"/region"}}}}`,
    next: 'The chart is next',
  },
  {
    patch: element('chart', {
      type: 'BarChart',
      props: {
        title: 'Orders by status',
        data: { $state: '/counts' },
        region: { $state: '/region' },
      },
    }),
    text: `{"op":"add","path":"/elements/chart","value":{
  "type":"BarChart","props":{ … }}}`,
    next: 'The table is next',
  },
  {
    patch: element('table', {
      type: 'Table',
      props: { rows: { $state: '/orders' }, region: { $state: '/region' } },
    }),
    text: `{"op":"add","path":"/elements/table","value":{
  "type":"Table","props":{ … }}}`,
    next: 'Done',
  },
]

/** The number of lines in the first paint: all but the table. */
export const FIRST = 5

/** A line that asks for a part that is not in the catalog. It takes the place of the table. */
export const UNKNOWN: Line = {
  patch: element('table', { type: 'Iframe', props: { src: 'https://example.com' } }),
  text: `{"op":"add","path":"/elements/table","value":{
  "type":"Iframe","props":{ … }}}`,
  next: 'No Iframe in the catalog',
}

/** The data comes from the app, not from the model. */
export const DATA: State = {
  counts: {
    west: [4, 10, 16, 8, 19],
    east: [7, 5, 9, 12, 14],
    north: [2, 8, 6, 3, 11],
  },
  orders: {
    west: [1042, 1041, 1040],
    east: [1039, 1038, 1037],
    north: [1036, 1035, 1034],
  },
}
