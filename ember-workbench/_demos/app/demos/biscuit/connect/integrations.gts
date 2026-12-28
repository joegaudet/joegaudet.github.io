// The connect flow: `<BiscuitConnect>` with two connectors. OAuth opens a simulated sign-in page.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { BiscuitConnect } from '@biscuit-ts/ember'
import type { Backend } from '../lib/backend.ts'
import Shell, { type NavItem } from '../lib/shell.gts'
import SignIn from '../lib/sign-in.gts'

const NAV: NavItem[] = [
  { label: 'Dashboard' },
  { label: 'Shipments' },
  { label: 'Carriers' },
  { label: 'Invoices' },
  { label: 'Admin', kind: 'head' },
  { label: 'Settings' },
  { label: 'Workspace', kind: 'sub' },
  { label: 'Integrations', kind: 'sub', here: true },
  { label: 'Members', kind: 'sub' },
  { label: 'Billing', kind: 'sub' },
]
const CRUMBS = ['Settings', 'Workspace', 'Integrations']

export default class Integrations extends Component<{ Args: { backend: Backend } }> {
  nav = NAV
  crumbs = CRUMBS
  @tracked signIn: { connector: string; kind: 'user' | 'install' } | undefined

  navigate = (url: string): void => {
    const [connector, kind] = new URL(url).pathname.split('/').slice(-2)
    this.signIn = { connector: connector!, kind: kind === 'install' ? 'install' : 'user' }
  }

  close = (): void => {
    this.signIn = undefined
  }

  allow = async (): Promise<void> => {
    const { signIn } = this
    this.signIn = undefined
    if (signIn) await this.args.backend.signIn(signIn.connector, signIn.kind)
  }

  <template>
    <Shell
      @backend={{@backend}}
      @nav={{this.nav}}
      @crumbs={{this.crumbs}}
      @title="Integrations"
      @lead="Connect the tools of your team. The dispatch agent reads them to answer questions about loads."
    >
      <div class="bl-narrow"><BiscuitConnect @navigate={{this.navigate}} /></div>
      <p class="bl-label">Do not paste a real token here. Any text works as a token.</p>
      <SignIn
        @connector={{this.signIn.connector}}
        @onAllow={{this.allow}}
        @onClose={{this.close}}
      />
    </Shell>
  </template>
}
