# Generations

The log of every `npm run verify` run in this app, newest last. One row per
run: when it happened, whether the gates were green, which gates failed and
which codes they reported.

A **generation** is a run of consecutive failing rows that ends at the first
green one — the rows before it are the corrections that were needed. A green
row that follows a green row is a generation that needed none.

**The north metric** is the share of generations whose *first* run was green:
the code that passed the gate with no correction at all. It is measured by
`npm run metrics`, which also prints the three failures that recurred most
often and the rule each one should belong to. That list is the loop: a code
that keeps coming back and has no rule behind it is a rule that has not been
written yet.

## Gate defects

A code listed here was reported by the gate, not by the code it checked. The
window is the first and the last day it accounts for, so the runs inside it
count as passed and never feed the rule loop: that is the framework's debt,
not a correction this app needed. `Fixed` empty (`—`) means the defect is
still open. A run after `Fixed` counts again — a defect that comes back is
this app's finding until the window is reopened. Remove a row to hand its
findings back.

| Code | Seen | Fixed | Where |
| --- | --- | --- | --- |

| When | Project | Result | Gates | Codes |
| --- | --- | --- | --- | --- |
| 2026-12-15T15:49:29.238Z | video-touch | ✗ | format, api | FORMAT_NEEDED, UNKNOWN_PROP |
| 2026-12-15T15:49:44.346Z | video-touch | ✓ | — | — |
| 2026-12-15T15:55:27.324Z | video-touch | ✓ | — | — |
| 2026-12-15T15:57:35.625Z | video-touch | ✓ | — | — |
| 2026-12-15T15:58:18.546Z | video-touch | ✓ | — | — |
| 2026-12-15T15:59:08.913Z | video-touch | ✓ | — | — |
| 2026-12-15T16:02:23.774Z | video-touch | ✓ | — | — |
| 2026-12-15T16:06:28.456Z | video-touch | ✓ | — | — |
| 2026-12-15T16:11:02.877Z | video-touch | ✓ | — | — |
| 2026-12-15T20:05:47.283Z | video-touch | ✓ | — | — |
| 2026-12-15T20:07:01.260Z | video-touch | ✓ | — | — |
| 2026-12-15T20:07:27.407Z | video-touch | ✓ | — | — |
| 2026-12-15T20:08:33.383Z | video-touch | ✓ | — | — |
| 2026-12-15T20:08:49.811Z | video-touch | ✓ | — | — |
| 2026-12-15T20:09:23.523Z | video-touch | ✗ | ui | OFF_SCALE_SPACING |
| 2026-12-15T20:09:38.234Z | video-touch | ✓ | — | — |
| 2026-12-15T20:10:18.763Z | video-touch | ✓ | — | — |
| 2026-12-15T20:11:18.978Z | video-touch | ✓ | — | — |
| 2026-12-15T20:12:22.112Z | video-touch | ✓ | — | — |
| 2026-12-15T20:13:31.610Z | video-touch | ✓ | — | — |
| 2026-12-15T20:14:19.222Z | video-touch | ✓ | — | — |
| 2026-12-15T20:17:27.312Z | video-touch | ✓ | — | — |
| 2026-12-15T20:18:42.382Z | video-touch | ✓ | — | — |
| 2026-12-15T20:21:03.075Z | video-touch | ✓ | — | — |
| 2026-12-15T20:24:35.984Z | video-touch | ✓ | — | — |
| 2026-12-15T20:25:37.947Z | video-touch | ✓ | — | — |
| 2026-12-15T20:26:39.108Z | video-touch | ✓ | — | — |
| 2026-12-15T20:28:23.067Z | video-touch | ✓ | — | — |
| 2026-12-15T20:37:55.802Z | video-touch | ✓ | — | — |
| 2026-12-15T20:42:07.022Z | video-touch | ✓ | — | — |
| 2026-12-15T20:43:05.740Z | video-touch | ✓ | — | — |
| 2026-12-15T20:44:47.066Z | video-touch | ✓ | — | — |
| 2026-12-15T20:49:02.970Z | video-touch | ✓ | — | — |
| 2026-12-15T20:51:56.187Z | video-touch | ✓ | — | — |
| 2026-12-15T20:54:29.439Z | video-touch | ✓ | — | — |
| 2026-12-15T21:02:39.672Z | video-touch | ✗ | types | TYPE_ERROR |
| 2026-12-15T21:03:10.930Z | video-touch | ✓ | — | — |
| 2026-12-15T21:04:00.164Z | video-touch | ✓ | — | — |
| 2026-12-15T21:06:16.006Z | video-touch | ✓ | — | — |
| 2026-12-15T21:07:00.043Z | video-touch | ✓ | — | — |
| 2026-12-15T21:08:36.156Z | video-touch | ✓ | — | — |
| 2026-12-15T21:08:58.138Z | video-touch | ✓ | — | — |
| 2026-12-15T21:09:04.695Z | video-touch | ✓ | — | — |
| 2026-12-15T21:09:54.157Z | video-touch | ✓ | — | — |
| 2026-12-15T22:34:02.413Z | video-touch | ✗ | format | FORMAT_NEEDED |
| 2026-12-15T22:35:49.142Z | video-touch | ✓ | — | — |
| 2026-12-15T22:41:38.075Z | video-touch | ✗ | types | TYPE_ERROR |
| 2026-12-15T22:42:15.288Z | video-touch | ✓ | — | — |
| 2026-12-15T22:47:34.574Z | video-touch | ✓ | — | — |
| 2026-12-15T22:51:36.992Z | video-touch | ✗ | ui | OFF_SCALE_SPACING |
| 2026-12-15T22:51:51.355Z | video-touch | ✓ | — | — |
| 2026-12-15T22:58:22.564Z | video-touch | ✗ | types | TYPE_ERROR |
| 2026-12-15T23:00:09.781Z | video-touch | ✗ | api, types | MODULE_NOT_FOUND, TYPE_ERROR |
| 2026-12-15T23:55:35.941Z | video-touch | ✓ | — | — |
| 2026-12-16T00:06:45.316Z | video-touch | ✓ | — | — |
| 2026-12-16T00:15:16.502Z | video-touch | ✓ | — | — |
| 2026-12-16T00:24:20.178Z | video-touch | ✓ | — | — |
| 2026-12-16T00:28:17.760Z | video-touch | ✓ | — | — |
| 2026-12-16T00:44:28.388Z | video-touch | ✗ | ui | LOW_CONTRAST |
| 2026-12-16T00:45:15.874Z | video-touch | ✓ | — | — |
| 2026-12-16T00:55:41.704Z | video-touch | ✓ | — | — |
| 2026-12-16T01:03:32.379Z | video-touch | ✓ | — | — |
| 2026-12-16T01:06:07.037Z | video-touch | ✓ | — | — |
| 2026-12-16T01:25:03.524Z | video-touch | ✗ | format | FORMAT_NEEDED |
| 2026-12-16T01:25:26.900Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-16T01:25:30.643Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-16T01:26:08.123Z | video-touch | ✓ | — | — |
| 2026-12-16T01:42:19.124Z | video-touch | ✗ | syntax, lint, format, types | SYNTAX_ERROR, NO_FINAL_NL, FORMAT_NEEDED, TYPE_ERROR |
| 2026-12-16T01:42:24.594Z | video-touch | ✗ | syntax, lint, format, types | SYNTAX_ERROR, NO_FINAL_NL, FORMAT_NEEDED, TYPE_ERROR |
| 2026-12-16T01:42:28.537Z | video-touch | ✗ | syntax, lint, format, types | SYNTAX_ERROR, NO_FINAL_NL, FORMAT_NEEDED, TYPE_ERROR |
| 2026-12-16T01:42:32.226Z | video-touch | ✗ | syntax, lint, format, types | SYNTAX_ERROR, NO_FINAL_NL, FORMAT_NEEDED, TYPE_ERROR |
| 2026-12-16T01:42:48.585Z | video-touch | ✗ | format, api, types | FORMAT_NEEDED, MISSING_EXPORT, TYPE_ERROR |
| 2026-12-16T01:42:53.419Z | video-touch | ✗ | format, api, types | FORMAT_NEEDED, MISSING_EXPORT, TYPE_ERROR |
| 2026-12-16T01:42:59.655Z | video-touch | ✗ | api, types | MISSING_EXPORT, TYPE_ERROR |
| 2026-12-16T01:43:03.541Z | video-touch | ✗ | api, types | MISSING_EXPORT, TYPE_ERROR |
| 2026-12-16T01:47:37.624Z | video-touch | ✓ | — | — |
| 2026-12-16T01:47:57.272Z | video-touch | ✓ | — | — |
| 2026-12-16T20:50:07.356Z | video-touch | ✓ | — | — |
| 2026-12-16T22:23:28.447Z | video-touch | ✓ | — | — |
| 2026-12-16T22:27:46.200Z | video-touch | ✓ | — | — |
| 2026-12-16T22:55:54.365Z | video-touch | ✓ | — | — |
| 2026-12-17T15:18:38.448Z | video-touch | ✗ | format, ui | FORMAT_NEEDED, UNLABELED_FIELD |
| 2026-12-17T15:18:51.489Z | video-touch | ✓ | — | — |
| 2026-12-17T15:26:50.876Z | video-touch | ✓ | — | — |
| 2026-12-17T15:38:01.525Z | video-touch | ✗ | format | FORMAT_NEEDED |
| 2026-12-17T15:38:12.506Z | video-touch | ✓ | — | — |
| 2026-12-17T15:42:59.745Z | video-touch | ✓ | — | — |
| 2026-12-17T15:44:52.125Z | video-touch | ✓ | — | — |
| 2026-12-17T15:46:12.035Z | video-touch | ✓ | — | — |
| 2026-12-17T15:48:26.490Z | video-touch | ✓ | — | — |
| 2026-12-17T16:00:07.695Z | video-touch | ✗ | format | FORMAT_NEEDED |
| 2026-12-17T16:00:14.667Z | video-touch | ✓ | — | — |
| 2026-12-17T19:19:48.838Z | video-touch | ✗ | format, structure | FORMAT_NEEDED, SOURCE_OUTSIDE_ROOT, HAND_WRITTEN_DOM |
| 2026-12-17T19:19:55.401Z | video-touch | ✓ | — | — |
| 2026-12-17T19:23:26.293Z | video-touch | ✓ | — | — |
| 2026-12-17T19:26:28.976Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:26:38.481Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:26:44.236Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:26:47.475Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:27:24.573Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:27:28.994Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:27:47.264Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:27:50.841Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:28:05.941Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:28:09.827Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:28:36.032Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:28:39.830Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:28:53.574Z | video-touch | ✗ | syntax, api, types | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:28:57.639Z | video-touch | ✗ | syntax, api, types | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:29:17.677Z | video-touch | ✗ | syntax, api, types | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:29:25.159Z | video-touch | ✗ | syntax, api, types | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:30:04.962Z | video-touch | ✗ | syntax, api, types | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:30:09.532Z | video-touch | ✗ | syntax, api, types | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:30:26.767Z | video-touch | ✗ | syntax, api, types | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:30:30.268Z | video-touch | ✗ | syntax, api, types | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:30:42.601Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:30:54.143Z | video-touch | ✗ | syntax, format, api, types | SYNTAX_ERROR, FORMAT_NEEDED, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:30:57.830Z | video-touch | ✗ | syntax, format, api, types | SYNTAX_ERROR, FORMAT_NEEDED, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:34:09.976Z | video-touch | ✗ | syntax, format, api, types | SYNTAX_ERROR, FORMAT_NEEDED, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:34:14.090Z | video-touch | ✗ | syntax, format, api, types | SYNTAX_ERROR, FORMAT_NEEDED, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:34:24.966Z | video-touch | ✗ | syntax, api, types | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:34:29.285Z | video-touch | ✗ | syntax, api, types | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:36:20.275Z | video-touch | ✗ | syntax, api, types | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:36:24.580Z | video-touch | ✗ | syntax, api, types | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:36:37.059Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:36:40.609Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:37:00.271Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:38:34.371Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:38:39.707Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:39:51.812Z | video-touch | ✓ | — | — |
| 2026-12-17T19:44:05.874Z | video-touch | ✗ | syntax, api, types, ui | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR, UNLABELED_FIELD |
| 2026-12-17T19:44:14.262Z | video-touch | ✗ | syntax, api, types, ui | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR, UNLABELED_FIELD |
| 2026-12-17T19:44:27.683Z | video-touch | ✗ | syntax, api, types | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:44:31.817Z | video-touch | ✗ | syntax, api, types | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:45:04.842Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:45:40.790Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:45:49.009Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:46:07.987Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:46:11.920Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:46:42.770Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:47:00.979Z | video-touch | ✗ | syntax, api, types | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:47:05.502Z | video-touch | ✗ | syntax, api, types | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:47:15.863Z | video-touch | ✗ | syntax, api, types | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:47:22.447Z | video-touch | ✗ | syntax, api, types | SYNTAX_ERROR, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-17T19:47:51.806Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:47:56.424Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:48:18.180Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:48:29.790Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:48:35.000Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:48:52.351Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:49:03.259Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:50:46.067Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:51:12.663Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:51:35.361Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:51:42.429Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:53:39.386Z | video-touch | ✗ | syntax, types | SYNTAX_ERROR, TYPE_ERROR |
| 2026-12-17T19:57:20.653Z | video-touch | ✓ | — | — |
| 2026-12-17T22:46:04.055Z | video-touch | ✓ | — | — |
| 2026-12-17T22:49:32.685Z | video-touch | ✗ | format | FORMAT_NEEDED |
| 2026-12-17T22:49:39.473Z | video-touch | ✓ | — | — |
| 2026-12-17T22:51:11.717Z | video-touch | ✓ | — | — |
| 2026-12-17T22:57:04.445Z | video-touch | ✓ | — | — |
| 2026-12-17T22:59:18.630Z | video-touch | ✓ | — | — |
| 2026-12-17T22:59:40.882Z | video-touch | ✓ | — | — |
| 2026-12-17T23:00:00.596Z | video-touch | ✓ | — | — |
| 2026-12-17T23:06:08.766Z | video-touch | ✗ | format, ui | FORMAT_NEEDED, OFF_SCALE_SPACING, OFF_SCALE_TYPE |
| 2026-12-17T23:06:19.983Z | video-touch | ✓ | — | — |
| 2026-12-17T23:19:42.743Z | video-touch | ✓ | — | — |
| 2026-12-17T23:20:50.653Z | video-touch | ✓ | — | — |
| 2026-12-17T23:27:21.423Z | video-touch | ✓ | — | — |
| 2026-12-17T23:51:00.948Z | video-touch | ✓ | — | — |
| 2026-12-17T23:57:36.037Z | video-touch | ✓ | — | — |
| 2026-12-17T23:58:09.131Z | video-touch | ✓ | — | — |
| 2026-12-17T23:59:49.301Z | video-touch | ✓ | — | — |
| 2026-12-18T00:00:09.129Z | video-touch | ✗ | syntax, tests | SYNTAX_ERROR, TEST_SUITE_FAILED |
| 2026-12-18T00:00:44.258Z | video-touch | ✓ | — | — |
| 2026-12-18T00:06:50.495Z | video-touch | ✗ | types, tests | TYPE_ERROR, TEST_SUITE_FAILED |
| 2026-12-18T00:06:58.841Z | video-touch | ✗ | types, tests | TYPE_ERROR, TEST_SUITE_FAILED |
| 2026-12-18T00:07:09.547Z | video-touch | ✗ | types, tests | TYPE_ERROR, TEST_SUITE_FAILED |
| 2026-12-18T00:07:32.243Z | video-touch | ✓ | — | — |
| 2026-12-18T00:11:39.299Z | video-touch | ✗ | types | TYPE_ERROR |
| 2026-12-18T00:11:48.646Z | video-touch | ✓ | — | — |
| 2026-12-18T00:14:16.802Z | video-touch | ✗ | ui, tests | SMALL_TAP_TARGET, TEST_SUITE_FAILED |
| 2026-12-18T00:14:37.702Z | video-touch | ✗ | ui, tests | SMALL_TAP_TARGET, TEST_SUITE_FAILED |
| 2026-12-18T00:14:52.012Z | video-touch | ✓ | — | — |
| 2026-12-18T00:15:07.063Z | video-touch | ✗ | tests | TEST_SUITE_FAILED |
| 2026-12-18T00:15:15.929Z | video-touch | ✓ | — | — |
| 2026-12-18T00:22:33.704Z | video-touch | ✗ | types, tests | TYPE_ERROR, TEST_SUITE_FAILED |
| 2026-12-18T00:23:24.959Z | video-touch | ✓ | — | — |
| 2026-12-18T00:23:40.354Z | video-touch | ✓ | — | — |
| 2026-12-18T00:25:57.888Z | video-touch | ✗ | tests | TEST_SUITE_FAILED |
| 2026-12-18T00:26:10.845Z | video-touch | ✓ | — | — |
| 2026-12-18T00:29:03.432Z | video-touch | ✓ | — | — |
| 2026-12-18T00:29:17.265Z | video-touch | ✓ | — | — |
| 2026-12-18T00:31:58.579Z | video-touch | ✓ | — | — |
| 2026-12-18T00:35:08.558Z | video-touch | ✗ | tests | TEST_SUITE_FAILED |
| 2026-12-18T00:35:29.219Z | video-touch | ✓ | — | — |
| 2026-12-18T00:36:03.357Z | video-touch | ✓ | — | — |
| 2026-12-18T00:38:47.431Z | video-touch | ✓ | — | — |
| 2026-12-18T00:39:04.839Z | video-touch | ✓ | — | — |
| 2026-12-18T00:43:07.359Z | video-touch | ✓ | — | — |
| 2026-12-18T00:45:44.798Z | video-touch | ✓ | — | — |
| 2026-12-18T00:48:18.093Z | video-touch | ✓ | — | — |
| 2026-12-18T00:48:59.401Z | video-touch | ✓ | — | — |
| 2026-12-18T00:50:26.243Z | video-touch | ✓ | — | — |
| 2026-12-18T00:52:15.036Z | video-touch | ✓ | — | — |
| 2026-12-18T00:53:18.842Z | video-touch | ✓ | — | — |
| 2026-12-18T00:53:49.286Z | video-touch | ✓ | — | — |
| 2026-12-18T00:54:40.574Z | video-touch | ✓ | — | — |
| 2026-12-18T00:54:54.930Z | video-touch | ✓ | — | — |
| 2026-12-18T00:56:52.034Z | video-touch | ✓ | — | — |
| 2026-12-18T01:04:27.893Z | video-touch | ✓ | — | — |
| 2026-12-18T01:04:45.270Z | video-touch | ✓ | — | — |
| 2026-12-18T01:22:10.263Z | video-touch | ✓ | — | — |
| 2026-12-18T01:22:50.977Z | video-touch | ✓ | — | — |
| 2026-12-18T01:31:37.769Z | video-touch | ✓ | — | — |
| 2026-12-18T01:35:40.837Z | video-touch | ✓ | — | — |
| 2026-12-18T01:46:17.626Z | video-touch | ✓ | — | — |
| 2026-12-18T01:48:23.637Z | video-touch | ✓ | — | — |
| 2026-12-18T02:02:21.765Z | video-touch | ✓ | — | — |
| 2026-12-18T02:16:39.986Z | video-touch | ✗ | format, api, types | FORMAT_NEEDED, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-18T02:16:51.618Z | video-touch | ✗ | format, api, types | FORMAT_NEEDED, UNKNOWN_PROP, TYPE_ERROR |
| 2026-12-18T02:17:00.370Z | video-touch | ✗ | format | FORMAT_NEEDED |
| 2026-12-18T02:17:06.447Z | video-touch | ✗ | format | FORMAT_NEEDED |
| 2026-12-18T02:17:13.491Z | video-touch | ✓ | — | — |
| 2026-12-18T02:22:25.254Z | video-touch | ✓ | — | — |
| 2026-12-18T02:26:54.024Z | video-touch | ✓ | — | — |
| 2026-12-18T02:28:10.579Z | video-touch | ✓ | — | — |
| 2026-12-18T02:30:41.899Z | video-touch | ✓ | — | — |
| 2026-12-18T02:35:43.750Z | video-touch | ✓ | — | — |
| 2026-12-18T02:37:25.198Z | video-touch | ✗ | format | FORMAT_NEEDED |
| 2026-12-18T02:37:34.920Z | video-touch | ✓ | — | — |
| 2026-12-18T02:41:25.446Z | video-touch | ✓ | — | — |
| 2026-12-18T02:47:40.989Z | video-touch | ✗ | ui, tests | OFF_SCALE_SPACING, UNLABELED_TOGGLE, UNLABELED_FIELD, TEST_SUITE_FAILED |
| 2026-12-18T02:47:52.141Z | video-touch | ✗ | ui, tests | OFF_SCALE_SPACING, UNLABELED_TOGGLE, UNLABELED_FIELD, TEST_SUITE_FAILED |
| 2026-12-18T02:48:33.275Z | video-touch | ✗ | tests | TEST_SUITE_FAILED |
| 2026-12-18T02:49:04.773Z | video-touch | ✓ | — | — |
| 2026-12-18T02:50:28.557Z | video-touch | ✓ | — | — |
| 2026-12-18T02:53:31.790Z | video-touch | ✓ | — | — |
| 2026-12-18T02:55:57.936Z | video-touch | ✗ | types | TYPE_ERROR |
| 2026-12-18T02:56:07.676Z | video-touch | ✓ | — | — |
| 2026-12-18T02:57:15.804Z | video-touch | ✓ | — | — |
| 2026-12-18T02:58:16.990Z | video-touch | ✓ | — | — |
| 2026-12-18T02:59:29.562Z | video-touch | ✓ | — | — |
| 2026-12-18T03:00:47.040Z | video-touch | ✓ | — | — |
| 2026-12-18T03:03:08.816Z | video-touch | ✗ | types | TYPE_ERROR |
| 2026-12-18T03:03:20.707Z | video-touch | ✓ | — | — |
| 2026-12-18T15:03:16.740Z | video-touch | ✓ | — | — |
| 2026-12-18T15:04:45.859Z | video-touch | ✓ | — | — |
| 2026-12-18T15:09:05.241Z | video-touch | ✓ | — | — |
| 2026-12-18T15:14:53.238Z | video-touch | ✓ | — | — |
| 2026-12-18T15:16:51.081Z | video-touch | ✓ | — | — |
| 2026-12-18T15:20:08.555Z | video-touch | ✓ | — | — |
| 2026-12-18T15:24:46.694Z | video-touch | ✓ | — | — |
| 2026-12-18T15:36:14.438Z | video-touch | ✓ | — | — |
| 2026-12-18T15:45:20.509Z | video-touch | ✓ | — | — |
| 2026-12-18T16:06:07.631Z | video-touch | ✓ | — | — |
| 2026-12-18T16:12:17.792Z | video-touch | ✓ | — | — |
| 2026-12-18T16:15:50.538Z | video-touch | ✗ | tests | TEST_SUITE_FAILED |
| 2026-12-18T16:26:50.703Z | video-touch | ✓ | — | — |
| 2026-12-18T17:50:04.003Z | video-touch | ✓ | — | — |
| 2026-12-18T17:54:19.680Z | video-touch | ✓ | — | — |
| 2026-12-18T19:23:11.406Z | video-touch | ✗ | format | FORMAT_NEEDED |
| 2026-12-18T19:23:20.518Z | video-touch | ✗ | format | FORMAT_NEEDED |
| 2026-12-18T19:23:30.344Z | video-touch | ✓ | — | — |
| 2026-12-18T19:33:34.205Z | video-touch | ✗ | format | FORMAT_NEEDED |
| 2026-12-18T19:33:44.836Z | video-touch | ✓ | — | — |
| 2026-12-18T19:51:49.054Z | video-touch | ✗ | syntax, format, types, tests | SYNTAX_ERROR, FORMAT_NEEDED, TYPE_ERROR, TEST_SUITE_FAILED |
| 2026-12-18T19:52:02.489Z | video-touch | ✓ | — | — |
| 2026-12-18T19:54:12.122Z | video-touch | ✓ | — | — |
| 2026-12-18T19:56:37.231Z | video-touch | ✓ | — | — |
| 2026-12-18T20:04:42.268Z | video-touch | ✓ | — | — |
| 2026-12-18T20:08:38.766Z | video-touch | ✓ | — | — |
| 2026-12-18T20:09:44.679Z | video-touch | ✓ | — | — |
| 2026-12-18T20:10:27.121Z | video-touch | ✓ | — | — |
| 2026-12-18T20:12:55.036Z | video-touch | ✓ | — | — |
| 2026-12-18T20:14:34.395Z | video-touch | ✓ | — | — |
| 2026-12-18T20:16:44.666Z | video-touch | ✓ | — | — |
| 2026-12-18T20:20:35.345Z | video-touch | ✓ | — | — |
| 2026-12-18T20:25:26.985Z | video-touch | ✓ | — | — |
| 2026-12-18T20:28:21.069Z | video-touch | ✓ | — | — |
| 2026-12-18T20:32:12.039Z | video-touch | ✓ | — | — |
| 2026-12-18T20:37:02.685Z | video-touch | ✓ | — | — |
| 2026-12-18T20:38:52.564Z | video-touch | ✓ | — | — |
| 2026-12-18T20:44:44.671Z | video-touch | ✗ | types | TYPE_ERROR |
| 2026-12-18T20:44:54.181Z | video-touch | ✗ | types | TYPE_ERROR |
| 2026-12-18T20:45:06.844Z | video-touch | ✓ | — | — |
| 2026-12-18T20:51:35.751Z | video-touch | ✓ | — | — |
| 2026-12-18T20:53:47.503Z | video-touch | ✓ | — | — |
| 2026-12-18T20:54:57.815Z | video-touch | ✓ | — | — |
| 2026-12-18T21:21:39.458Z | video-touch | ✓ | — | — |
| 2026-12-18T21:23:34.581Z | video-touch | ✓ | — | — |
| 2026-12-18T21:25:32.482Z | video-touch | ✓ | — | — |
| 2026-12-18T21:26:12.567Z | video-touch | ✓ | — | — |
| 2026-12-18T21:28:19.448Z | video-touch | ✓ | — | — |
| 2026-12-18T21:30:02.826Z | video-touch | ✓ | — | — |
| 2026-12-18T21:31:44.559Z | video-touch | ✓ | — | — |
| 2026-12-18T21:32:59.270Z | video-touch | ✓ | — | — |
| 2026-12-18T21:37:41.242Z | video-touch | ✓ | — | — |
| 2026-12-18T21:41:56.807Z | video-touch | ✓ | — | — |
| 2026-12-18T21:53:28.627Z | video-touch | ✓ | — | — |
| 2026-12-18T21:57:00.480Z | video-touch | ✗ | api, types, surface | UNKNOWN_PROP, TYPE_ERROR, INVENTED_PROP |
| 2026-12-18T21:57:15.058Z | video-touch | ✗ | api, types, surface | UNKNOWN_PROP, TYPE_ERROR, INVENTED_PROP |
| 2026-12-18T21:58:11.259Z | video-touch | ✓ | — | — |
| 2026-12-18T22:14:42.795Z | video-touch | ✓ | — | — |
| 2026-12-18T22:16:48.487Z | video-touch | ✓ | — | — |
| 2026-12-18T22:19:30.502Z | video-touch | ✓ | — | — |
| 2026-12-18T22:26:36.416Z | video-touch | ✓ | — | — |
| 2026-12-18T22:32:52.207Z | video-touch | ✗ | api, types | UNKNOWN_EXPORT, TYPE_ERROR |
| 2026-12-18T22:33:11.286Z | video-touch | ✗ | api, types | UNKNOWN_EXPORT, TYPE_ERROR |
| 2026-12-18T22:34:43.338Z | video-touch | ✓ | — | — |
| 2026-12-18T22:52:55.505Z | video-touch | ✓ | — | — |
| 2026-12-18T22:54:30.719Z | video-touch | ✓ | — | — |
| 2026-12-18T22:56:17.308Z | video-touch | ✓ | — | — |
| 2026-12-18T23:04:17.789Z | video-touch | ✓ | — | — |
| 2026-12-18T23:06:30.038Z | video-touch | ✓ | — | — |
| 2026-12-18T23:07:54.908Z | video-touch | ✓ | — | — |
| 2026-12-18T23:10:25.917Z | video-touch | ✓ | — | — |
| 2026-12-18T23:13:34.486Z | video-touch | ✓ | — | — |
| 2026-12-19T00:57:29.469Z | video-touch | ✓ | — | — |
| 2026-12-19T01:02:26.518Z | video-touch | ✗ | tests | TEST_SUITE_FAILED |
| 2026-12-19T01:02:42.561Z | video-touch | ✗ | tests | TEST_SUITE_FAILED |
| 2026-12-19T01:03:16.683Z | video-touch | ✓ | — | — |
| 2026-12-19T01:07:44.015Z | video-touch | ✓ | — | — |
| 2026-12-19T01:24:30.378Z | video-touch | ✓ | — | — |
| 2026-12-19T01:52:37.466Z | video-touch | ✗ | api | MISSING_EXPORT |
| 2026-12-19T01:53:01.735Z | video-touch | ✗ | api | MISSING_EXPORT |
| 2026-12-19T01:53:21.420Z | video-touch | ✗ | api | MISSING_EXPORT |
| 2026-12-19T01:53:43.836Z | video-touch | ✗ | api | MISSING_EXPORT |
| 2026-12-19T01:55:08.419Z | video-touch | ✓ | — | — |
| 2026-12-19T01:58:10.180Z | video-touch | ✓ | — | — |
| 2026-12-19T02:09:54.858Z | video-touch | ✓ | — | — |
| 2026-12-19T02:12:51.680Z | video-touch | ✓ | — | — |
| 2026-12-19T02:13:22.762Z | video-touch | ✓ | — | — |
| 2026-12-19T02:14:50.261Z | video-touch | ✓ | — | — |
