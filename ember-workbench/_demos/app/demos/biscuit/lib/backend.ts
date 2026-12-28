// A whole Biscuit in the page: the real runtime, connectors, web handler and Ember service. Only
// the services (GitHub, Slack, Linear, Notion) are fake, and no request leaves the page. It comes
// from docs-app/lib/fake/ of Biscuit.
import { setOwner } from '@ember/owner'
import {
  createBiscuit,
  defineConnector,
  memoryStore,
  type Approval,
  type Biscuit,
  type Caller,
  type Connection,
  type ConnectionKind,
  type ConnectionStatus,
  type Connector,
  type MirrorRecord,
} from '@biscuit-ts/core'
import BiscuitService from '@biscuit-ts/ember/services/biscuit'
import { githubConnector, pullRecord } from '@biscuit-ts/github/base'
import { createHandler } from '@biscuit-ts/server'
import { messageRecord, slack } from '@biscuit-ts/slack'

const ORIGIN = 'https://biscuit.invalid'
const CHANNEL = 'C0RELEASES'
const WORKSPACE_URL = 'https://acme.slack.com/'
export const PULL = { connector: 'github', type: 'pull_request', id: 'acme/app#42' } as const

/** The tokens that the demo itself uses. Any other token is a second person or workspace. */
const FIRST = 'fake-first-token'

const pull = {
  id: 4200,
  number: 42,
  state: 'open',
  draft: false,
  title: 'Retry the webhook after a 429',
  body: 'The worker now waits for `Retry-After` and sends the webhook again.',
  html_url: 'https://github.com/acme/app/pull/42',
  created_at: '2026-12-10T15:02:00Z',
  updated_at: '2026-12-11T09:30:00Z',
  user: { login: 'ada', id: 1, type: 'User' },
  base: { ref: 'main', repo: { name: 'app', full_name: 'acme/app' } },
  head: { ref: 'retry-webhook' },
}

/** Linear and Notion have a name and a token here. They have no action and no record. */
const nameOnly = (id: string, name: string, account: string): Connector =>
  defineConnector({
    id,
    name,
    baseUrl: `https://${id}.invalid`,
    auth: [
      {
        type: 'token',
        kind: 'install',
        label: 'API key',
        secrets: [],
        identify: () => Promise.resolve({ account, accountLabel: account }),
      },
    ],
    actions: [],
    types: [],
  })

/** The fake GitHub and the fake Slack: three routes. */
function fakeServices(): typeof fetch {
  let clock = 1797000100
  return async (input, init) => {
    const request = new Request(input, init)
    const { pathname } = new URL(request.url)
    const isFirst = request.headers.get('authorization')?.includes(FIRST) ?? false
    if (pathname === '/user')
      return Response.json({ login: isFirst ? 'ada' : 'mira', id: isFirst ? 1 : 2 })
    if (pathname === '/api/auth.test') {
      const team = isFirst ? 'Acme' : 'Brindlemoor'
      const id = isFirst ? 'T0ACME' : 'T0BRIND'
      return Response.json({
        ok: true,
        url: WORKSPACE_URL,
        team,
        team_id: id,
        user: 'mira',
        user_id: 'U0MIRA',
      })
    }
    if (pathname === '/api/chat.postMessage') {
      const raw = await request.text()
      const isJson = request.headers.get('content-type')?.includes('json') ?? false
      const fields = isJson ? JSON.parse(raw) : Object.fromEntries(new URLSearchParams(raw))
      const body = fields as { channel: string; text: string }
      const ts = `${clock++}.000100`
      const message = { type: 'message', bot_id: 'B0BOT', text: body.text, ts }
      return Response.json({ ok: true, channel: body.channel, ts, message })
    }
    return new Response('There is no such fake route', { status: 404 })
  }
}

export interface Backend {
  biscuit: Biscuit
  service: BiscuitService
  connections: Record<string, Connection>
  /** The agent asks to post in #releases. The policy answers "ask", so the write waits. */
  ask: (text: string) => Promise<Approval>
  /** A person writes in the fake Slack. The mirror gets the message, as from a webhook. */
  say: (text: string) => Promise<void>
  /** The sign-in page of a service says yes. */
  signIn: (connector: string, kind?: ConnectionKind) => Promise<void>
}

/** A connection of the first screen, with the state that a sync worker writes. */
export interface Seed {
  connector: string
  status?: ConnectionStatus
  /** The name and the size of what the mirror holds. */
  resource?: string
  records?: number
}

