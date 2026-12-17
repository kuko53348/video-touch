# Container children hug the top by default

**What:** `Container` does not center its children vertically: a fixed-height Container (e.g. the 32px `pill`) leaves its inner Row at the top with dead space below, which reads as a broken chip.
**Why:** On 2026-12-15 the genre pills rendered their icon+label in the upper third; the fix was `alignItems: 'center'` + `justifyContent: 'center'` on the pill's Container (verified: inner centerY == chip centerY).
**How to apply:** Any fixed-height Container wrapping a single row needs explicit centering props.
**Update 2026-12-15:** `pill()` now delegates to the framework `Chip` widget (visual pill ~26px inside the 40-unit tap wrapper, centered by construction) instead of the hand-built Container; genre rows use `gap: 4` because the wrapper already carries the tap height.
