---
name: adaptive-sidebar
description: video-touch's shell now carries the framework's adaptive navigation (leftNavBar + bottomBar, Scaffold switches at lg)
metadata:
  type: project
---

video-touch got the responsive shell: `src/ui/Sidebar.js` (CollapsibleSideBar over
the same TABS, rows synced to the real expansion level via onExpansionChange +
ResizeObserver) and `src/core/uiPrefs.js` (pin/rail prefs). `src/app.js` passes
`leftNavBar: () => Sidebar({ items: TABS })` and `leftNavBarWidth: sidebarWidth()`.

**Why:** the user asked for the Scaffold's responsive behavior; the Scaffold
already switches one nav at a time (default `navBreakpoint: "lg"`, `adaptiveNav: true`)
once the app provides both `leftNavBar` and `bottomBar`. Doing it per-app by hand
would drift from the framework template.

**How to apply:** do not re-implement the switch in app code; pass both slots and
let the Scaffold own the breakpoint logic. Also: flet-box's default `colors` has
no `surface2`/`textFaint`; use `colors.surface`/`colors.textSecondary` in app code
(the template's `colors.surface2` is undefined unless a theme defines it).
