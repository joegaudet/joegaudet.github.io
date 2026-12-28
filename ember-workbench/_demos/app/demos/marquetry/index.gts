// The first thing on the Marquetry site: the lines that a model streams, and the UI that they make.
// The stream is a recording. It stops before the table: go on, play it again, or change the region.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { registerDestructor } from '@ember/destroyable'
import { on } from '@ember/modifier'
import { htmlSafe } from '@ember/template'
import { Button } from '@ember-joinery/ember'
import { emptySpec } from '@ember-marquetry/core'
import { Generation, Render } from '@ember-marquetry/ember'
import Frame from '../../shared/frame.gts'
import { catalog, Fallback, registry, Skeleton } from './catalog.gts'
import { DATA, FIRST, LINES, PROMPT, UNKNOWN, type Line } from './recording.ts'
import './style.css'

const calm = matchMedia('(prefers-reduced-motion: reduce)')
/** The time between two lines. */
const PACE = 550

/** The strings of a line have a colour, as in the drawing. */
const paint = (text: string) => htmlSafe(text.replace(/"[^"]*"/g, '<i class="t">$&</i>'))

/** One run of the stream. It can wait before the last line until the person goes on. */
class Session {
  readonly generation = new Generation({ catalog, spec: { ...emptySpec(), state: DATA } })
  goOn = (): void => {}

  play(lines: Line[], pace: number, hold: boolean): void {
    const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, calm.matches ? 0 : ms))
    const held = new Promise<void>(resolve => (this.goOn = resolve))
    this.generation.run(async function* () {
      for (const [index, { patch }] of lines.entries()) {
        if (hold && index === FIRST) await held
        if (pace > 0) await wait(pace)
        yield `${JSON.stringify(patch)}\n`
      }
    })
  }

  /** A session with the lines of the drawing. */
  static async start(): Promise<Session> {
    const session = new Session()
    session.play(LINES, 0, true)
    while (session.generation.patches.length < FIRST) await new Promise(done => setTimeout(done))
    return session
  }
}

// The first lines are in the UI before the first paint. The next session is ready for Reset.
let ready = await Session.start()
function take(): Session {
  const session = ready
  void Session.start().then(next => (ready = next))
  return session
}

export default class MarquetryDemo extends Component {
  session = take()
  generation = this.session.generation
  @tracked lines: Line[] = LINES
  @tracked waits = true
  /** Each run gets a new `<Render>`, so it starts with the state of the stream. */
  @tracked runs = [{}]

  constructor(owner: never, args: object) {
    super(owner, args)
    // Marquetry asks its owner for a translator. A demo has no application, so there is none.
    ;(owner as { lookup?: () => undefined }).lookup ??= () => undefined
    registerDestructor(this, () => this.generation.abort())
  }

  get shown(): Line[] {
    return this.lines.slice(0, this.generation.patches.length)
  }

  get status(): string {
    return this.shown.at(-1)?.next ?? 'The stream starts'
  }

  goOn = (): void => {
    this.waits = false
    this.session.goOn()
  }

  #play(lines: Line[]): void {
    this.waits = false
    this.lines = lines
    this.runs = [{}]
    this.session.play(lines, PACE, false)
  }

  again = (): void => this.#play(LINES)
  unknown = (): void => this.#play([...LINES.slice(0, FIRST), UNKNOWN])

  <template>
    <Frame @a="#178277" @at="#7fbab4" @label="A UI from a recorded stream" class="mq">
      <div class="a lr mq-left">
        <p class="mq-prompt">{{PROMPT}}</p>
        <p class="r sb mq-title"><b class="q">What the model streams</b><span class="m">Recorded
            stream</span></p>
        {{! prettier-ignore }}
        <pre>{{#each this.shown as |line|}}<span class="mq-line">{{paint line.text}}</span>{{/each}}</pre>
        <div class="a lt r m mq-bar">
          <span class="r" role="status"><span class="d ac"></span>{{this.status}}</span>
          {{#if this.waits}}
            <Button {{on "click" this.goOn}}>Go on</Button>
          {{else}}
            <span class="r mq-buttons">
              <Button
                @variant="outline"
                disabled={{this.generation.isStreaming}}
                {{on "click" this.again}}
              >Play again</Button>
              <Button
                @variant="outline"
                disabled={{this.generation.isStreaming}}
                {{on "click" this.unknown}}
              >Ask for an iframe</Button>
            </span>
          {{/if}}
        </div>
      </div>
      <div class="a dots f0 mq-right">
        {{#each this.runs}}
          <Render
            @spec={{this.generation.spec}}
            @catalog={{catalog}}
            @registry={{registry}}
            @streaming={{this.generation.isStreaming}}
            @Skeleton={{Skeleton}}
            @Fallback={{Fallback}}
          />
        {{/each}}
        <p class="s mq-note">
          The parts come from your own catalog. The model sends data, never code or HTML.
        </p>
      </div>
    </Frame>
  </template>
}
