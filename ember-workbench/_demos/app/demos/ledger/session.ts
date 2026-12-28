// A Ledger server in this page (the memory store and the rewards registry of the Ledger repository),
// and the Ledger client for it. The first commands make the stream of the drawing.
import { commandRef, InspectorModel, LedgerClient, MemoryTopics } from '@ledger-ts/ember'
import type { LedgerResult } from '@ledger-ts/ember'
import { createCommandsClient } from '@scribe-ts/commands-client'
import { DemoServer, dovetailPublisher } from './server.js'

export const ACCOUNT = 'ada+cafe'
export const STREAM = `pointsAccount-${ACCOUNT}`
const ORIGIN = 'https://ledger.invalid'
const EXPIRY = '2027-12-12T00:00:00.000Z'

export interface Sent {
  command: string
  arguments: Record<string, unknown>
  clientId: string
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

export class Session {
  readonly topics = new MemoryTopics()
  readonly #server = new DemoServer({ publisher: dovetailPublisher(this.topics) })
  #queue: Promise<unknown> = Promise.resolve()
  /** The time that an async command is in the queue. */
  #delay = 0
  /** Gets the HTTP status and the result status of the first answer to each command. */
  onAnswer?: (http: number, status: string) => void
  readonly client: LedgerClient
  readonly model: InspectorModel

  constructor() {
    const fetch = this.#fetch
    this.client = new LedgerClient({
      commands: createCommandsClient({ baseUrl: `${ORIGIN}/scribe`, fetch }),
      baseUrl: `${ORIGIN}/ledger`,
      fetch,
      topics: this.topics,
    })
    this.model = new InspectorModel(() => this.client)
  }

  /** The server in the page takes one request at a time. */
  #inTurn<T>(work: () => Promise<T>): Promise<T> {
    const run = this.#queue.then(work, work)
    this.#queue = run.catch(() => undefined)
    return run
  }

  #fetch = async (request: Request): Promise<Response> => {
    const headers = new Headers(request.headers)
    headers.set('x-demo-user', 'admin')
    const response = await this.#inTurn(() => this.#server.fetch(new Request(request, { headers })))
    if (request.method === 'POST') {
      const run = (await response.clone().json()) as {
        data?: { attributes?: { result?: { status?: string } } }
      }
      this.onAnswer?.(response.status, run.data?.attributes?.result?.status ?? 'pending')
      void wait(this.#delay).then(() => this.#inTurn(() => this.#server.settle()))
    }
    return response
  }

  async send({ command, arguments: args, clientId }: Sent): Promise<LedgerResult> {
    const result = await this.client.run(
      commandRef(command),
      args,
      { points_account: ACCOUNT },
      { clientId },
    )
    await this.#inTurn(() => this.#server.settle())
    await this.model.select(STREAM)
    return result
  }

  static async start(): Promise<Session> {
    const session = new Session()
    const first: [string, Record<string, unknown>][] = [
      ['points.open_account', {}],
      ['points.earn', earn('order-1042', 240)],
      ['points.redeem', { redemptionId: 'r-88', points: 100 }],
      ['points.redeem', { redemptionId: 'r-89', points: 500 }],
    ]
    for (const [name, args] of first) {
      const command = sent(name, args)
      await session.send(command)
      // This command comes two times, and the stream has it one time.
      if (name === 'points.earn') await session.send(command)
    }
    session.#delay = 600
    return session
  }
}

export const earn = (reference: string, points: number) => ({
  reference,
  points,
  source: 'purchase',
  expiryTime: EXPIRY,
})

export const sent = (command: string, args: Record<string, unknown>): Sent => ({
  command,
  arguments: args,
  clientId: crypto.randomUUID(),
})
