import type { TOC } from '@ember/component/template-only'
import { CARD_ERROR_FRAMES, DECLINED_FRAMES, releaseOf } from './bd/failed-order.ts'
import StackView from './bd/stack-view.gts'

const MESSAGE = 'Your card was declined.'
const RAW = `CardError: ${MESSAGE}\n    at placeOrder (app/checkout/checkout.ts:88:11)`
const CAUSES = [
  {
    service: 'shop-api',
    release: '1.2',
    releaseCode: releaseOf('shop-api'),
    type: 'Stripe::CardError',
    message: MESSAGE,
    frames: DECLINED_FRAMES,
  },
]

/** The two issues of the sample: the error of the browser, and its cause in the API. */
const Issue: TOC<{ Element: null }> = <template>
  <StackView
    @type="CardError"
    @message={{MESSAGE}}
    @frames={{CARD_ERROR_FRAMES}}
    @raw={{RAW}}
    @service="shop-web"
    @release="1.2"
    @releaseCode={{releaseOf "shop-web"}}
    @causes={{CAUSES}}
  />
</template>

export default Issue
