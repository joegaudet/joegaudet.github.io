// The dialog-demo example of the guide, open at the start as in the picture. Save keeps the profile.
import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { on } from '@ember/modifier'
import { Button, Dialog, Field, FieldGroup, Input, Label, toast } from '@ember-joinery/ember'
import Stage from '../_kit/stage.gts'

export default class DialogDemo extends Component {
  @tracked open = true
  @tracked name = 'Pedro Duarte'
  @tracked username = '@peduarte'

  setOpen = (open: boolean) => (this.open = open)

  save = (event: SubmitEvent) => {
    event.preventDefault()
    const data = new FormData(event.target as HTMLFormElement)
    this.name = String(data.get('name'))
    this.username = String(data.get('username'))
    this.open = false
    toast.success('Profile saved', { description: `${this.name}, ${this.username}` })
  }

  <template>
    <Stage>
      <Dialog @open={{this.open}} @onOpenChange={{this.setOpen}} as |d|>
        <Button @variant="outline" {{d.trigger}}>Open Dialog</Button>
        <d.Content class="sm:max-w-sm">
          <d.Header>
            <d.Title>Edit profile</d.Title>
            <d.Description>
              Make changes to your profile here. Click save when you're done.
            </d.Description>
          </d.Header>
          <form id="profile" {{on "submit" this.save}}>
            <FieldGroup>
              <Field>
                <Label for="name-1">Name</Label>
                <Input id="name-1" name="name" @defaultValue={{this.name}} />
              </Field>
              <Field>
                <Label for="username-1">Username</Label>
                <Input id="username-1" name="username" @defaultValue={{this.username}} />
              </Field>
            </FieldGroup>
          </form>
          <d.Footer>
            <Button @variant="outline" {{d.close}}>Cancel</Button>
            <Button type="submit" form="profile">Save changes</Button>
          </d.Footer>
        </d.Content>
      </Dialog>
    </Stage>
  </template>
}
