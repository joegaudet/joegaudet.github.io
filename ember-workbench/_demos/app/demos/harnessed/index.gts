// The first thing on the Harnessed site: a harness class, a form, and a run of the harness on it.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { on } from '@ember/modifier'
import { modifier } from 'ember-modifier'
import { Button, Input, Switch } from '@ember-joinery/ember'
import Frame from '../../shared/frame.gts'
import { CODE } from './code.ts'
import './style.css'

type Step = 'email' | 'password' | 'submit'
type Result = 'waits' | 'runs' | 'passed' | 'failed'

const calm = matchMedia('(prefers-reduced-motion: reduce)')
/** These runners need Node or a browser of their own, so the page cannot run them. */
const OTHERS = [
  { name: 'Playwright', where: 'Chromium' },
  { name: 'Cypress', where: 'Chrome' },
  { name: 'QUnit', where: 'Ember' },
]
const is = (a: unknown, b: unknown) => a === b

export default class HarnessedDemo extends Component {
  @tracked email = 'ada@example.com'
  @tracked password = 'hunter2'
  @tracked result: Result = 'passed'
  @tracked step: Step | null = null
  @tracked time: number | null = null
  @tracked error = ''
  @tracked message = ''
  @tracked isRenamed = false
  #root: HTMLElement | null = null

  root = modifier((element: HTMLElement) => {
    this.#root = element
  })

  setEmail = (value: string): void => {
    this.email = value
  }

  setPassword = (value: string): void => {
    this.password = value
  }

  setRenamed = (value: boolean): void => {
    this.isRenamed = value
    this.result = 'waits'
    this.error = ''
  }

  submit = (event: Event): void => {
    event.preventDefault()
    this.message = this.email && this.password ? `Signed in as ${this.email}` : 'Write both fields'
  }

  isOn = (step: string): boolean => step !== '' && step === this.step

  get isRunning(): boolean {
    return this.result === 'runs'
  }

  run = async (): Promise<void> => {
    if (this.isRunning || !this.#root) return
    this.result = 'runs'
    this.email = this.password = this.message = this.error = ''
    this.time = null
    const [{ dom }, { userEvent }, { LoginFormHarness }] = await Promise.all([
      import('@harnessed-ts/dom'),
      import('@testing-library/user-event'),
      import('./login-form.harness.ts'),
    ])
    const start = performance.now()
    const user = userEvent.setup({ delay: calm.matches ? null : 45 })
    const form = new LoginFormHarness(dom({ user, container: this.#root }))
    form.onStep = step => (this.step = step)
    try {
      await form.signInAs('ada@example.com', 'hunter2')
      const text = await form.message()
      if (text !== 'Signed in as ada@example.com') throw new Error(`The form shows "${text}"`)
      this.result = 'passed'
    } catch (error) {
      this.result = 'failed'
      this.error = (error instanceof Error ? error.message : String(error)).split('\n')[0]!
    }
    this.time = Math.round(performance.now() - start)
    this.step = null
  }

  <template>
    <Frame @a="#8558ea" @at="#bca3f3" @label="A harness class and its run" class="hn">
      <pre class="f0 hn-code">{{#each CODE as |line|}}<span
            data-on={{this.isOn line.step}}
          >{{line.html}}</span>{{/each}}</pre>
      <div class="hn-right">
        <div class="hn-top" {{this.root}}>
          <form data-testid="login-form" novalidate {{on "submit" this.submit}}>
            <h2>Sign in</h2>
            <div class="hn-box" data-on={{is this.step "email"}}>
              <Input
                aria-label="Email"
                type="text"
                autocomplete="off"
                @value={{this.email}}
                @onValueChange={{this.setEmail}}
              /><span aria-hidden="true">email</span>
            </div>
            <div class="hn-box" data-on={{is this.step "password"}}>
              <Input
                aria-label="Password"
                type="password"
                autocomplete="off"
                data-1p-ignore
                data-lpignore="true"
                @value={{this.password}}
                @onValueChange={{this.setPassword}}
              /><span aria-hidden="true">password</span>
            </div>
            <div class="r hn-send">
              <div class="hn-box" data-on={{is this.step "submit"}}>
                <Button type="submit">{{if this.isRenamed "Continue" "Sign in"}}</Button>
                <span aria-hidden="true">submit</span>
              </div>
              <p class="s" role="status">{{this.message}}</p>
            </div>
          </form>
        </div>
        <div class="r sb lt hn-call">
          <span class="mo s">form.signInAs('ada@example.com', 'hunter2')</span>
          <Button @size="sm" disabled={{this.isRunning}} {{on "click" this.run}}>Run</Button>
        </div>
        <div class="g lt hn-row" data-result={{this.result}}>
          <span class="hn-mark" aria-hidden="true">{{if (is this.result "failed") "✕" "✓"}}</span>
          <span><b class="q">Testing Library</b> <span class="m">in this page</span></span>
          <span class="mo m" role="status">{{this.result}}{{#if this.time}},
              {{this.time}}
              ms{{/if}}</span>
        </div>
        {{#if this.error}}
          <p class="no mo hn-error">{{this.error}}</p>
        {{/if}}
        {{#each OTHERS as |runner|}}
          <div class="g lt hn-row" data-result="none">
            <span class="hn-mark" aria-hidden="true">·</span>
            <span><b class="q">{{runner.name}}</b> <span class="m">{{runner.where}}</span></span>
            <span class="mo m">not run here</span>
          </div>
        {{/each}}
        <label class="r lt hn-rename">
          <Switch @size="sm" @checked={{this.isRenamed}} @onCheckedChange={{this.setRenamed}} />
          <span class="s">Rename the button to “Continue”, then run it again</span>
        </label>
      </div>
    </Frame>
  </template>
}
