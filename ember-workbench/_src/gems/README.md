# The Workbench gems

A gem is the square mark of a Workbench library: a color tile with one solid icon on it. This
folder is the source of all the gems. `build.mjs` holds the design of each gem and writes the
SVG files.

## Build the gems

1. Change `build.mjs`.
2. Run `node build.mjs` in this folder.
3. Look at each changed gem at 128 px, 28 px and 16 px, in light mode and in dark mode.
4. Commit `build.mjs` and the SVG files that changed.

The script writes these files:

- `ember-workbench/images/logos/<name>.svg`, one for each library.
- `ember-workbench/images/logo.svg` and `images/ember-workbench.svg`, which are two copies
  of the Workbench mark.

It also writes a favicon for each gem:

- `ember-workbench/images/favicon.svg`, the favicon of the Workbench page.
- `ember-workbench/_src/gems/favicons/<name>.svg`, the source of the favicon of each library.

A favicon is the same gem at a lower level of detail. It has no material marks, and its icon
is 12% larger, so it reads at 16 px.

Do not edit the SVG files by hand. The next build writes over them.

## The motif

Every gem follows the same rules. A new gem must follow them too.

### The tile

- The view box is `0 0 64 64`. The tile fills it, with a corner radius of 14.
- The tile has a diagonal gradient from color `a` (top left) to color `b` (bottom right).
- One light source is at the top left. It gives the tile a soft highlight, a bright top rim
  and a dark bottom rim.
- The tile is the same for every gem. Only the colors change.

### The colors

Each gem has these values in its spec:

- `light`: three colors for light mode. They are `a`, `b`, and a very dark color for the icon
  sides and the ink marks.
- `dark`: the same three colors for dark mode. `a` and `b` are one step brighter.
- `tint`: a very light tint of the tile color. The white faces go from white at the top to
  this tint at the bottom.
- `accent`: optional. The default is amber. Formwright uses rose.

A gem keeps the hue of its library. Do not use the same `a` and `b` for two libraries.

### The icon

- The icon shows one object that explains the library. A comment in the spec says what the
  object is.
- The icon stays inside the area from 10 to 54 on each axis, and it looks centered.
- Draw the icon from simple shapes: rectangles with round corners, and strokes with round
  ends. Do not use a stroke thinner than 2.4.
- White (`m`) is the main paint. The accent (`k`) is for one part only: the part that the
  library holds, makes or chooses.
- An icon must not look like a body part or a different well-known symbol. Look at it small
  and upside down before you keep it.

### Depth

- Each solid part is a layer in `layers`. A layer is a function `(m, k, side) => markup`.
- The script draws each layer two times: the dark sides, then the lit faces.
- The sides go down and to the right by `DEPTH` (3 by 3.5 units). They are the dark third
  color, at 88% opacity.
- **All the sides are on one plane, below all the faces.** No part puts a shadow on a
  different part. Where two sides overlap, they make one shape and do not get darker.
- One soft shadow falls straight down from the full icon to the tile.
- When a part must not have a fill in its side (for example a see-through field), use the
  `side` argument to remove that fill.

### Flat parts

- A part that is not the subject is flat: an unchosen value, rough stock, the track not
  taken. Put it in `flat`.
- A flat part uses the face paint `url(#f)` at 40% to 60% opacity. It has no sides and no
  shadow.

### Material marks

- Marks make the icon a little skeuomorphic. Put them in `marks`.
- `ink(d)` draws thin dark lines: wood grain, strap stitches, a screw thread, a bolt head,
  the ridge of a cut piece.
- `shine(d)` draws a short white glint on the top edge of an accent part.
- Keep the marks few and thin. They show at 72 px and larger. The icon must read without
  them at 28 px.

## Add a gem

1. Add a spec to `gems` in `build.mjs`. Use the name of the library's repository as the key.
2. Choose the colors, write the comment that names the object, and draw the layers.
3. Run the build, and look at the gem at each size and in each mode.
4. Add the gem to the Workbench page, then copy it into the library.

## Copy a gem into a library

The library keeps copies of its gem. The file in `ember-workbench/images/logos/` is the
source, and each copy must be the same file.

1. Find the copies of the logo in the library. They are usually `docs/site/logo.svg`,
   `docs-app/public/logo.svg` and `docs/logo.svg`.
2. Replace each copy with the file from `ember-workbench/images/logos/`.
3. Find each `favicon.svg` in the library. They are usually in `docs/site`,
   `docs-app/public` and `test-app/public`.
4. Replace each one with the file from `ember-workbench/_src/gems/favicons/`.
5. Make new raster files (a social card, an `og-image`) where the library has them.
