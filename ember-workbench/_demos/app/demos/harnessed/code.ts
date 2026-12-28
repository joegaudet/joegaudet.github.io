// The code of the drawing, by line. Each line has the step of the run that it is in.
import { htmlSafe } from '@ember/template'

const LINES: readonly (readonly [step: string, html: string])[] = [
  ['', `<i class="f">@Harness</i>({ host: testId(<i class="t">'login-form'</i>) })`],
  ['', `<i class="k">class</i> LoginFormHarness <i class="k">extends</i> ComponentHarness {`],
  ['email', `  <i class="f">@ByLabel</i>(<i class="t">'Email'</i>)`],
  ['email', `  <i class="k">private</i> <i class="k">accessor</i> email!: Query`],
  ['', ``],
  ['password', `  <i class="f">@ByLabel</i>(<i class="t">'Password'</i>)`],
  ['password', `  <i class="k">private</i> <i class="k">accessor</i> password!: Query`],
  ['', ``],
  ['submit', `  <i class="f">@ByRole</i>(<i class="t">'button'</i>, { name: /sign in/i })`],
  ['submit', `  <i class="k">private</i> <i class="k">accessor</i> submit!: Query`],
  ['', ``],
  ['', `  <i class="k">async</i> signInAs(email: string, password: string) {`],
  ['email', `    <i class="k">await</i> this.email.fill(email)`],
  ['password', `    <i class="k">await</i> this.password.fill(password)`],
  ['submit', `    <i class="k">await</i> this.submit.click()`],
  ['', `  }`],
  ['', `}`],
]

export const CODE = LINES.map(([step, html]) => ({ step, html: htmlSafe(html) }))
