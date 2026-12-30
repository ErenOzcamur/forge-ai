<div align="center">

<a href="https://erenozcamur.github.io/forge-ai/"><img src="docs/media/banner.png" alt="Forge AI: describe it, sketch it, use it" width="100%"></a>

<h3>Turn a sentence or a sketch into a small tool that works on your phone.</h3>

<p>
  <a href="https://github.com/ErenOzcamur/forge-ai/actions/workflows/ci.yml"><img src="https://github.com/ErenOzcamur/forge-ai/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB" alt="React 19">
  <img src="https://img.shields.io/badge/Capacitor-Android-119EFF?logo=capacitor&logoColor=white" alt="Capacitor, Android">
  <img src="https://img.shields.io/badge/Supabase-3FCF8E?logo=supabase&logoColor=white" alt="Supabase">
</p>

<p>
  <a href="https://erenozcamur.github.io/forge-ai/"><b>▶ Try it in your browser</b></a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#run-it-yourself">Run it yourself</a> ·
  <a href="README.tr.md">Türkçe</a>
</p>

</div>

A grade tracker, a scoreboard, a budget with a savings goal: too small for an app store, too fiddly for a spreadsheet.
Forge builds that tool while you wait. You add records, it does the maths, and you change it later by asking.

<img src="docs/media/demo.gif" alt="Demo: a grade tracker is created from a template, a record is added, the pass mark is moved, and the change is previewed and applied" width="100%">

<p align="center"><i>Recorded from the real app with sample data. The app opens in English and switches to Turkish with one tap. The <a href="https://erenozcamur.github.io/forge-ai/">browser demo</a> has templates and the manual builder; AI is off there, and your data stays in your browser.</i></p>

## From a drawing to a working tool

<table>
  <tr>
    <th width="33%">1. The sketch</th>
    <th width="33%">2. The draft, 2.8 seconds later</th>
    <th width="33%">3. The tool in use</th>
  </tr>
  <tr>
    <td><img src="docs/media/sketch-1.png" alt="A drawing with two boxes, Martılar and Kartallar, each with a plus and a minus"></td>
    <td><img src="docs/media/sketch-2.png" alt="The draft Forge read from the drawing: two counters and four buttons"></td>
    <td><img src="docs/media/sketch-3.png" alt="The finished scoreboard showing 2 to 1"></td>
  </tr>
</table>

This is an actual Gemini run on an Android emulator, in the Turkish interface. Forge read the title, both team names and all four buttons from the picture.

## What makes it different

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/media/preview.png" width="260" alt="Change preview: 4 records kept, 1 result changes"></td>
    <td width="50%" valign="middle">
      <h3>See a change before it happens</h3>
      <p>Change a rule, a setting or a field, yourself or through the AI, and it opens as a preview first: how many records are kept, which results flip, and what was checked. Apply it, or walk away with nothing touched.</p>
      <p>Each applied change is a version you can return to.</p>
    </td>
  </tr>
  <tr>
    <td valign="middle">
      <h3>Ask what it would take</h3>
      <p><i>“What do I need on the final to pass?”</i> Goal seek finds the lowest whole number that gets you there, and shows what happens one step below it.</p>
    </td>
    <td align="center"><img src="docs/media/goal.png" width="260" alt="Goal seek: the lowest final grade needed to pass is 74"></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/media/teach.png" width="260" alt="Teach by example: 101 weightings fit, so Forge asks a question"></td>
    <td valign="middle">
      <h3>Teach it with examples</h3>
      <p>Don't know how two values are weighted? Type a few results you expect. Forge looks for whole-percent weights that match, and asks for another example when several do. If your examples contradict each other, it points at them.</p>
      <p>This runs on the device, without AI.</p>
    </td>
  </tr>
  <tr>
    <td valign="middle">
      <h3>Start without AI</h3>
      <p>Nine templates for school, money, sport, work and daily life, plus a manual builder. With no keys configured, tools live on your device and the features above still work. Only accounts, sync and AI are off, and the app says so.</p>
    </td>
    <td align="center"><img src="docs/media/templates.png" width="260" alt="Template gallery"></td>
  </tr>
