# Input as a pill (icon left + icon right)

**What:** A one-field home pill is `Input({ variant:'outlined', borderRadius:999, iconLeft, iconRight, onIconPress, size:'large' })` and nothing else. `size:'large'` is the 48px field (16px text, 24px icons); `onIconPress` fires for either icon and needs an `aria-label`-free call site.

**Why:** `Input` paints its variant on the inner wrapper, but `bgColor` lands on the outer `inline-flex` container, which has **no border radius** (the `borderRadius` prop is consumed by the wrapper only). A `bgColor` there draws a square rectangle behind the rounded border — the four corner wedges read as triangles and the user rejects it. The fix is no `bgColor` on the Input: a transparent pill with a 1px `colors.border` rim.

**How to apply:** When a screen wants a visible fill, wrap the Input in a rounded `Container` with `overflow:'hidden'`, never pass `bgColor` to the Input itself. Vertical air is fine and belongs outside the fill: `heroHost` keeps `paddingTop: 16` and the Input may take `paddingTop`/`paddingBottom` so it never sticks to the tabs when the brand folds. Keep the hero (brand + subtitle + pill) in a `flexGrow:1` container with `justifyContent:'center'` so it sits mid-screen, and drop `flexGrow` to 0 as soon as results/trending appear below it.
