// The sample of the Benchdog pictures: one order that fails, because the card is declined. 16 spans in
// 5 services and the Stripe API, 4 log records, and the code of the release. The data is of the demo
// of the dashboard (apps/dashboard/app/demo-failed-order.ts).
import type { CodeFrame, CodeLine, LogRecord, SpanRecord } from '@benchdog-ts/core'
import type { ReleaseCode, StoredReleaseCode } from './code-links.ts'

export const TRACE_ID = '7bf92f3577b34da6a3ce929d0e0e4736'
const START = Date.parse('2026-12-05T22:35:16.667Z')
const RELEASE = '1.2'

const code = (name: string, file: string, line: number) => ({
  'code.function.name': name,
  'code.file.path': file,
  'code.line.number': String(line),
})

type Span = [
  id: string,
  parent: string,
  service: string,
  name: string,
  kind: string,
  /** The start and the length, in ms. */
  at: number,
  ms: number,
  attributes?: Record<string, string>,
  error?: string,
]

const SPANS: Span[] = [
  [
    '01',
    '',
    'shop-web',
    'click [data-test-place-order]',
    'Internal',
    0,
    3500,
    {
      'feature_flag.new-checkout': 'two-step',
      ...code('placeOrder', 'app/checkout/checkout.ts', 84),
    },
  ],
  [
    '02',
    '01',
    'shop-web',
    'POST /orders',
    'Client',
    2100,
    1290,
    {
      'http.request.method': 'POST',
      'http.response.status_code': '402',
      'url.full': 'https://shop.example/orders',
    },
    'HTTP 402',
  ],
  [
    '03',
    '02',
    'shop-api',
    'OrdersController#create',
    'Server',
    2120,
    1250,
    {
      'http.request.method': 'POST',
      'http.route': '/orders',
      'http.response.status_code': '402',
      'feature_flag.new-checkout': 'two-step',
      ...code('OrdersController#create', 'app/controllers/orders_controller.rb', 43),
    },
    'Stripe::CardError',
  ],
  [
    '05',
    '03',
    'shop-api',
    'PaymentService.charge',
    'Internal',
    2190,
    1115,
    code('PaymentService#charge', 'app/services/payment_service.rb', 20),
    'PaymentDeclined',
  ],
  [
    '06',
    '03',
    'shop-api',
    'SELECT products',
    'Client',
    2130,
    9,
    {
      'db.system.name': 'postgresql',
      'db.query.text': 'SELECT * FROM products WHERE id IN ($1, $2)',
    },
  ],
  [
    '07',
    '03',
    'shop-api',
    'GET /recs',
    'Client',
    2140,
    48,
    { 'http.request.method': 'GET', 'http.response.status_code': '200' },
  ],
  [
    '08',
    '07',
    'shop-recs',
    'GET /recs',
    'Server',
    2143,
    42,
    { 'http.route': '/recs', ...code('recommendations', 'recs/api.py', 31) },
  ],
  ['09', '08', 'shop-recs', 'redis GET', 'Client', 2145, 3, { 'db.system.name': 'redis' }],
  [
    '0a',
    '08',
    'shop-recs',
    'SELECT similar_items',
    'Client',
    2150,
    32,
    { 'db.system.name': 'postgresql' },
  ],
  [
    '0b',
    '03',
    'shop-api',
    'INSERT audit_log',
    'Client',
    3330,
    8,
    { 'db.system.name': 'postgresql' },
  ],
  [
    '0c',
    '03',
    'shop-api',
    'PaymentFailedJob send',
    'Producer',
    3340,
    3,
    { 'messaging.system': 'sidekiq' },
  ],
  [
    '0d',
    '0c',
    'shop-worker',
    'PaymentFailedJob process',
    'Consumer',
    3400,
    150,
    {
      'messaging.system': 'sidekiq',
      ...code('PaymentFailedJob#perform', 'app/jobs/payment_failed_job.rb', 12),
    },
  ],
  [
    '0e',
    '0d',
    'shop-worker',
    'POST /email',
    'Client',
    3460,
    70,
    { 'http.request.method': 'POST', 'http.response.status_code': '202' },
  ],
  [
    '0f',
    '0e',
    'shop-notify',
    'POST /email',
    'Server',
    3465,
    60,
    { 'http.route': '/email', ...code('sendEmail', 'src/routes/email.ts', 22) },
  ],
  [
    '04',
    '05',
    'shop-api',
    'Stripe charge',
    'Client',
    2200,
    1100,
    { 'server.address': 'api.stripe.com', 'http.response.status_code': '402' },
    'card_declined',
  ],
  [
    '10',
    '01',
    'shop-web',
    'POST api.stripe.com/v1/tokens',
    'Client',
    2000,
    320,
    { 'http.request.method': 'POST', 'http.response.status_code': '200' },
  ],
]

