// The first thing on the Veneer site: a request of a server, the answer of the sidecar, and the page.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { htmlSafe } from '@ember/template'
import type Owner from '@ember/owner'
import { Button } from '@ember-joinery/ember'
import Frame from '../../shared/frame.gts'
import Post from './post.gts'
import { argsOf, render, type RenderRequest, type RenderResult } from './sidecar.ts'
import './style.css'

const SERVERS = [
  { name: 'Rails', call: 'render_veneer(props: { post: @post })' },
  { name: 'Django', call: 'veneer_django.render(request, {"post": post})' },
  { name: 'Laravel', call: "Veneer::render($request, ['post' => $post])" },
  { name: 'FastAPI', call: 'await veneer_fastapi.render(request, {"post": post})' },
  { name: 'Node', call: 'veneer.render(c, { post })' },
]
const LANGUAGES = ['en', 'fr', 'de', 'es']
/** Ember drops the first new line of a <pre>. */
const OPEN = '{\n'
const is = (a: unknown, b: unknown) => a === b
const json = (text: string) => JSON.stringify(text)
const width = (text: string) => htmlSafe(`width: ${Math.max(text.length, 2) + 0.3}ch`)

export default class VeneerDemo extends Component {
  @tracked server = SERVERS[0]!
  @tracked hasCall = false
  @tracked title = 'Ship the spike'
  @tracked language = 'en'
  @tracked result: RenderResult | null = null
  @tracked isLive = false

  constructor(owner: Owner, args: object) {
    super(owner, args)
    queueMicrotask(() => this.render())
  }

  get request(): RenderRequest {
    return {
      url: '/posts/42',
      headers: { 'accept-language': this.language },
      props: { post: { id: 42, title: this.title } },
    }
  }

  get page() {
    return htmlSafe(this.result?.body ?? '')
  }

  get post() {
    return argsOf(this.request)
  }

  get body(): string {
    const body = (this.result?.body ?? '').replace(/ class="[^"]*"/g, '')
    const end = body.indexOf('</h1>') + 5
    return json(`${body.slice(0, end)}…`)
  }

  render = (): void => {
    this.result = render(this.request)
    this.isLive = false
  }

  choose = (server: (typeof SERVERS)[number]): void => {
    this.server = server
    this.hasCall = true
    this.render()
  }

  setTitle = (event: Event): void => {
    this.title = (event.target as HTMLInputElement).value
    this.render()
  }

  setLanguage = (event: Event): void => {
    this.language = (event.target as HTMLSelectElement).value
    this.render()
  }

  load = (): void => {
    this.isLive = !this.isLive
  }

  <template>
    <Frame @a="#d23b32" @at="#e6938e" @label="One render contract for five servers" class="vn">
      <nav class="f0 vn-servers" aria-label="Your server">
        <p>Your server</p>
        {{#each SERVERS as |server|}}
          <button
            type="button"
            aria-pressed={{if (is server this.server) "true" "false"}}
            {{on "click" (fn this.choose server)}}
          >{{server.name}}</button>
        {{/each}}
      </nav>
      <div class="ll lr vn-contract">
        <p class="vn-title">RenderRequest</p>
        {{! prettier-ignore }}
        <pre>{{OPEN}}  <i class="f">"url"</i>: <i class="t">"/posts/42"</i>,
  <i class="f">"headers"</i>: {{"{"}} <i class="f">"accept-language"</i>: <i class="t">"<select aria-label="Language" {{on "change" this.setLanguage}}>{{#each LANGUAGES as |language|}}<option selected={{is language this.language}}>{{language}}</option>{{/each}}</select>"</i> {{"}"}},
  <i class="f">"props"</i>: {{"{"}}
    <i class="f">"post"</i>: {{"{"}}
      <i class="f">"id"</i>: <i class="n">42</i>,
      <i class="f">"title"</i>: <i class="t">"<input type="text" aria-label="Title of the post" maxlength="26" spellcheck="false" style={{width this.title}} value={{this.title}} {{on "input" this.setTitle}} />"</i>
    {{"}"}}
  {{"}"}}
{{"}"}}</pre>
        <p class="lt vn-title vn-second">RenderResult</p>
        {{#if this.result}}
          {{! prettier-ignore }}
          <pre>{{OPEN}}  <i class="f">"status"</i>: <i class="n">{{this.result.status}}</i>,
  <i class="f">"head"</i>: <i class="t">{{json this.result.head}}</i>,
  <i class="f">"body"</i>: <i class="t">{{this.body}}</i>,
  <i class="f">"state"</i>: {{"{}"}}
{{"}"}}</pre>
        {{/if}}
      </div>
      <div class="f0 vn-side">
        <section class="bx vn-page" aria-label="The page">
          <div class="r lb sb vn-url">
            <span class="mo s">example.com/posts/42</span><span class="mo ok">200</span>
          </div>
          <div class="vn-post">
            {{#if this.isLive}}
              <Post @title={{this.post.title}} @date={{this.post.date}} @isLive={{true}} />
            {{else}}{{this.page}}{{/if}}
          </div>
        </section>
        <p class="s vn-about">
          {{#if this.hasCall}}
            <code class="mo">{{this.server.call}}</code>
          {{else}}
            The HTML comes from the render sidecar. The host sends the data, so the app does not
            fetch it again.
          {{/if}}
        </p>
        <div class="r vn-foot">
          <Button @size="sm" @variant="outline" {{on "click" this.load}}>{{if
              this.isLive
              "Show the HTML only"
              "Load the Ember app"
            }}</Button>
          <span class="m">The component is real. The servers and the sidecar are simulated.</span>
        </div>
      </div>
    </Frame>
  </template>
}
