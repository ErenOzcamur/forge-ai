# Forge AI test report

Android runs: 28 December 2026, on an emulator (API 36) with a real Supabase project and real Gemini. **Not tried on a physical phone.**
The English interface was added on 30 December 2026. It is covered by the unit and browser tests. On the emulator, version 1.1 was installed over 1.0, opened in English and switched to Turkish on the sign-in screen; the Android flows below used the Turkish interface and were not repeated.

What was run: unit tests, `tests/e2e.mjs` (Chrome, 360×800, local mode, both languages), `tests/live.test.ts`, and the `.maestro/` flows 0–14. The hard-case flows cover thousands separators and double taps, cancelling, offline use, fast scoring, killing the app and sending it to the background during generation, a refused microphone, landscape, and sign-in errors.

| No | What was tried | Result | Evidence or gap |
|---|---|---|---|
| T01 | Sign up, sign in, sign out | Passed | Maestro 1 and 4; email confirmation off |
| T02 | Account B cannot reach account A's data | Passed | live test |
| T03 | Create a tool, reopen it | Passed | Maestro 1 |
| T04 | Add, edit and delete a record | Passed | adding in Maestro; editing and deleting in the browser |
| T05 | Boundary values | Passed | unit test |
| T06 | Calculations and averages | Passed | unit and browser tests |
| T07 | Records are unchanged when a rule changes | Passed | live test and Maestro 2 |
| T08 | Cancel a preview | Passed | browser test |
| T09 | Return to an older version | Passed | unit and browser tests |
| T10 | An invalid definition is refused | Passed | unit test |
| T11 | Editing from an outdated version | Passed | the live test confirms the refusal; not tried with two devices |
| T12 | Double tap, lost connection | Passed (emulator) | Maestro 7 and 9 |
| T13 | Camera, gallery | Passed (emulator) | refusing the permission was not tried |
| T14 | Counters from a sketch | Passed | Maestro 3, real model |
| T15 | The score is kept | Passed | app closed and reopened; Maestro 10 opens the reset prompt and cancels it |
| T16 | Use without AI | Passed | local tests, templates |
| T17 | Opening without a network | Passed (emulator) | saved tools are listed, records do not open |
| T18 | 429, invalid output, stalled request | Partly | unit test |
| T19 | Delete a tool | Passed | browser test |
| T20 | Signed APK | Partly | emulator only |
| Voice | Describe by voice | Partly | the Turkish recognition window opens; spoken text reaching the box was not tried |
| English AI | Labels in English from an English request | Passed | live test against the deployed function: no Turkish letters in the labels |

## Known limits

- Maestro cannot always see inside bottom sheets (record, preview), so the flows tap there by position. TalkBack was not tried.
- Maestro flow 3 expects a single sketch image in the gallery's `Pictures` folder and taps it by position.
- Goal seek scans at most 100,000 steps.
