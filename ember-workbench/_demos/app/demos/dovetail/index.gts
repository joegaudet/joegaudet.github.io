// The first thing on the Dovetail site: two devices with the same order. Edit the order or the note
// on one of them, and the other follows. Take a device offline: its changes wait, and then go out.
import Component from '@glimmer/component'
import { registerDestructor } from '@ember/destroyable'
import Frame from '../../shared/frame.gts'
import DevicePane from './device.gts'
import { Workshop } from './shop.ts'
import './style.css'

// The scene is ready before the first paint. The next one is ready for Reset.
let ready = await Workshop.open()
function take(): Workshop {
  const shop = ready
  void Workshop.open().then(next => (ready = next))
  return shop
}

export default class DovetailDemo extends Component {
  shop = take()

  constructor(owner: never, args: object) {
    super(owner, args)
    // Dovetail asks its owner for a translator. A demo has no application, so there is none.
    ;(owner as { lookup?: () => undefined }).lookup ??= () => undefined
    registerDestructor(this, () => this.shop.stop())
  }

  <template>
    <Frame @a="#0fa3bd" @at="#7bccdb" @label="Two devices and one order" class="dv">
      {{#each this.shop.devices as |device|}}<DevicePane @device={{device}} />{{/each}}
      <p class="a dv-about">The Dovetail server runs in this page. Jo is simulated.</p>
    </Frame>
  </template>
}
