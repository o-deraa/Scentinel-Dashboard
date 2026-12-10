# Scentinel UI design system

## Concept: modern scientific instrument

Scentinel is a bench instrument with a screen, not an admin dashboard that happens
to show sensors. The interface is built from composition, hairlines, alignment and
typography rather than a grid of identical bordered cards. Colour is reserved for
state; structure comes from spacing and weight.

Three rules that drive every screen:

1. One primary element per screen. Overview leads with the detection state, Live
   Monitoring leads with the sensor trend.
2. Structure by composition, not by enclosure. Dividers, shared baselines and
   intentional negative space replace boxes inside boxes.
3. State is always stated in words. Colour reinforces, never replaces, the label.

## Identity

- Wordmark: `Scentinel`, JetBrains Mono 600.
- Tagline: `Sense. Analyze. Detect.`
- Mark: a chip body with a stepped acquisition trace that leaves the body and ends
  in a filled detection dot. Sensor array, signal, verdict. It is drawn at 32 units
  so it survives a 16 px favicon; the same geometry is the favicon in `index.html`.
- `//` still marks page titles only (`h2::before`). The DOM text stays plain, so
  accessibility and tests read "Diagnostics", not "// Diagnostics". Section
  headings and cards carry no prefix.

## Typography

Locally bundled, latin subsets only.

| Role | Family | Size |
|---|---|---|
| Wordmark | JetBrains Mono 600 | 17 px (26 px in the login art column) |
| Page title (`h2`) | JetBrains Mono 600 | clamp 24 to 32 px |
| Section heading (`h3`) | JetBrains Mono 600 | 16 px |
| Sensor reading (hero) | JetBrains Mono 600 | clamp 40 to 56 px |
| Reading row | JetBrains Mono 600 | 22 px |
| Technical values, IDs, timestamps | JetBrains Mono | 10.5 to 13.5 px |
| Body, navigation, buttons, labels | Inter | 15 px body, 14 px nav |

Uppercase mono labels are limited to 10.5 px eyebrows and table headers. No wide
letter spacing on reading text.

## Colour

| Token | Value | Meaning |
|---|---|---|
| `--canvas` | `#0C0E12` | page background |
| `--surface` | `#16191F` | cards, panels |
| `--elevated` | `#1D2128` | active navigation, controls, nested panels |
| `--border` / `--border-soft` | `#2B3038` / `#23272E` | structure and hairlines |
| `--text` | `#F1F3F5` | primary text |
| `--text-2` | `#A1A1AA` | secondary text |
| `--text-3` | `#8B8B95` | tertiary text, silkscreen, axes |
| `--cyan` | `#67E8F9` | live data, active navigation, technical information |
| `--green` | `#4ADE80` | connected, healthy acquisition, verified, quiet class |
| `--amber` | `#FBBF24` | warning, warming up, stale, unverified, unknown |
| `--red` | `#F87171` | alarm class, critical failure, invalid signal |
| `--purple` | `#A78BFA` | models, training, predictions |

Semantic rules are unchanged: green never means "air is safe", and a sensor that is
`ok` at acquisition level says nothing about the environment.

Chart series use identity colours only, never health: MQ-2 cyan, MQ-5 violet,
MQ-7 fuchsia, MQ-8 sky, MQ-135 light neutral, with solid, dashed and dotted line
styles so the series are distinguishable without colour.

Measured contrast on the shipped palette: body and secondary text 7.5:1, footnotes
5.2:1, eyebrow labels 5.7:1, reading rows 6.9:1 on their surfaces.

## Shell

- Rail 208 px, sticky, `--canvas` with a hairline right edge. Mark plus wordmark,
  tagline, then three groups: Monitor, Research, System. Icons come from one
  inline set (`Icon.tsx`, 24 px frame, 1.6 stroke, no dependency).
- Active navigation: `--elevated` surface, full-strength text, and a 2 px cyan bar
  on the rail edge. No pills, no glow.
- Header bar, sticky: device selector (`<select>` filled from `GET /devices`,
  selection persisted in `localStorage`, unknown ids shown as "(not in fleet list)"),
  last websocket frame, connection state, dev-auth marker.
- Rail footer: connection state, account email, sign out.
- Below 980 px the rail becomes a drawer behind a menu button, with a scrim and
  `aria-expanded`. Content is capped at 1360 px and padded 28 px (14 px on mobile).

## Phase A screens

### Login (`Login.tsx`)

Two columns on desktop. Left: mark, wordmark, tagline, a six-socket array feeding
a signal trace (decorative, `aria-hidden`), and a short statement of what the
console does. Right: a 360 px form with a labelled email field, a password field
with a show and hide control, the primary action, an inline error banner and a
note that accounts are created by the owner. Below 980 px the art column collapses
to a compact header and the form takes the full width. No public registration, no
development auth controls.

