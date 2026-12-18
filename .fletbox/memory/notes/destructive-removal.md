---
name: destructive-removal
description: Confirm file removal and cancel active transfers before detaching entries
metadata:
  type: finding
---

File-removal actions use `confirmDeleteFile`; `downloader.removeEntry` cancels active or paused transfers before removing their entries, while queue-held items need no transfer cancellation.

**Why:** Downloads exposed removal for paused items, and dropping the row did not stop the underlying transfer; Player and Downloads also bypassed the Library's confirmation.

**How to apply:** route new file-removal actions through the shared confirmation and keep transfer cancellation inside `removeEntry`.
