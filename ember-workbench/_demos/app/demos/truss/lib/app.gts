// The frame of the control plane mock-ups: the top bar, the sidebar and one of four screens. Each
// demo starts at its own screen. The sidebar opens the other three.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import type { TOC } from '@ember/component/template-only'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import type Owner from '@ember/owner'
import type { ComponentLike } from '@glint/template'
import { Button } from '@ember-joinery/ember'
import Frame from '../../../shared/frame.gts'
import './app.css'

export type ScreenName = 'models' | 'configurator' | 'pipelines' | 'fleet'

const LOAD: Record<ScreenName, () => Promise<{ default: ComponentLike }>> = {
  models: () => import('../screens/models.gts'),
  configurator: () => import('../screens/configurator.gts'),
  pipelines: () => import('../screens/pipelines.gts'),
  fleet: () => import('../screens/fleet.gts'),
}

interface NavItem {
  label: string
  /** The path of the icon, in a box of 24. */
  icon: string
  screen?: ScreenName
  count?: number
}

const NAV: readonly { title: string; items: readonly NavItem[] }[] = [
  {
    title: 'Build',
    items: [
      { label: 'Models', icon: 'M5 21V4h13l-3 5 3 5H5', screen: 'models' },
      {
        label: 'Rules',
        icon: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-6 8c0-3 3-5 6-5s6 2 6 5M16 5a3 3 0 0 1 0 6m2 3c2 1 3 3 3 5',
      },
      {
        label: 'Pipelines',
        icon: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 10c0-4 3-6 7-6s7 2 7 6',
        screen: 'pipelines',
      },
      { label: 'Decision tables', icon: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6l8-3Zm-3 9 2 2 4-4' },
    ],
  },
  {
    title: 'Try',
    items: [
      { label: 'Configurator', icon: 'm3 17 6-7 4 4 8-8', screen: 'configurator' },
      { label: 'Playground', icon: 'M9 3h6m-5 0v6L5 20h14L14 9V3M8 15h8' },
    ],
  },
  {
    title: 'Run',
    items: [
      { label: 'Solves', icon: 'M12 4 2.5 20h19L12 4Zm0 6v5m0 2v.5' },
      { label: 'Rule runs', icon: 'M3 5h18v14H3V5Zm7 4 5 3-5 3V9Z' },
      { label: 'Events', icon: 'M3 6h9M7 12h10M12 18h9' },
      { label: 'Schedules', icon: 'M4 5h16M4 10h16M4 15h16M4 20h10', screen: 'fleet' },
      { label: 'Alerts', icon: 'M6 16V11a6 6 0 0 1 12 0v5l2 2H4l2-2Zm4 5h4' },
    ],
  },
  {
    title: 'Govern',
    items: [
      { label: 'Runtimes', icon: 'M5 11h14v10H5V11Zm3 0V7a4 4 0 0 1 8 0v4' },
      { label: 'Change requests', icon: 'm4 13 5 5L20 6' },
    ],
  },
]

const Mark: TOC<object> = <template>
  <svg class="ts-mark" viewBox="0 0 64 64" aria-hidden="true">
    <rect width="64" height="64" rx="14" fill="#9a3412" />
    <path
      d="M17 24h30M11 43h42M11 43l7-19 7 19 7-19 7 19 7-19 7 19"
      fill="none"
      stroke="#ffedd5"
      stroke-width="3.5"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <circle cx="32" cy="24" r="4.5" fill="#fbbf24" />
  </svg>
</template>

const NavIcon: TOC<{ Args: { path: string } }> = <template>
  <svg class="ts-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={{@path}} /></svg>
</template>

export default class TrussApp extends Component<{
  Args: { name: ScreenName; screen: ComponentLike }
}> {
  nav = NAV
  @tracked name = this.args.name
  @tracked screen = this.args.screen

  constructor(owner: Owner, args: { name: ScreenName; screen: ComponentLike }) {
    super(owner, args)
    // A demo has no application. Joinery asks the owner for its services, and it finds none.
    Object.assign(owner, { lookup: () => undefined, factoryFor: () => undefined })
  }

  open = async (name: ScreenName): Promise<void> => {
    const { default: screen } = await LOAD[name]()
    this.name = name
    this.screen = screen
    window.scrollTo(0, 0)
  }

  isHere = (name: ScreenName): boolean => this.name === name

  <template>
    <Frame @a="#b04a20" @at="#d49b84" @label="Truss control plane" class="ts">
      <header class="r lb ts-top"><Mark /><b>Truss</b></header>
      <nav class="lr ts-nav" aria-label="Screens">
        {{#each this.nav key="title" as |group|}}
          <div class="ts-group">
            <p class="ts-over">{{group.title}}</p>
            {{#each group.items key="label" as |item|}}
              {{#if item.screen}}
                <Button
                  @variant="ghost"
                  class="ts-item"
                  aria-current={{if (this.isHere item.screen) "page"}}
                  {{on "click" (fn this.open item.screen)}}
                ><NavIcon @path={{item.icon}} />{{item.label}}</Button>
              {{else}}
                <span class="ts-item ts-off"><NavIcon @path={{item.icon}} />{{item.label}}</span>
              {{/if}}
            {{/each}}
          </div>
        {{/each}}
        <div class="lt ts-foot">
          <p class="ts-over">Environment</p>
          <p class="r ts-env"><span class="d"></span>Staging</p>
          <p class="r ts-you"><span class="ts-avatar">Y</span>you<span
              class="ts-role"
            >Admin</span></p>
        </div>
      </nav>
      <section class="ts-main">
        <div class="ts-page"><this.screen /></div>
      </section>
    </Frame>
  </template>
}
