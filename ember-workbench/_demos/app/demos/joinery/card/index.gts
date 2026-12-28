// The card-demo example of the guide, as in the picture. Its buttons do something here.
import type { TOC } from '@ember/component/template-only'
import Stage from '../_kit/stage.gts'
import LoginCard from './login-card.gts'

const CardDemo: TOC<object> = <template>
  <Stage><LoginCard /></Stage>
</template>

export default CardDemo
