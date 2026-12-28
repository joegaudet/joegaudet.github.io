// The product of Brindlemoor, a fictional freight company, around the components of Biscuit. It is
// the dark twin of the screenshots of the landing page.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { on } from '@ember/modifier'
import type { StoredRecord } from '@biscuit-ts/core'
import { BiscuitRecord } from '@biscuit-ts/ember'
import '@biscuit-ts/ember/styles/biscuit.css'
import { Input } from '@ember-joinery/ember'
import Frame from '../../../shared/frame.gts'
import type { Backend } from './backend.ts'
import './shell.css'

export interface NavItem {
  label: string
  kind?: 'head' | 'sub'
  here?: boolean
  count?: number
}

interface Signature {
  Args: {
    backend: Backend
    nav: readonly NavItem[]
    crumbs: readonly string[]
    title: string
    lead: string
  }
  Blocks: { default: [] }
}

export default class Shell extends Component<Signature> {
  @tracked text = ''
  @tracked found: readonly StoredRecord[] = []
  @tracked isLinkOff = false
  isHead = (item: NavItem): boolean => item.kind === 'head'

  /** The search reads the mirror through the real API, as the agent does. */
  search = async (event: Event): Promise<void> => {
    const text = (event.target as HTMLInputElement).value
    this.text = text
    if (!text.trim()) return
    const { records } = await this.args.backend.service.client.query({ search: text, limit: 5 })
    if (text === this.text) this.found = records
  }

  /** The records have the addresses of fake services, so a link of a record goes nowhere. */
  stopLink = (event: MouseEvent): void => {
    if (!(event.target as Element).closest('a')) return
    event.preventDefault()
    this.isLinkOff = true
  }

  close = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || !this.text) return
    event.preventDefault()
    this.text = ''
  }

  <template>
    <Frame @a="#0f766e" @at="#5fd3c6" @label="Brindlemoor" class="bl">
      <header class="bl-bar">
        <span class="bl-brand">
          <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
            <rect width="28" height="28" rx="6" fill="#14b8a6" />
            <path
              d="M7 9l7-4 7 4M7 15l7-4 7 4M7 21l7-4 7 4"
              fill="none"
              stroke="#0b2545"
              stroke-width="2.4"
              stroke-linejoin="round"
              stroke-linecap="round"
            />
          </svg>
          Brindlemoor
        </span>
        <div class="bl-search" role="search">
          <Input
            type="search"
            aria-label="Search the mirror"
            placeholder="Search the mirror, for example webhook"
            value={{this.text}}
            {{on "input" this.search}}
            {{on "keydown" this.close}}
          />
          {{#if this.text}}
            <div class="bl-found" role="status">
              {{#each this.found key="id" as |record|}}
                <BiscuitRecord @record={{record}} />
              {{else}}
                <p>No record has these words.</p>
              {{/each}}
            </div>
          {{/if}}
        </div>
        <span class="bl-user">Mira Kovac<span class="bl-avatar">MK</span></span>
      </header>
      <aside class="bl-nav" aria-hidden="true">
        {{#each @nav key="label" as |item|}}
          {{#if (this.isHead item)}}
            <p class="bl-head">{{item.label}}</p>
          {{else}}
            <p class="bl-item" data-kind={{item.kind}} data-here={{if item.here "true"}}>
              {{#unless item.kind}}<span class="bl-dot"></span>{{/unless}}
              {{item.label}}
              {{#if item.count}}<span class="bl-count">{{item.count}}</span>{{/if}}
            </p>
          {{/if}}
        {{/each}}
      </aside>
      <section class="bl-main" {{on "click" this.stopLink}}>
        <p class="bl-crumbs">{{#each @crumbs as |crumb|}}<span>{{crumb}}</span>{{/each}}</p>
        <h1>{{@title}}</h1>
        <p class="bl-lead">{{@lead}}</p>
        {{yield}}
        {{#if this.isLinkOff}}
          <p class="bl-label bl-off" role="status">
            In your app, this link opens the record in its service. Here the service is fake.
          </p>
        {{/if}}
        <p class="bl-label">
          The components and the runtime are real. The company, the services and the agent are fake,
          and nothing leaves the page.
        </p>
      </section>
    </Frame>
  </template>
}
