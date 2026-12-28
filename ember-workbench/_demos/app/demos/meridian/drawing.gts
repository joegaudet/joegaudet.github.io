// The drawing of the landing page. It is in the place of the map until the map has all its lines.
import type { TOC } from '@ember/component/template-only'

const Drawing: TOC<{ Args: { title: string; detail: string } }> = <template>
  <div class="me-drawing" aria-hidden="true">
    <svg viewBox="0 0 1040 640">
      <g fill="none">
        <path
          d="M0.4 0V640M14.7 0V640M29.1 0V640M57.7 0V640M72.1 0V640M86.4 0V640M100.8 0V640M133.3 0V640M147.6 0V640M165.8 0V640M184 0V640M216.5 0V640M230.8 0V640M249 0V640M263.4 0V640M295.9 0V640M310.2 0V640M326.5 0V640M342.7 0V640M371.4 0V640M387.7 0V640M402 0V640M418.3 0V640M452.7 0V640M470.9 0V640M485.2 0V640M503.4 0V640M539.7 0V640M556 0V640M570.3 0V640M586.6 0V640M619.1 0V640M635.4 0V640M653.5 0V640M669.8 0V640M700.4 0V640M716.6 0V640M734.8 0V640M749.2 0V640M779.8 0V640M794.1 0V640M812.3 0V640M828.5 0V640M859.1 0V640M877.3 0V640M893.6 0V640M909.8 0V640M944.2 0V640M958.6 0V640M974.8 0V640M989.2 0V640M1021.7 0V640M1039.9 0V640M0 0.0L1040 -317.9M0 27.3L1040 -290.7M0 54.4L1040 -263.5M0 113.0L1040 -205.0M0 144.4L1040 -173.6M0 171.5L1040 -146.4M0 221.7L1040 -96.2M0 253.1L1040 -64.8M0 280.3L1040 -37.7M0 334.7L1040 16.7M0 366.0L1040 48.1M0 389.0L1040 71.1M0 443.5L1040 125.5M0 466.4L1040 148.4M0 493.6L1040 175.7M0 548.0L1040 230.0M0 579.4L1040 261.4M0 602.4L1040 284.4M0 665.1L1040 347.1M0 696.5L1040 378.5M0 723.7L1040 405.7M0 778.0L1040 460.1M0 809.4L1040 491.5M0 840.8L1040 522.9M0 899.3L1040 581.4M0 926.5L1040 608.6M0 957.9L1040 640.0"
          stroke="var(--rd)"
          stroke-width="1.6"
        />
        <path
          d="M43.4 0V640M117 0V640M202.2 0V640M279.6 0V640M357.1 0V640M434.5 0V640M521.6 0V640M602.8 0V640M684.1 0V640M763.5 0V640M844.8 0V640M926.1 0V640M1007.4 0V640M0 85.8L1040 -232.2M0 198.7L1040 -119.2M0 307.5L1040 -10.4M0 420.4L1040 102.5M0 520.8L1040 202.9M0 633.7L1040 315.8M0 746.7L1040 428.7M0 872.2L1040 554.2"
          stroke="var(--rd2)"
          stroke-width="3.4"
        />
      </g>
      <path d="M0 512C187 448 270 627 437 576S624 672 686 640L0 640Z" fill="var(--wat)" />
      <path d="M686 77l156 -51 52 160 -156 51Z" fill="var(--prk)" />
      <path
        d="M424 540 L500 452 L444 330 L610 250 L664 404 L806 336"
        fill="none"
        stroke="var(--a)"
        stroke-width="5"
        stroke-linejoin="round"
        stroke-linecap="round"
      />
      <circle cx="424" cy="540" r="8" fill="var(--f1)" stroke="var(--a)" stroke-width="4" />
      <circle cx="806" cy="336" r="11" fill="var(--a)" stroke="#fff" stroke-width="3" />
      <foreignObject x="556" y="216" width="500" height="100">
        <div class="me-popup-place">
          <div class="me-popup"><b class="q">{{@title}}</b><span class="m">{{@detail}}</span></div>
        </div>
      </foreignObject>
    </svg>
  </div>
</template>

export default Drawing