</table>

## How it works

The model never writes code. It fills in an **AppSpec**, a small JSON description of a tool, and the app decides whether to accept it.

```mermaid
flowchart TD
    A["Sentence or sketch"] --> B["Edge function<br/>sign-in, rate limit"]
    B --> C["Gemini"]
    C --> D{"AppSpec<br/>valid?"}
    D -- "no: one repair try" --> C
    D -- yes --> E["Preview"]
    E -- "you approve" --> F["Working tool"]
    T["Template or manual"] --> E
```

This is a complete tool:

```json
{
  "schemaVersion": 1,
  "title": "Grades",
  "mode": "records",
  "theme": "paper",
  "fields": [
    { "id": "course", "type": "text", "label": "Course" },
    { "id": "midterm", "type": "number", "label": "Midterm", "min": 0, "max": 100 },
    { "id": "final", "type": "number", "label": "Final", "min": 0, "max": 100 }
  ],
  "params": [{ "id": "pass", "label": "Pass mark", "value": 60, "min": 0, "max": 100 }],
  "computed": [{ "id": "grade", "label": "Grade", "formula": "midterm * 0.4 + final * 0.6" }],
  "rules": [
    { "when": "grade >= pass", "label": "Passed", "tone": "good" },
    { "when": "grade < pass", "label": "Failed", "tone": "bad" }
  ],
  "summaries": [{ "id": "average", "agg": "avg", "of": "grade", "label": "Average" }]
}
```

- **No `eval`.** Formulas run in a [small parser](src/core/formula.ts) that knows numbers, field names, comparisons and six functions.
- **Your records survive edits.** An edit that deletes a field or changes its type is [rejected](src/core/spec.ts), whoever wrote it.
- **Keys stay on the server.** The Gemini key is a function secret, and row-level security keeps each account's tools apart.

## Run it yourself

You need Node.js 24 or newer. No account or key is required to start:

```sh
git clone https://github.com/ErenOzcamur/forge-ai.git
cd forge-ai
npm install
npm run dev
```

To turn on accounts, sync and AI, connect your own free Supabase project and Gemini key: **[setup guide](docs/SETUP.md)**.

<details>
<summary><b>Tests and Android build</b></summary>

```sh
npm test                                   # unit tests

# browser test, in local mode (needs Chrome)
VITE_SUPABASE_URL= VITE_SUPABASE_PUBLISHABLE_KEY= npm run build && node tests/e2e.mjs

LIVE=1 npx vitest run tests/live.test.ts   # against your own Supabase and Gemini, with sign-up open
npm run apk                                # debug APK
npm run apk:release                        # signed APK, needs your own android/keystore.properties
```

The APK scripts expect macOS with JDK 25 and the Android SDK at `/opt/homebrew/share/android-commandlinetools`; change the paths in `package.json` for other setups. Android flows for [Maestro](https://maestro.mobile.dev) are in `.maestro/`; they read the Turkish interface, so run `0-giris.yaml` first: it switches the language.

`node scripts/readme-media.mjs` records the demo and screenshots on this page again, after a local-mode build; it needs Chrome and ffmpeg (the sketch pictures come from the emulator).

</details>

<details>
<summary><b>Project layout</b></summary>

| Path | What is there |
|---|---|
| `src/core/` | AppSpec schema, formula parser, engine, diff, goal seek, teach by example |
| `src/data/` | Device and Supabase storage behind one interface, AI client, templates |
| `src/features/` | Screens |
| `src/ui/` | Shared components and styles |
| `src/core/i18n.ts` | English and Turkish: each text is written once in both, side by side |
| `supabase/` | Database schema and the `forge-generate` edge function |
| `tests/`, `.maestro/` | Unit, browser, live and Android tests |

</details>

## Status

Forge was built for a live demo in December 2026. It is tested in Chrome and on an Android emulator, **not yet on a physical phone**. The [test report](docs/TEST-REPORT.md) lists what passed and what is still open.

A tool holds up to 8 fields and works on numbers and text. Games, messaging, payments, notifications and internet data are out of scope, and Forge tells you so when asked.

## License

[MIT](LICENSE)
