// The sample of the first demo: the four flags of Alder and Finch, the trace of one click, and the
// change that waits for a second person. The flags are real Benchdog flags: `evaluate` of
// @benchdog-ts/core decides who gets each one.
import { evaluate, type Flag, type SpanRecord } from '@benchdog-ts/core'

export interface FlagRow {
  flag: Flag
  exposures: number
  changed: string
}

export const FLAGS: FlagRow[] = [
  {
    flag: {
      key: 'new-checkout',
      owner: 'Payments Team',
      enabled: true,
      gates: { percentageOfActors: 25 },
    },
    exposures: 12480,
    changed: '18 min ago',
  },
  {
    flag: { key: 'delivery-map', owner: 'Delivery Team', enabled: true, gates: { boolean: true } },
    exposures: 8102,
    changed: '1 week ago',
  },
  {
    flag: {
      key: 'cut-list-v2',
      owner: 'Workshop Team',
      enabled: true,
      rules: [
        {
          id: 'workshop',
          expression: { Equal: [{ Property: 'team' }, 'workshop'] },
          serve: { variation: 'on' },
        },
        {
          id: 'office',
          expression: { Equal: [{ Property: 'team' }, 'office'] },
          serve: { variation: 'off' },
        },
      ],
      fallthrough: {
        rollout: [
          { variation: 'on', weight: 50_000 },
          { variation: 'off', weight: 50_000 },
        ],
      },
    },
    exposures: 3340,
    changed: '2 days ago',
  },
  {
    flag: { key: 'bulk-approve', owner: 'Payments Team', enabled: false },
    exposures: 0,
    changed: '4 days ago',
  },
]

/** The share of the actors that the flag serves with no rule: 0 to 100. */
export function shareOf(flag: Flag): number {
  if (flag.enabled === false) return 0
  if (flag.gates?.boolean) return 100
  const last = flag.fallthrough
  if (last && 'rollout' in last) {
    const total = last.rollout.reduce((sum, part) => sum + part.weight, 0) || 1
    const on = last.rollout.find(part => part.variation === 'on')?.weight ?? 0
    return Math.round((on / total) * 100)
  }
  return flag.gates?.percentageOfActors ?? 0
}

/** What the flag serves, in the words of the dashboard. */
export function servingText(flag: Flag): string {
  if (flag.enabled === false) return 'Nobody, killed'
  const share = shareOf(flag)
  const rules = flag.rules?.length ?? 0
  if (rules) return `${share}% split, after ${rules} rules`
  if (share >= 100) return 'Everyone'
  return share === 0 ? 'Nobody' : `${share}% of actors`
}

/** The flag with a new share. A flag with rules keeps them, and its split changes. */
export function withShare(flag: Flag, share: number): Flag {
  const next: Flag = { ...flag, enabled: true }
  if (flag.fallthrough) {
    next.fallthrough = {
      rollout: [
        { variation: 'on', weight: share * 1000 },
        { variation: 'off', weight: (100 - share) * 1000 },
      ],
    }
  } else next.gates = share >= 100 ? { boolean: true } : { percentageOfActors: share }
  return next
}

/** 100 sample customers. Each one always gets the same answer, so a ramp only adds people. */
export const ACTORS = Array.from({ length: 100 }, (_, i) => `customer-${1001 + i}`)

export const gets = (flag: Flag, actor: string): boolean =>
  evaluate({ flags: { [flag.key]: flag } }, flag.key, { actor: { id: actor } }, false).value ===
  true

type Span = [
  id: string,
  parent: string,
  name: string,
  service: string,
  kind: string,
  at: number,
  ms: number,
]

const CLICK: Span[] = [
  ['s1', '', 'click Place order', 'shop-web', 'Internal', 0, 412],
  ['s2', 's1', 'POST /orders', 'shop-web', 'Internal', 37, 321],
  ['s3', 's2', 'OrdersController#create', 'shop-api', 'Server', 58, 272],
  ['s4', 's3', 'SELECT stock', 'shop-api', 'Internal', 74, 82],
  ['s5', 's3', 'PaymentService.charge', 'shop-api', 'Internal', 169, 148],
  ['s6', 's5', 'POST /v1/charges', 'api.stripe.com', 'Client', 190, 111],
  ['s7', 's3', 'enqueue EmailJob', 'shop-worker', 'Producer', 305, 107],
]

export const clickSpans: SpanRecord[] = CLICK.map(
  ([spanId, parentSpanId, name, serviceName, kind, at, ms]) => ({
    timestamp: new Date(Date.parse('2026-12-28T10:12:04.000Z') + at).toISOString(),
    traceId: 'c1a5e0f2b7d94e6a8f3b2c1d0e9f8a7b',
    spanId,
    parentSpanId,
    name,
    kind,
    serviceName,
    durationNs: ms * 1_000_000,
    statusCode: 'Unset',
    statusMessage: '',
    attributes: { 'feature_flag.new-checkout': 'on' },
    resource: { 'service.name': serviceName },
  }),
)

export interface Entry {
  who: string
  what: string
  when: string
}

export const AUDIT: Entry[] = [
  { who: 'Ana Silva', what: 'asked to ramp new-checkout to 50%', when: '6 min ago' },
  { who: 'Ana Silva', what: 'set new-checkout to 25% of actors', when: '18 min ago' },
  { who: 'Jo Gray', what: 'set cut-list-v2 to a 50% split', when: '2 days ago' },
  { who: 'Jo Gray', what: 'killed bulk-approve', when: '4 days ago' },
]

export const HEALTH = [
  { flag: 'new-checkout', guard: 'Payment errors', now: '0.4%', limit: '1%' },
  { flag: 'delivery-map', guard: 'Page load, p95', now: '1.9 s', limit: '2.5 s' },
  { flag: 'cut-list-v2', guard: 'Failed jobs', now: '0', limit: '5 in an hour' },
]
