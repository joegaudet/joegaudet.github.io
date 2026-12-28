// The harness of the drawing, as a class that runs in this page. The build of the demos has the old
// decorators, so the elements are getters here. @ByLabel('Email') makes the same query.
import { ComponentHarness, Harness, label, role, testId } from '@harnessed-ts/core'

export class LoginFormHarness extends ComponentHarness {
  private get email() {
    return this.elementBy(label('Email'))
  }

  private get password() {
    return this.elementBy(label('Password'))
  }

  private get submit() {
    return this.elementBy(role('button', { name: /sign in/i }))
  }

  onStep: (step: 'email' | 'password' | 'submit') => void = () => {}

  async signInAs(email: string, password: string): Promise<void> {
    this.onStep('email')
    await this.email.fill(email, { timeout: 1500 })
    this.onStep('password')
    await this.password.fill(password, { timeout: 1500 })
    this.onStep('submit')
    await this.submit.click({ timeout: 1500 })
  }

  async message(): Promise<string> {
    return this.elementBy(role('status')).text()
  }
}

// The same as `@Harness({ host: testId('login-form') })` above the class.
Harness({ host: testId('login-form') })(LoginFormHarness, {
  kind: 'class',
  name: 'LoginFormHarness',
} as ClassDecoratorContext)
