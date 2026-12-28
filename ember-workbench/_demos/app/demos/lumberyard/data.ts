// The pages of the plan, their text, and the first comments. All of it is invented for the demo.
import type { Quote } from './anchor.ts'

export interface Page {
  id: string
  kind: 'PRD' | 'ADR'
  name: string
  title: string
  state: string
  source: string
  paragraphs: string[]
  decision: string
}

export interface Comment {
  by: 'AL' | 'BO' | 'JG'
  text: string
  time: string
}

export interface Thread {
  id: number
  page: string
  quote: Quote
  comments: Comment[]
  isResolved: boolean
}

export const PEOPLE = {
  AL: { name: 'Ana Lima', color: '#2f6fa8' },
  BO: { name: 'Ben Okafor', color: '#a8553a' },
  JG: { name: 'Jo Gray', color: '#5b62c9' },
}

export const PAGES: Page[] = [
  {
    id: 'offline',
    kind: 'PRD',
    name: 'Offline writes',
    title: 'Offline writes',
    state: 'Approved',
    source: 'Product requirements, from the repo',
    paragraphs: [
      'The order desk works on a truck and in a cellar, where there is no network.',
      'A user can change an order offline. The change shows at once.',
    ],
    decision: 'The app tells the user when a change is not on the server yet.',
  },
  {
    id: 'queue',
    kind: 'PRD',
    name: 'Write queue',
    title: 'The write queue',
    state: 'Draft',
    source: 'Product requirements, from the repo',
    paragraphs: [
      'A write that the user makes offline waits in a queue, and goes out when the device is online.',
      'The queue keeps each write in IndexedDB until the server answers it. One tab sends the queue.',
    ],
    decision:
      'A write that the server refuses goes to a list. The user can retry it or discard it.',
  },
  {
    id: 'conflicts',
    kind: 'ADR',
    name: 'Conflict rules',
    title: 'Conflict rules',
    state: 'Accepted',
    source: 'Decision record 4, from the repo',
    paragraphs: [
      'Two people can change one order at the same time. The last write of a field wins.',
      'A note is a shared document, so two people can write in it with no conflict.',
    ],
    decision: 'The server keeps the time of each field, and not of the whole order.',
  },
  {
    id: 'rollout',
    kind: 'PRD',
    name: 'Rollout',
    title: 'Rollout',
    state: 'Draft',
    source: 'Product requirements, from the repo',
    paragraphs: [
      'The shop in Vancouver gets the queue first, for two weeks.',
      'Then each shop gets it, when no write was lost.',
    ],
    decision: 'A flag turns the queue off for one shop, with no new release.',
  },
  {
    id: 'decisions',
    kind: 'ADR',
    name: 'Decisions',
    title: 'Decisions',
    state: 'Accepted',
    source: 'The list of the decision records, from the repo',
    paragraphs: ['Record 3 selects IndexedDB. Record 4 gives the conflict rules.'],
    decision: 'Each decision has one record, and a new record replaces an old one.',
  },
]

const quote = (exact: string, prefix = '', suffix = ''): Quote => ({ exact, prefix, suffix })

export const THREADS: Thread[] = [
  {
    id: 1,
    page: 'queue',
    quote: quote('A write that the user makes offline waits in a queue', '', ', and goes out'),
    comments: [
      { by: 'AL', text: 'What happens if the user closes the tab?', time: '14:02' },
      { by: 'BO', text: 'The next tab takes the lock and sends the queue.', time: '14:05' },
    ],
    isResolved: false,
  },
  {
    id: 2,
    page: 'queue',
    quote: quote('One tab sends the queue.', 'until the server answers it. '),
    comments: [{ by: 'BO', text: 'Name the limit of the queue here.', time: '14:10' }],
    isResolved: false,
  },
  {
    id: 3,
    page: 'conflicts',
    quote: quote('The last write of a field wins.', 'at the same time. '),
    comments: [{ by: 'AL', text: 'Also for the total of an order?', time: '11:31' }],
    isResolved: false,
  },
]

/** What Ben writes back, for each new comment and reply in turn. */
export const ANSWERS = [
  'Good point. I add it to the page.',
  'Yes. I change the text and open a pull request.',
  'I agree. Let us keep it short.',
]