export interface Options {
  agent?: string
  seeds?: readonly Seed[]
}

export async function createBackend({
  agent = 'scripted-agent',
  seeds = [],
}: Options = {}): Promise<Backend> {
  const caller: Caller = { tenant: 'acme', userId: 'visitor', agent }
  const store = memoryStore()
  const names = seeds.map(({ connector }) => connector)
  const more = [nameOnly('linear', 'Linear', 'Acme'), nameOnly('notion', 'Notion', 'Acme')]
  const biscuit = createBiscuit({
    connectors: [
      githubConnector({ actions: [] }),
      slack,
      ...more.filter(({ id }) => names.includes(id)),
    ],
    store,
    secrets: () => Promise.resolve(undefined),
    fetch: fakeServices(),
    policy: {
      approveWrite: ({ action }) =>
        action.risk === 'public'
          ? { decision: 'ask', reason: 'Other people see this.' }
          : { decision: 'refuse', reason: 'The demo only posts messages.' },
      filterQuery: () => ({}),
    },
    http: { sleep: () => Promise.resolve() },
  })

  const connect = (
    connector: string,
    kind: ConnectionKind,
    accessToken: string,
  ): Promise<Connection> =>
    biscuit.connections.createWithToken(connector, { caller, kind, credentials: { accessToken } })
  const connections: Record<string, Connection> = {
    github: await connect('github', 'user', FIRST),
    slack: await connect('slack', 'install', FIRST),
  }
  for (const { connector, status, resource, records } of seeds) {
    const made = (connections[connector] ??= await connect(connector, 'install', FIRST))
    if (status) connections[connector] = await store.updateConnection('acme', made.id, { status })
    if (!resource) continue
    const phase = status === 'backfill' ? 'backfill' : 'poll'
    await store.setSyncState({ connectionId: made.id, resource, phase, records: records ?? 0 })
  }

  const mirror = (connection: Connection, record: MirrorRecord | undefined): Promise<void> =>
    record ? biscuit.apply(connection, [{ op: 'upsert', record }]) : Promise.resolve()
  const message = (body: Record<string, unknown>) =>
    mirror(connections['slack']!, messageRecord(body, CHANNEL, { workspaceUrl: WORKSPACE_URL }))
  await mirror(connections['github']!, pullRecord(pull))
  await message({
    type: 'message',
    user: 'U0GRACE',
    ts: '1797000000.000100',
    text: `Who can review ${pull.html_url} today?`,
  })

  const handler = createHandler(biscuit, {
    publicUrl: ORIGIN,
    authenticate: () => caller,
    canApprove: () => true,
    canManageConnections: () => true,
  })
  const api: typeof fetch = async (input, init) => {
    const request = new Request(input, init)
    const { pathname } = new URL(request.url)
    // The real route signs the OAuth state with Node, so the demo gives the address itself.
    const start = /\/connections\/([^/]+)\/start$/.exec(pathname)
    if (start) {
      const { kind } = (await request.json()) as { kind?: string }
      return Response.json({ url: `${ORIGIN}/sign-in/${start[1]}/${kind ?? 'user'}` })
    }
    const response = await handler(request)
    // Slack sends an event after a post. The demo writes the same message to the mirror here.
    if (response.ok && pathname.endsWith('/approve')) {
      const { approval } = (await response.clone().json()) as { approval: Approval }
      const result = approval.result as { message?: Record<string, unknown> } | undefined
      if (approval.state === 'approved' && result?.message) await message(result.message)
    }
    return response
  }

  const props = {}
  const owner = { lookup: () => undefined, factoryFor: () => undefined }
  setOwner(props, owner as never)
  const service = BiscuitService.create(props) as BiscuitService
  service.configure({ baseUrl: `${ORIGIN}/biscuit`, fetch: api })

  let clock = 1797003000
  return {
    biscuit,
    service,
    connections,
    ask: async text => {
      const result = await service.run('slack.chat.postMessage', { channel: CHANNEL, text })
      if (result.status !== 'pending') throw new Error('The policy did not ask.')
      return result.approval
    },
    say: text => message({ type: 'message', user: 'U0MIRA', ts: `${clock++}.000100`, text }),
    signIn: async (connector, kind = 'install') => {
      await connect(connector, kind, connector === 'notion' ? FIRST : 'fake-second-token')
      await service.connectionList.reload()
    },
  }
}