export const spanId = (id: string) => `7a000000000000${id}`
export const CHARGE = spanId('05')

const iso = (ms: number) => new Date(START + ms).toISOString()
const resource = (service: string) => ({ 'service.name': service, 'service.version': RELEASE })

export const spans: SpanRecord[] = SPANS.map(
  ([id, parent, service, name, kind, at, ms, attributes, error]) => ({
    timestamp: iso(at),
    traceId: TRACE_ID,
    spanId: spanId(id),
    parentSpanId: parent ? spanId(parent) : '',
    name,
    kind,
    serviceName: service,
    durationNs: ms * 1_000_000,
    statusCode: error ? 'Error' : 'Unset',
    statusMessage: error ?? '',
    attributes: attributes ?? {},
    resource: resource(service),
  }),
)

const context = (start: number, hit: number, lines: string[]) => ({ start, hit, lines })

export const CARD_ERROR_FRAMES: CodeFrame[] = [
  {
    function: 'placeOrder',
    file: 'app/checkout/checkout.ts',
    line: 88,
    inApp: true,
    context: context(85, 88, [
      "const res = await fetch('/orders', { method: 'POST', body })",
      'if (!res.ok) {',
      '  const { code, message } = await res.json()',
      '  throw new CardError(message, { code })',
      '}',
    ]),
  },
]

const CHARGE_CODE = context(24, 27, [
  '      amount: order.total_cents, currency: order.currency,',
  '      payment_method: order.payment_method_id, confirm: true)',
  '  rescue Stripe::CardError => e',
  '    raise PaymentDeclined.new(order, e.code)',
  '  end',
])

const GEMS = '/usr/local/bundle/gems/'
export const DECLINED_FRAMES: CodeFrame[] = [
  {
    function: 'PaymentService#charge',
    file: 'app/services/payment_service.rb',
    line: 27,
    inApp: true,
    context: CHARGE_CODE,
  },
  {
    function: 'OrdersController#create',
    file: 'app/controllers/orders_controller.rb',
    line: 48,
    inApp: true,
  },
  ...Array.from({ length: 23 }, (_, i): CodeFrame => {
    const pack = i < 15
    return {
      function: pack ? 'process_action' : 'request',
      file: `${GEMS}${pack ? 'actionpack-8.1.0/lib/action_controller/metal.rb' : 'stripe-12.0.0/lib/stripe/api_requestor.rb'}`,
      line: 200 + i,
      inApp: false,
    }
  }),
]

const log = (
  span: string,
  at: number,
  level: 'INFO' | 'WARN' | 'ERROR',
  service: string,
  body: string,
  attributes: Record<string, string>,
): LogRecord => ({
  timestamp: iso(at),
  traceId: TRACE_ID,
  spanId: spanId(span),
  severityText: level,
  severityNumber: { INFO: 9, WARN: 13, ERROR: 17 }[level],
  serviceName: service,
  body,
  eventName: '',
  attributes,
  resource: resource(service),
})

