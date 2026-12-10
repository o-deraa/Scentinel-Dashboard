# UI design system - Scentinel console

## Intent

A research instrument, not an admin template. Dense but calm, monospace where the
content is technical, sans for prose. Everything on screen is real backend data.

## Typography

- Headings, section titles, IDs, timestamps, raw values: **JetBrains Mono**
  (bundled via `@fontsource/jetbrains-mono`, weights 400/600). Fallback chain:
  JetBrains Mono, IBM Plex Mono, ui-monospace.
- Body and UI text: **Inter** (`@fontsource/inter`, 400/500/600).
- Motif: every `h2` renders as `// Title` through a CSS `::before` (content:
  `"// "`, cyan). The DOM text stays plain, so tests and accessibility keep
  reading "Diagnostics", not "// Diagnostics".

## Color system

Dark navy base, semantics fixed:

| Token | Value | Meaning |
|---|---|---|
| `--bg` | `#0b1220` | page background |
| `--panel` | `#111c31` | cards |
| `--line` | `#1f2f4a` | borders |
| `--cyan` | `#57d3e6` | live data, active nav, section marks, technical highlight |
| `--green` | `#58d68d` | ok, healthy, connected, verified |
| `--amber` | `#e2b93b` | stale, warning, proposed/unconfigured caution |
| `--red` | `#f06d6d` | alarm, error, disconnected, invalid, saturated |
| `--purple` | `#a98bf0` | models, training, artifacts |
| `--text` / `--dim` | `#dbe6f5` / `#8fa2bd` | primary / secondary text |

No neon glow, no gradients on content, no pure black.

## Layout

- Left rail (238 px) with grouped navigation: **Monitor** (Overview, Live
  Monitoring, Diagnostics, Sensor Testing), **Research** (Data Collection,
  Datasets, SVM Training, Model Registry), **System** (Alarm & Events, Settings).
- Content column capped at 1180 px, 26-30 px padding, 16 px card rhythm.
- Cards: 1 px border, 10 px radius, no shadow.
- Status pills and evidence tags share one visual language: dot + mono label.
- Below 980 px the rail collapses to a horizontal strip; tables scroll inside
  their own container so the page never scrolls sideways.

## Screens

| Screen | Content | Evidence source |
|---|---|---|
| Overview | device count/samples, profile state, active model, socket map S1-S6 | `/devices`, `/config`, `/models` |
| Live Monitoring | alarm panel, per-sensor mV/raw/status, sparkline, session context | `/devices/{id}/live` + WS |
| Diagnostics | ADC facts, 8 registers across both ADCs, socket column, reserved note | `/devices/{id}/channels` |
| Sensor Testing | baseline/live chart, response stats, CSV export | `/response-tests/*` |
| Data Collection | session start/stop, label + phase, live confirmation | `/collection/sessions` |
| Datasets | sessions, hash, sources, CSV, exclusion | `/datasets` |
| SVM Training | session selection, synthetic acknowledgement, training result | `/training/jobs` |
| Model Registry | artifact list, metrics, activation with compatibility check | `/models` |
| Alarm & Events | state, streaks, policy classes, event trail | `/alarm/*`, `/events` |
| Settings | runtime config, session/user, hardware profile import/export | `/config`, `/hardware/profile/*` |

S5/S6 appear as dashed "reserved" tiles and a footnote everywhere sockets are
shown; they are never counted as missing or failing.

## States

- Loading: mono `loading ...` text, never a skeleton pretending to be data.
- Empty: dashed box with the reason ("No device has sent telemetry").
- Error: inline red line naming the failed view and the HTTP detail.
- Offline: full-screen "Backend unreachable" with retry, not an empty dashboard.
- Stale data: amber banner; detection is suspended, not "normal".
- Login: same dark base, mono labels, single card, no sign-up link.

## Screenshots

Captured against an isolated local backend (SQLite, dev auth) with seeded
synthetic data, 1440x900 and 390x844:

```
C:\Users\dewan\Agent\hermes\cache\scratch\scentinel\ui-shots\
  overview.png  live.png  diagnostics.png  testing.png  collection.png
  datasets.png  training.png  registry.png  alarm.png  settings.png
  mobile-overview.png  mobile-live.png
```

## Verification

- Playwright audit: 10 views x desktop/mobile, 0 px horizontal overflow, 0 clipped
  elements, 8 channel rows on Diagnostics, mono headings, Inter body.
- `npx vitest run`: 13/13. `npm run build`: success. `tsc -p`: clean.

## Known limits

- Login page was only exercised through the auth unit tests; the live project
  login was verified earlier at the API level.
- Charts are sparkline-scale by design; no zoom/pan.
- Fonts add ~1 MB to the bundle (two families, latin subsets).
- Mobile keeps dense tables inside scroll containers rather than stacking cards.

## Refinement pass (2026-12)

- Type scale: page headings 28 px, section 16 px, body 14.5 px, sensor values 34 px
  (28 px on mobile, 24 px page titles under 420 px).
- Overview rebuilt as a monitoring dashboard: status strip (device, telemetry
  freshness, source, model, actuation), four stat tiles, sockets in a 3x2 grid
  matching the PCB, device table.
- Live Monitoring is the flagship: four sensor cards with mV value, status, raw
  code and a real per-sensor sparkline, plus a multi-sensor trend chart fed by
  websocket samples the browser actually received (240 point cap, explicitly not
  backfilled from the database).
- Login: "// Scentinel" mark, tagline "Sense. Analyze. Detect.", decorative
  six-socket SVG (four lit, two dashed), same Supabase flow.
- Mobile: sticky header with menu toggle and overlay drawer; sensor grid 2-up
  then 1-up; no wrapped navigation.
- Wording: QUIET carries "not a safety certificate"; stale samples state
  "detection is suspended"; simulated data is labelled in the header and banner.
- Polling relaxed (Live 3 s, Channels 4 s, Overview 5 s, registry 8 s) to stay
  inside the authenticated 60/min limit with one tab.
- Fonts trimmed to latin subsets: JetBrains Mono 400/600, Inter 400/500.
- DOM audit: 0 em dashes, 0 middle dots, 0 px horizontal overflow on all ten
  screens at 1440x900 and 390x844.
