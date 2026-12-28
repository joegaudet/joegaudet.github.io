// The machine of the code panel. The person who uses the demo is the API and the clock: a request
// waits for `api.answer()` or `api.fail()`, and the three seconds of `@after` are on a manual clock.
import { tracked } from '@glimmer/tracking'
import {
  after,
  history,
  invoke,
  Machine,
  manualClock,
  State,
  transition,
} from '@switchyard-ts/core'

export class Attempt extends State {
  declare private readonly brand: never
  static First = Attempt.of('first')
  static Retrying = Attempt.of('retrying')
}

export class FetchState extends State<Attempt> {
  declare private readonly brand: never
  static Idle = FetchState.of('idle')
  static Loading = FetchState.of('loading', { children: Attempt, history: 'shallow' })
  static Done = FetchState.of('done')
  static Failed = FetchState.of('failed')
}

export const api = {
  answer: (): void => {},
  fail: (): void => {},
  get(signal: AbortSignal): Promise<string> {
    return new Promise((resolve, reject) => {
      api.answer = () => resolve('Mina Okafor')
      api.fail = () => reject(new Error('503'))
      signal.addEventListener('abort', api.fail)
    })
  },
}

export const MAX_RETRIES = 3

export class Fetch extends Machine<FetchState> {
  static override clock = manualClock()

  @tracked user?: string
  @tracked retries = 0

  get hasRetriesLeft(): boolean {
    return this.retries < MAX_RETRIES
  }

  @transition({ from: FetchState.Idle, to: FetchState.Loading })
  fetch(): void {}

  @transition({
    from: FetchState.Failed,
    to: history(FetchState.Loading),
    guard: (m: Fetch) => m.hasRetriesLeft,
  })
  retry(): void {
    this.retries++
  }

  @invoke(FetchState.Loading, { onDone: FetchState.Done, onError: FetchState.Failed })
  async load(signal: AbortSignal): Promise<void> {
    this.user = await api.get(signal)
  }

  @after(3000, { from: Attempt.First, to: Attempt.Retrying })
  slow(): void {}
}
