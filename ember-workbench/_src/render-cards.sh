#!/usr/bin/env bash
# Renders the 1200x630 cards in this folder to PNG and WebP with headless Chrome.
set -euo pipefail
cd "$(dirname "$0")"
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
render() {
  "$chrome" --headless=new --hide-scrollbars --virtual-time-budget=3000 \
    --window-size=1200,630 --screenshot="$2" "file://$PWD/$1" 2>/dev/null
}
render social-card.html ../images/og-image.png
render marquetry-card.html tools/ember-marquetry.png
render millwork-card.html tools/millwork.png
render benchdog-card.html tools/benchdog.png
render lattice-card.html tools/ember-lattice.png
render meridian-card.html tools/meridian.png
render scribe-card.html tools/scribe.png
render skillsaw-card.html tools/skillsaw.png
render till-card.html tools/till.png
render switchyard-card.html tools/switchyard.png
render real-enums-card.html tools/real-enums.png
render harnessed-card.html tools/harnessed.png
render dovetail-card.html tools/dovetail.png
render foreman-card.html tools/foreman.png
render kiln-card.html tools/kiln.png
render lumberyard-card.html tools/lumberyard.png
render spline-card.html tools/spline.png
render veneer-card.html tools/veneer.png
render truss-card.html tools/truss.png
render inlay-card.html tools/inlay.png
render biscuit-card.html tools/biscuit.png
render ledger-card.html tools/ledger.png
render railyard-card.html tools/railyard.png
for png in tools/*.png; do
  cwebp -quiet -q 82 -resize 800 0 "$png" -o "../images/tools/$(basename "${png%.png}").webp"
done
