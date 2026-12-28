import Component from '@glimmer/component'
import { tracked } from '@glimmer/tracking'
import { fn } from '@ember/helper'
import { on } from '@ember/modifier'
import { Button, Card, Input, Label, toast } from '@ember-joinery/ember'

const note = { description: 'This is a demo. It sends nothing.' }

export default class LoginCard extends Component {
  @tracked isNew = false

  toggle = () => (this.isNew = !this.isNew)
  say = (text: string) => toast(text, note)

  submit = (event: SubmitEvent) => {
    event.preventDefault()
    const form = event.target as HTMLFormElement
    const email = String(new FormData(form).get('email'))
    toast.success(this.isNew ? `Account made for ${email}` : `Logged in as ${email}`, note)
    form.reset()
  }

  // An example has no page to go to.
  forgot = (event: Event) => {
    event.preventDefault()
    this.say('A link to set a new password')
  }

  <template>
    <Card class="w-full max-w-sm" as |c|>
      <c.Header>
        <c.Title>{{if this.isNew "Create an account" "Login to your account"}}</c.Title>
        <c.Description>
          Enter your email below to
          {{if this.isNew "create" "login to"}}
          your account
        </c.Description>
        <c.Action>
          <Button @variant="link" {{on "click" this.toggle}}>
            {{if this.isNew "Login" "Sign Up"}}
          </Button>
        </c.Action>
      </c.Header>
      <c.Content>
        <form id="login" autocomplete="off" {{on "submit" this.submit}}>
          <div class="flex flex-col gap-6">
            <div class="grid gap-2">
              <Label for="email">Email</Label>
              <Input id="email" name="email" type="email" placeholder="m@example.com" required />
            </div>
            <div class="grid gap-2">
              <div class="flex items-center">
                <Label for="password">Password</Label>
                <a
                  href="#"
                  class="ml-auto inline-block text-sm underline-offset-4 hover:underline"
                  {{on "click" this.forgot}}
                >
                  Forgot your password?
                </a>
              </div>
              <Input id="password" type="password" required />
            </div>
          </div>
        </form>
      </c.Content>
      <c.Footer class="flex-col gap-2">
        <Button type="submit" form="login" class="w-full">
          {{if this.isNew "Sign Up" "Login"}}
        </Button>
        <Button @variant="outline" class="w-full" {{on "click" (fn this.say "Login with Google")}}>
          Login with Google
        </Button>
      </c.Footer>
    </Card>
  </template>
}
