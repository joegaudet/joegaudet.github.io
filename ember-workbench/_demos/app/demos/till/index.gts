// The first thing on the Till site: a manifest that you can edit, and its check.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { on } from '@ember/modifier'
import type Owner from '@ember/owner'
import { Button, ToggleGroup } from '@ember-joinery/ember'
import Frame from '../../shared/frame.gts'
import { MANIFEST, check, colour, type Report } from './manifest.ts'
import './style.css'

const GOOD = '#stripe_secret_key'
const BAD = '#stripe_key'
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const kindClass = (kind: string) => (kind === 'secret' ? 'wa' : 's')

export default class TillDemo extends Component {
  @tracked text = MANIFEST
  @tracked environment = 'production'
  @tracked report: Report | null = null
  #run = 0

  constructor(owner: Owner, args: object) {
    super(owner, args)
    void this.check()
  }

  async check(): Promise<void> {
    const run = ++this.#run
    const { text, environment } = this
    // Not in the render: the report changes a value that the render reads.
    await Promise.resolve()
    const report = await check(text, environment)
    if (run === this.#run && !this.isDestroying) this.report = report
  }

  get tokens() {
    return colour(this.text)
  }

  get good(): number {
    return this.report?.rows.filter(row => row.ok).length ?? 0
  }

  get passes(): boolean {
    const { report } = this
    return report !== null && report.errors.length === 0 && this.good === report.rows.length
  }

  get isBroken(): boolean {
    return !this.text.includes(GOOD)
  }

  get environmentName(): string {
    return capital(this.environment)
  }

  edit = (event: Event): void => {
    this.text = (event.target as HTMLTextAreaElement).value
    void this.check()
  }

  choose = (name: string): void => {
    if (!name) return
    this.environment = name
    void this.check()
  }

  breakIt = (): void => {
    this.text = this.isBroken ? this.text.replace(BAD, GOOD) : this.text.replace(GOOD, BAD)
    if (this.isBroken && !this.text.includes(BAD)) this.text = MANIFEST
    void this.check()
  }

  <template>
    <Frame @a="#bd8514" @at="#dbbc7e" @label="A Till manifest and its check" class="tl">
      <section class="f0 tl-file" aria-label="till.yml">
        <div class="r sb lb tl-bar">
          <h2 class="mo">till.yml</h2><span class="m">edit it</span>
        </div>
        <div class="tl-scroll">
          <div class="tl-editor">
            <pre aria-hidden="true">{{#each this.tokens as |token|}}<i
                  class={{token.kind}}
                >{{token.text}}</i>{{/each}}</pre>
            <textarea
              aria-label="till.yml"
              spellcheck="false"
              autocomplete="off"
              autocapitalize="off"
              wrap="off"
              value={{this.text}}
              {{on "input" this.edit}}
            ></textarea>
          </div>
        </div>
      </section>
      <section class="tl-check" aria-label="Check">
        <div class="r sb lb tl-bar">
          <h2 class="mo">till check -e {{this.environment}}</h2>
          {{#if this.report}}
            <span class="q {{if this.passes 'ok' 'no'}}" role="status">exit
              {{if this.passes "0" "1"}}</span>
          {{/if}}
        </div>
        {{#if this.report.errors.length}}
          <p class="s tl-text">The manifest is not valid.</p>
          {{#each this.report.errors as |error|}}
            <div class="g lt tl-row">
              <span class="no" aria-hidden="true">✕</span>
              <span><span class="mo">{{error.path}}</span><span
                  class="no tl-from"
                >{{error.message}}</span></span>
              <span class="mo m">{{error.code}}</span>
            </div>
          {{/each}}
        {{else if this.report}}
          <p class="s tl-text">{{this.environmentName}}
            has
            {{this.report.rows.length}}
            keys in
            {{this.report.stores}}
            {{if (this.isOne this.report.stores) "store" "stores"}}.</p>
          {{#each this.report.rows key="name" as |row|}}
            <div class="g lt tl-row">
              {{#if row.ok}}
                <svg
                  class="ok"
                  width="15"
                  height="15"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  role="img"
                  aria-label="passes"
                ><path d="M3 8.6 6.4 12 13 4.6" /></svg>
              {{else}}
                <svg
                  class="no"
                  width="15"
                  height="15"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  role="img"
                  aria-label="does not pass"
                ><path d="M4 4l8 8M12 4l-8 8" /></svg>
              {{/if}}
              <span><span class="mo tl-name">{{row.name}}</span><span
                  class="tl-from {{if row.ok 'm' 'no'}}"
                >{{row.from}}</span></span>
              <span class="tl-kind {{kindClass row.kind}}">{{row.kind}}</span>
            </div>
          {{/each}}
          <div class="lt tl-sum">
            <b class="q {{if this.passes 'ok' 'no'}}">{{this.good}}
              of
              {{this.report.rows.length}}
              keys pass.</b>
            <p class="s">Till printed no value.</p>
          </div>
        {{/if}}
        <div class="tl-try">
          <ToggleGroup
            @type="single"
            @size="sm"
            @variant="outline"
            @value={{this.environment}}
            @onValueChange={{this.choose}}
            aria-label="Environment"
            as |g|
          >
            <g.Item @value="development">development</g.Item>
            <g.Item @value="production">production</g.Item>
          </ToggleGroup>
          <Button @size="sm" @variant="outline" {{on "click" this.breakIt}}>{{if
              this.isBroken
              "Repair the reference"
              "Break a reference"
            }}</Button>
          <p class="m">The check is the real one. The stores are simulated.</p>
        </div>
      </section>
    </Frame>
  </template>

  isOne = (count: number) => count === 1
}