/** The newest record first. */
export const logs: LogRecord[] = [
  log('02', 3400, 'ERROR', 'shop-web', 'CardError: Your card was declined.', {
    'exception.type': 'CardError',
    'exception.message': 'Your card was declined.',
    'exception.stacktrace':
      'CardError: Your card was declined.\n    at placeOrder (app/checkout/checkout.ts:88:11)',
    'benchdog.frames': JSON.stringify(CARD_ERROR_FRAMES),
  }),
  log('04', 3310, 'ERROR', 'shop-api', 'Stripe::CardError: Your card was declined.', {
    'exception.type': 'Stripe::CardError',
    'exception.message': 'Your card was declined.',
    'exception.stacktrace':
      'Stripe::CardError: Your card was declined.\n  app/services/payment_service.rb:27:in `charge`',
    'benchdog.frames': JSON.stringify(DECLINED_FRAMES),
    ...code('PaymentService#charge', 'app/services/payment_service.rb', 27),
  }),
  log(
    '05',
    3280,
    'WARN',
    'shop-api',
    'Card declined for order 10481',
    code('PaymentService#charge', 'app/services/payment_service.rb', 26),
  ),
  log(
    '03',
    2125,
    'INFO',
    'shop-api',
    'Started POST "/orders" for 203.0.113.7',
    code('OrdersController#create', 'app/controllers/orders_controller.rb', 43),
  ),
]

const REPOSITORY = {
  repositoryUrl: 'https://github.com/alder/shop',
  commit: '3f9a2c1d8e7b6a5c4d3e2f1a0b9c8d7e6f5a4b3c',
}
const map = (service: string, from: string, to: string): StoredReleaseCode => ({
  ...REPOSITORY,
  release: RELEASE,
  service,
  pathMaps: [{ from, to }],
})

/** The repository, the commit and the path map of each service in the release. */
export const releases: StoredReleaseCode[] = [
  map('shop-web', 'app/', 'web/src/'),
  map('shop-api', 'app/', 'api/app/'),
  map('shop-worker', 'app/', 'api/app/'),
  map('shop-recs', 'recs/', 'recs/'),
  map('shop-notify', 'src/', 'notify/src/'),
]

export const releaseOf = (service: string): ReleaseCode | null =>
  releases.find(release => release.service === service) ?? null

/** As the span panel takes them: `<service>@<release>`. */
export const releasesByKey: Record<string, ReleaseCode> = Object.fromEntries(
  releases.map(release => [`${release.service}@${RELEASE}`, release]),
)

export interface CodeFile {
  file: string
  service: string
  lines: CodeLine[]
}

/** The lines of a file that have telemetry: the spans, the errors and the logs that start there. */
export function codeOf(search: string): CodeFile | null {
  const records = [
    ...spans.map(span => ({ span, log: null, service: span.serviceName, at: span.attributes })),
    ...logs.map(record => ({
      span: null,
      log: record,
      service: record.serviceName,
      at: record.attributes,
    })),
  ].filter(record => {
    const file = record.at['code.file.path'] ?? ''
    return file !== '' && search !== '' && (file === search || file.endsWith(`/${search}`))
  })
  const first = records[0]
  if (!first) return null
  const lines = new Map<number, CodeLine & { ms: number[] }>()
  for (const { span, log: record, service, at } of records) {
    const number = Number(at['code.line.number'])
    const line = lines.get(number) ?? {
      line: number,
      function: at['code.function.name'] ?? '',
      service,
      spans: 0,
      p95Ms: 0,
      errors: 0,
      issues: [],
      logs: {},
      newestTraceId: TRACE_ID,
      ms: [],
    }
    lines.set(number, line)
    if (span) {
      line.spans++
      line.ms.push(span.durationNs / 1e6)
      line.p95Ms = line.ms.sort((a, b) => a - b)[Math.ceil(line.ms.length * 0.95) - 1] ?? 0
    } else if (record?.attributes['exception.type']) {
      line.errors++
      line.issues = [record.attributes['exception.type']]
      line.context = CHARGE_CODE
    } else if (record) {
      line.logs[record.severityText] = (line.logs[record.severityText] ?? 0) + 1
    }
  }
  return {
    file: first.at['code.file.path'] ?? '',
    service: first.service,
    lines: [...lines.values()].sort((a, b) => a.line - b.line),
  }
}
