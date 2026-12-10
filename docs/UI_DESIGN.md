# Scentinel UI design - implemented state

This file describes what the app actually renders. Intent that is not in the
running interface does not belong here.

## Concept

A precision instrument console for an electronic nose. One focal element per
screen, hairline structure instead of a wall of boxes, and colour only where a
state needs it. Typography, composition and data density carry the identity; no
decorative graphics.

## Desktop scaling, what was actually wrong

Three causes, all in the layout rather than in taste:

1. The content column was capped at 1360 px inside a 208 px rail and pinned to the
   left edge, so a 1920 or 2560 screen carried 300 to 900 px of dead gutter on the
   right. That is why 125% zoom felt better: zoom made the column fill more of the
   eye, not more of the layout.
2. Every size was a fixed px value tuned on a 1440 laptop. On a 2560 monitor the
   same 14 px body and 10 px labels render physically smaller.
3. Every section was the same card: same surface, radius and padding. A screen
   could not express hierarchy no matter how wide it got.

Fixes: three page widths, centred, with fluid bounded type. No `zoom`, no
`transform: scale`.

## Width tracks

- `page--wide` 1880 px: Overview, Live Monitoring, Diagnostics, Data Collection,
  Datasets, Model Registry, Alarm & Events.
- `page--room` 1560 px: Sensor Testing.
- `page--focus` 1040 px: SVM Training, Settings.

All are centred with `margin-inline: auto`, so leftover space is symmetric rather
than dumped on the right. Measured right gap at 1920: 0 px. At 2560: 224 px on
each side of a 1880 track, a deliberate cap rather than an accident.

## Typography

Fluid and bounded, not viewport-proportional:

| Token | Value | Role |
|---|---|---|
| `t-hero` | `clamp(40px, 1.4vw + 22px, 60px)` | detection state |
| `t-page` | `clamp(26px, 0.7vw + 18px, 38px)` | page titles |
| `t-section` | `clamp(16px, 0.25vw + 13px, 19px)` | section headings |
| `t-reading` | `clamp(30px, 1.5vw + 9px, 46px)` | sensor readings |
| `t-metric` | `clamp(20px, 0.5vw + 12px, 28px)` | secondary metrics |
| `t-body` | `clamp(14px, 0.25vw + 10.5px, 16px)` | body |
| `t-meta` | `clamp(11.5px, 0.15vw + 10px, 13px)` | secondary text |
| `t-label` | `clamp(10px, 0.1vw + 9px, 11px)` | mono labels |

Measured: h2 27.6 px at 1366, 31.4 at 1920, 35.9 at 2560. Body 14 / 15.3 / 16.
Sensor reading 30 / 37.8 / 46. JetBrains Mono for brand, titles, readings,
identifiers, timestamps. Inter for navigation, controls, prose, table text.

## Colour

Unchanged charcoal set, used by state only:

| Token | Value |
|---|---|
| canvas / rail | `#0C0E12` / `#101216` |
| surface / elevated | `#15181E` / `#1D2128` |
| border / border-soft | `#2B3038` / `#23272E` |
| text / text-2 / text-3 | `#F1F3F5` / `#A1A1AA` / `#8B8B95` |
| cyan | `#67E8F9` live, active, technical |
| green | `#4ADE80` valid acquisition, fresh, quiet class |
| amber | `#FBBF24` warming, stale, unverified, blocked |
| red | `#F87171` alarm class, invalid, failure |
| purple | `#A78BFA` models, training, predictions |

Measured contrast at 1920: labels 5.7:1, spec labels 5.3:1, table headers 5.3:1,
secondary body 6.9:1, primary text 16:1, status bar 11:1.

## Component language

Two weights plus two strips, so sections differ by importance:

- `.panel` standard surface, no border, radius 6.
- `.panel--prime` elevated with a hairline border, used once per screen for the
  thing that screen is about.
- `.spec` / `.adc-facts` data-sheet strips: label above value, hairline between
  cells, no boxes inside boxes.
- `.chart-panel` visualisation surface, edge to edge, toolbar on top.
- `.sensor-card` measurement module: identity, socket, reading, quality, raw,
  trace, baseline delta.
