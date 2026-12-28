// The till.yml of the drawing, and the stores that it points at. The stores are simulated: they are
// providers of @till-ts/core with fixed values. The parser and the check are the real ones.
import {
  jsonField,
  type Provider,
  type Reference,
  type Resolution,
  type Scheme,
} from '@till-ts/core'
import {
  contextFor,
  parseManifest,
  resolveEnvironment,
  type KeyResult,
  type ManifestError,
} from '@till-ts/core/manifest'

export const MANIFEST = `version: 1

environments:
  development: { local: true }
  # staging: {}
  production: {}

keys:
  DATABASE_URL:
    kind: secret
    type: url
    development: postgres://localhost/acme_dev
    production: aws-sm://acme/production/app#database_url

  STRIPE_SECRET_KEY:
    kind: secret
    development: op://Acme Dev/Stripe/secret_key
    production: aws-sm://acme/production/app#stripe_secret_key

  CHECKOUT_MODE:
    kind: public
    type: enum
    values: [hosted, embedded]
    default: hosted

  STRIPE_PUBLISHABLE_KEY:
    kind: public
    development: op://Acme Dev/Stripe/publishable_key
    production: op://Acme/Stripe/publishable_key

  WEB_CONCURRENCY:
    kind: server
    type: int
    default: 2
    production: 4
`

/** Values that no screen shows. The demo shows only if each one is there and has its type. */
const AWS: Record<string, string> = {
  'acme/production/app': JSON.stringify({
    database_url: 'postgres://app@db.internal/acme',
    stripe_secret_key: 'simulated-value',
  }),
}
const OP = [
  'Acme Dev/Stripe/secret_key',
  'Acme Dev/Stripe/publishable_key',
  'Acme/Stripe/publishable_key',
]

function store(scheme: Scheme, name: string, read: (raw: string) => Resolution): Provider {
  const all = async (references: Reference[]) =>
    new Map(references.map(({ raw }) => [raw, read(raw)] as const))
  return { scheme, name, resolve: all, describe: all }
}

const missing = (message: string): Resolution => ({
  ok: false,
  error: { code: 'not_found', message },
})

const providers = {
  'aws-sm': store('aws-sm', 'AWS Secrets Manager', raw => {
    const [id = '', field] = raw.replace('aws-sm://', '').split('#')
    const text = AWS[id]
    if (text === undefined) return missing(`AWS Secrets Manager has no secret "${id}"`)
    return field ? jsonField(text, field, id) : { ok: true, value: text, version: '1' }
  }),
  op: store('op', '1Password', raw =>
    OP.includes(raw.replace('op://', ''))
      ? { ok: true, value: 'simulated-value', version: '1' }
      : missing(`1Password has no item "${raw.replace('op://', '')}"`),
  ),
}

const STORES: Record<string, string> = { 'aws-sm': 'AWS Secrets Manager', op: '1Password' }

export interface Row {
  name: string
  kind: string
  ok: boolean
  from: string
}

export interface Report {
  rows: Row[]
  errors: readonly ManifestError[]
  environments: string[]
  stores: number
}

const reason = (key: KeyResult): string =>
  key.error?.message ?? key.invalid ?? 'no value in this environment, and no default'

const from = ({ source }: KeyResult): string =>
  source.type === 'reference'
    ? (STORES[source.reference.scheme] ?? source.reference.scheme)
    : source.type === 'literal'
      ? 'till.yml'
      : source.type

/** What `till check -e <environment>` does: it parses, reads the stores and checks each type. */
export async function check(text: string, name: string): Promise<Report> {
  const parsed = parseManifest(text)
  const none = { rows: [], environments: [], stores: 0 }
  if (!parsed.ok) return { ...none, errors: parsed.errors }
  const environments = parsed.manifest.environments.map(environment => environment.name)
  const environment = parsed.manifest.environments.find(entry => entry.name === name)
  if (!environment)
    return {
      ...none,
      environments,
      errors: [{ code: 'E', message: `There is no environment "${name}".` } as ManifestError],
    }
  const result = await resolveEnvironment(
    parsed.manifest,
    environment,
    providers,
    contextFor(environment, {}),
  )
  const order = ['DATABASE_URL', 'STRIPE_SECRET_KEY', 'STRIPE_PUBLISHABLE_KEY', 'CHECKOUT_MODE']
  const rank = (row: Row) => order.indexOf(row.name) + 1 || 99
  const rows = result.keys.map(key => {
    const ok = key.status === 'ok' || key.status === 'none'
    return { name: key.key.name, kind: key.key.kind, ok, from: ok ? from(key) : reason(key) }
  })
  return {
    rows: rows.sort((a, b) => rank(a) - rank(b)),
    errors: [],
    environments,
    stores: result.stores.length,
  }
}

interface Token {
  text: string
  kind: string
}
const TOKENS = /(#.*$)|^(\s*)([\w-]+)(?=:)|((?:aws-sm|op):\/\/.*$)|(\b\d+$)/gm

/** The colours of the drawing: names, references and numbers. */
export function colour(text: string): Token[] {
  const tokens: Token[] = []
  let at = 0
  for (const match of text.matchAll(TOKENS)) {
    if (match.index > at) tokens.push({ text: text.slice(at, match.index), kind: '' })
    const [whole, comment, space, name] = match
    if (space) tokens.push({ text: space, kind: '' })
    tokens.push({
      text: name ?? whole,
      kind: comment
        ? 'c'
        : name
          ? /^(type|default)$/.test(name)
            ? 'k'
            : 'f'
          : match[4]
            ? 't'
            : 'n',
    })
    at = match.index + whole.length
  }
  tokens.push({ text: text.slice(at), kind: '' })
  return tokens
}
