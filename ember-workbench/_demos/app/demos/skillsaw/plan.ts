// The words of a real plan of Skillsaw: skillsaw/examples/skillsaw (the one-pager, the PRD and
// ADR-0001 of the coverage command). The page plays the interview; no agent runs.
export type Output = 'page' | 'text' | 'tab'
export type Transport = 'call' | 'reporter' | 'none'

export interface Option<T extends string> {
  value: T
  label: string
  text: string
  recommended?: boolean
}

export const OUTPUTS: Option<Output>[] = [
  {
    value: 'page',
    label: 'Text and a page',
    text: 'Counts in the terminal, and one HTML page that shows the chart.',
    recommended: true,
  },
  { value: 'text', label: 'Terminal text only', text: 'The same lines as coverage().report().' },
  {
    value: 'tab',
    label: 'A design page tab',
    text: 'Only for machines that have a design folder.',
  },
]

export const TRANSPORTS: Option<Transport>[] = [
  {
    value: 'call',
    label: 'A write call in the test',
    text: 'It works in each runner. It is one new line in a test file.',
    recommended: true,
  },
  {
    value: 'reporter',
    label: 'A Vitest reporter',
    text: 'No change to a test file, but QUnit in a browser gets nothing.',
  },
]

export interface Item {
  id: string
  text: string
}

export function requirements(output: Output, transport: Transport | null): Item[] {
  return [
    { id: 'FR-1', text: 'A coverage object gives its report as data' },
    {
      id: 'FR-2',
      text:
        transport === 'reporter'
          ? 'A Vitest reporter writes one merged report file'
          : 'In a Node process, the writer writes one report file for each coverage object',
    },
    ...(transport === 'reporter'
      ? []
      : [{ id: 'FR-3', text: 'In a browser page, the writer gives the data to the runner' }]),
    { id: 'FR-4', text: 'The command prints the text report' },
    { id: 'FR-5', text: 'The command merges the files of one machine as a union' },
    ...(output === 'text'
      ? []
      : [
          {
            id: 'FR-8',
            text:
              output === 'page'
                ? 'The command writes the coverage page'
                : 'The design page shows the coverage in a tab',
          },
        ]),
  ]
}

export function workItems(output: Output, transport: Transport | null): Item[] {
  return [
    { id: 'WI-1', text: 'The coverage object gives its report as data' },
    transport === 'reporter'
      ? { id: 'WI-2', text: 'A Vitest reporter writes the report file' }
      : { id: 'WI-2', text: 'writeCoverage writes report files in Node runners' },
    ...(transport === 'reporter'
      ? []
      : [{ id: 'WI-3', text: 'Browser runs give their data to the runner' }]),
    { id: 'WI-4', text: 'switchyard coverage reads, merges and prints' },
    ...(output === 'text'
      ? []
      : [
          {
            id: 'WI-5',
            text:
              output === 'page'
                ? 'switchyard coverage --html writes the page'
                : 'The design page gets a coverage tab',
          },
        ]),
  ]
}
