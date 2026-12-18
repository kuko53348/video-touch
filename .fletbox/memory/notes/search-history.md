---
name: search-history
description: Home raises its search hero above results; one button opens the full history modal
metadata:
  type: decision
---

Home centers the title, subtitle and search input before a query; after searching, that hero moves above results and the field stays usable. Search history is session-only and unbounded: a single floating search FAB opens the full modal with repeat and clear actions (no chip preview, no accordion).

**Why:** a sticky field failed in the screen's nested layout; the owner wanted the recent searches behind one button instead of an accordion of chips, and truncating history would lose queries.

**How to apply:** keep the hero outside the results scroller, preserve `homeState` across Scaffold route rebuilds, and paint the button from `paintSearchHistory` (visible only in Buscar with history; the YouTube tab was removed).
