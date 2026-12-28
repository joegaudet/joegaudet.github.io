import type { Topics } from '@ledger-ts/ember/client'

export class DemoServer {
  constructor(options: { publisher: unknown })
  readonly fetch: (request: Request) => Promise<Response>
  /** Runs the consumers until they read no message, so the async commands get their results. */
  settle(): Promise<void>
}
export function dovetailPublisher(topics: Topics): unknown
