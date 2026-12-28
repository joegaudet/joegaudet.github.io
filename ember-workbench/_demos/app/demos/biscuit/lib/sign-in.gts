// The page of a service where a person signs in. It is a simulation: nothing leaves the page.
import Component from '@glimmer/component'
import { on } from '@ember/modifier'
import { Button, Dialog } from '@ember-joinery/ember'

const NAMES: Record<string, string> = {
  github: 'GitHub',
  slack: 'Slack',
  linear: 'Linear',
  notion: 'Notion',
}

export default class SignIn extends Component<{
  Args: { connector: string | undefined; onAllow: () => void; onClose: () => void }
}> {
  get isOpen(): boolean {
    return this.args.connector !== undefined
  }

  get name(): string {
    return NAMES[this.args.connector ?? ''] ?? ''
  }

  setOpen = (open: boolean): void => {
    if (!open) this.args.onClose()
  }

  <template>
    <Dialog @open={{this.isOpen}} @onOpenChange={{this.setOpen}} as |dialog|>
      <dialog.Content>
        <dialog.Header>
          <dialog.Title>Sign in to {{this.name}}</dialog.Title>
          <dialog.Description>
            Simulated. In a real app, the browser goes to the page of
            {{this.name}}
            here, and comes back with the grant.
          </dialog.Description>
        </dialog.Header>
        <dialog.Footer>
          <Button @variant="outline" {{dialog.close}}>Cancel</Button>
          <Button {{on "click" @onAllow}}>Allow</Button>
        </dialog.Footer>
      </dialog.Content>
    </Dialog>
  </template>
}