- `.rec-panel` recording workspace, `.step` research workflow, `.dataset-row`
  library row, `.eng` engineering table, `.banner` contextual alert,
  `.empty` and `.sk-*` states.

Radius is 6 px for surfaces, 4 px for segmented controls, 3 px for status tags.
No pills, no glow, no shadows, no gradients beyond the skeleton shimmer.

## Shell

- Rail 232 px, rail background, hairline edge, scrollbars hidden.
- One integrated status bar: device selector, then three separate cells for API,
  socket and telemetry age, then account. An open socket is not hardware
  freshness, so they never share one light.
- Telemetry age comes from the device list last_seen and reads as prose ("12
  seconds ago"), never "8799.9 s".
- Device selection persists; with no stored choice the app prefers a physical
  device and otherwise the first transmitting one. A stored device that left the
  fleet keeps its option and says "(not in fleet)".
- The global footer is gone. Ingest and actuation rules live in Settings.

## Copy

- Page subtitles removed where they repeated the page name; kept only where they
  state what is being fetched or what the data cannot prove.
- Long explanations moved into Info disclosures (a labelled details block):
  channel mapping, ADC maths, verdict meaning, baseline rule, two counters,
  integrity, compatibility, ingest and actuation.
- Repeated disclaimers reduced to one contextual line per screen. Safety wording
  that must stay visible stays visible: stale telemetry, synthetic source, no
  model, insufficient samples, unverified mapping, actuation disabled.

## States

| Screen | Loading | Empty | Error | Stale |
|---|---|---|---|---|
| Diagnostics | title, spec strip, two 4-row table skeletons | no register map | retry | amber notice |
| Live | module tiles, chart skeleton, detection placeholders | nothing for device | retry copy | stale banner, muted readings |
| Datasets | 5-row skeleton | no sessions, link to collection | unavailable | n/a |
| Registry | 3-row skeleton | no models | unavailable | n/a |
| Alarm | tiles and rows | no events | alarm unavailable | n/a |
| Settings | field skeletons | n/a | config error | n/a |
| Collection | live modules | idle form | start or stop error | stale banner |
| Sensor Testing | chart skeleton | setup form | start error | n/a |

Slow requests over 2.5 s add a "Still loading" line naming the plausible cause.
Skeletons match the real geometry: Diagnostics blocks are 235 px in both states
and the transition measured 0.0009 layout shift.

## Per screen

- **Overview**: device identity and class verdict first, spec strip, acquisition
  rows, session trend, PCB socket array (3 x 2, S5 reserved), fleet table with
  Select.
- **Live Monitoring**: five measurement modules with socket and baseline delta,
  then the trend with window, scale and legend controls, then a compact detection
  row (decision and virtual alarm).
- **Diagnostics**: ADC spec strip with "VDD nominal", socket selector that
  highlights the matching register row and opens its details, ADC1 and ADC2
  engineering tables with right aligned numeric columns.
- **Sensor Testing**: setup, phase track (baseline, exposure, recovery), live
  trace with baseline band, statistics, result with an explicit
  insufficient-samples state, CSV export.
- **Data Collection**: recording band, five live modules, session-scoped chart,
  recent browser rows, completion summary, session history.
- **Datasets**: library rows with eligibility, source, CSV, selection, and a
  contextual synthetic note when a synthetic row is selected.
- **SVM Training**: readiness first, three steps, name, acknowledge, train,
  pipeline spec, holdout in a disclosure.
- **Model Registry**: active model panel, artifacts table, holdout codes
  translated, activation controls.
- **Alarm & Events**: alarm panel dominant, policy spec, event history.
- **Settings**: account, runtime, hardware profile, evidence and validation.

## Known limitations

- MQ-135 is not emitted by the simulator, so that module reads n/a on synthetic
  runs. The column exists for physical sessions.
- Chart history is the browser session; the backend serves no historical window.
- No per-sample endpoint exists for an open session, so recent rows are the
  browser frames and the persisted count comes from the session list.
- Screenshots were captured and measured programmatically. The agent that
  produced this pass has no vision model, so pixel judgement was replaced by
  geometry, contrast and overflow measurements. A human visual pass is still
  worth doing.