### Overview (`Overview.tsx`)

Order follows the operator's question, not the data model:

1. Hero: device id, telemetry freshness, source, and the detection state as the
   largest thing on the screen (QUIET, ALARM, UNKNOWN) with one sentence saying
   what that state does and does not mean. Right side: sensors ok, devices, model,
   actuation.
2. Sensor acquisition: one row per populated socket, value and quality stated in
   text.
3. Recent telemetry: the session trend, compact, explicitly browser-session only.
4. Physical socket array: SVG of the 3x2 PCB, derived from `/config` sockets and
   sensor map, showing per-socket name, ADC address, channel and millivolts.
   S5 is dashed and labelled "reserved, empty by design". No invented components.
5. Devices table, with a Select action that switches the whole console.

### Live Monitoring (`Live.tsx`)

One instrument workspace, not a card grid.

- Chart panel: window selector (60 s, 5 min, 15 min, session), scale selector
  (absolute mV, change from baseline), per-series legend toggles, real axes with
  timestamps and millivolt gridlines, a hover crosshair with a readout, a dot at
  the current value of every series, and gaps where samples are missing.
- Baseline-relative mode is disabled until a complete sample exists, and the
  baseline timestamp is printed under the chart. A sensor that never reports does
  not block the baseline for the others.
- Reading strip: sensor, millivolts, raw ADC code, quality, sample age, source. On
  narrow screens raw, age and source collapse; quality stays.
- Decision and virtual alarm panels, plus a disclosure for ADC, supply, sample
  and policy facts. Stale telemetry raises a banner that says detection is
  suspended and that this is not a safe reading.

## States

- Loading: mono `loading ...`, never a skeleton pretending to be data.
- Empty: dashed panel naming the reason.
- Error: inline red line with the HTTP detail; a missing device shows a named
  empty state instead of an infinite spinner.
- Offline: centred "Backend unreachable" screen with the mark and a retry.
- Stale: amber banner, detection suspended.
- Synthetic: cyan banner and a `simulated` tag wherever the source is shown.
- No model: detection state reads UNKNOWN with the reason "No model is active".

## Copy

Status names are readable: `no_model` is "No active model", `warming_up` is
"warming up", `reference_derived` is "reference", mapping evidence reads "channel
mapping not measured". Internal identifiers stay available in expandable technical
details. No em dashes and no middle dots in user-facing text, including the
separators between inline facts.

## Motion

Only feedback: 120 ms hover and focus transitions, nav state changes, loading
blink, chart crosshair. `prefers-reduced-motion` disables all animation and
transition. No decorative or continuous motion.

## Validation

Isolated stack used for the review: local backend on port 8020 with a scratch
SQLite database and dev auth, synthetic simulator only, two Vite dev servers (5180
dashboard, 5181 login with a placeholder Supabase config). No production data was
read or written.

- `npx tsc -p tsconfig.json --noEmit`: clean.
- `npm run build`: success.
- `npx vitest run`: 21 passed in 5 files (existing 17 plus 4 for chart gaps and
  baseline rules).
- Playwright: 6 passed against the isolated stack. The device selector change
  required the spec to select from the fleet instead of typing an id, and the Live
  assertion now checks the chart panel and strip.
- DOM audit: 0 px horizontal overflow on all ten screens at 1440x900 and 390x844;
  no clipped text nodes; no overlapping text in the socket SVG.
- Contrast measured in the browser, values above.

Screenshots (synthetic data, 1440x900 and 390x844):

```
C:\Users\dewan\AppData\Local\Temp\scentinel\ui-shots-v2\
  desktop-overview.png  desktop-live.png  desktop-live-tooltip.png
  desktop-live-baseline.png  desktop-live-legend-off.png
  desktop-overview-stale.png  desktop-live-stale.png
  desktop-overview-missing-device.png  desktop-live-missing-device.png
  desktop-backend-down.png  desktop-login.png
  desktop-login-password-visible.png
  mobile-overview.png  mobile-nav.png  mobile-live.png  mobile-login.png
```

## Known limits

- No trained model exists in the isolated review stack, so ALARM and QUIET states
  were exercised only through the code path, not captured live. The UNKNOWN and
  no-model states are the ones shown.
- MQ-135 is not sent by the synthetic simulator, so S6 reads "no reading". That is
  the honest state for this data, not a rendering bug.
- The chart history is browser-session only; the backend exposes no historical
  window. This is stated in the UI rather than worked around.
- Socket channel mapping is still reference derived and is labelled as such.
- Login was validated against a placeholder Supabase project; only its layout and
  interaction were exercised, not a real sign-in.
- Polling stays inside the authenticated 60/min budget with one tab: shell fleet
  15 s, Overview 12 s / 15 s / 20 s / 6 s, Live 3 s, Channels 4 s.
