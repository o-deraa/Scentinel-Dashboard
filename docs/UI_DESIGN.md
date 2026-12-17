# Scentinel UI design - implemented state

This file describes what the app actually renders. Intent that is not in the
running interface does not belong here.

## Concept

A fire-command console for an electronic nose. Six areas on one top bar, one
focal element per screen, hairline structure instead of a wall of boxes, and
colour reserved for state. Red is a signal, not a theme: it appears only for an
active alarm or a sensor fault. The project exists to separate a real fire
signature from a nuisance source (cooking, steam, dust), and the interface is
built around that claim: verdict first, evidence second.

## Navigation map

One row of areas, replacing the previous 232 px left rail of ten entries.

| Area | Contains | Width track |
|---|---|---|
| Overview | merged Overview + Live Monitoring: verdict band, trend chart (on top, with its own Legend row), six sensor modules below it, decision + virtual alarm, fleet table | wide 1880 |
| Architecture | 3D device and room views, parts list, sensor function table, sample-to-verdict path | room 1560 |
| Data Collection | tabs: Recording (session chart on top with its Legend row, sensor cards below), Datasets | room 1560 |

Datasets rows carry View (a modal showing the first 100 rows in the same columns the CSV export writes), CSV download, and Delete. Delete is a two-step confirm; the backend refuses while the session is still recording or while any model lists it as training data. The panel header has Select all / Clear selection and Download selected, which fetches GET /datasets/export?ids=... as a zip of per-session CSVs.
| Model Training | tabs: Train, Registry | room 1560 |
| Alarm & Events | alarm panel, policy spec, event history | wide 1880 |
| Settings | account, runtime, hardware profile, evidence, validation | focus 1040 |

Dropped from navigation in this pass: Diagnostics, Sensor Testing, and Model
Registry as a top-level destination. `ChannelInspector.tsx` and
`ResponseTest.tsx` remain in the repository and are no longer routed; the
registry is now the second tab of Model Training. Dataset selection lives in
`App`, so a dataset ticked in Data Collection is already selected when Model
Training opens.

## Shell

- `.topbar` is sticky, 60 px at 1920, with the brand mark, the six areas, then
  the device selector and three status cells (API, socket, telemetry age) plus
  the account.
- An open socket is not hardware freshness, so API, socket and telemetry stay
  three separate cells. Telemetry age comes from the device list `last_seen` and
  reads as prose ("12 seconds ago").
- Between 1500 px and 980 px the bar is deliberately two rows: brand and status
  first, the six areas on their own scrollable line. Below 980 px it is three:
  brand, status, areas. No drawer, no scrim, no hidden navigation.
- The socket-event cell is the first thing dropped, at 1500 px.

## Architecture page

The drawing continues the login composition (`LoginArt` in `brand.tsx`): six
sockets in a 3 x 2 array, r 23 circles, drop lines to a baseline, and the
acquisition trace running to a verdict dot. On the Architecture page that same
drawing is developed into a wiring diagram with 12 hotspots and live values.

- **Device & sensors** (SVG, viewBox 960 x 392): S1-S6 sockets with name,
  channel and live millivolts; wiring to ADS1115 0x48 (A0-A3) and 0x49 (A0-A1);
  I2C bus to the ESP32-C3 (SDA GPIO6, SCL GPIO7); DHT11 on GPIO2; relay K1 on
  GPIO10; pump on J3; the acquisition trace along the bottom.
- **Room placement**: wall elevation with the unit, its five inlets and DHT11,
  an intake zone arc, a nuisance source with a plume, the spray pump and the
  nozzle aimed at the source.

The sockets show identity only (name and channel), never live millivolts: the page
is about the hardware. Clicking any part in the drawing opens a note anchored to
it with its usage and facts (clamped inside the drawing, flipped below near the
top edge, closed by Escape or a click on blank space); the parts list and the
detail panel below stay in sync with the selection. The drawing is schematic: positions are illustrative, and every
fact (pin, ADC channel, load resistor, whether the channel is an SVM feature) is
written in the parts list and the function table, not implied by the geometry.
The page states that the socket to channel mapping is reference-derived from the
EasyEDA design.

## Trend chart backfill

The chart used to start empty on every reload: it only ever held socket frames
received by that tab. `GET /api/v1/devices/{id}/series?limit=300` returns the
most recent stored samples oldest-first, and `seedHistory()` merges them into
the same buffer the socket feeds (deduped by timestamp, capped at 600 points).
Overview polls it on mount and every 20 s, so the graph is drawn from the first
second after load and keeps extending live.

## Colour

| Token | Value | Role |
|---|---|---|
| canvas / topbar | `#08090B` / `#0B0D10` | page and bar |
| surface / elevated | `#111418` / `#191D23` | panels, inputs |
| border / border-soft | `#2A2F37` / `#1F242B` | hairlines |
| text / text-2 / text-3 | `#F2F3F5` / `#B0B4BB` / `#8B9099` | primary, secondary, labels |
| ember | `#FF7A45` | working accent: brand, active control, active tab, links |
| amber | `#FFB020` | degraded, warming, pending, stale, recording |
| red | `#FF5A5F` | active alarm and sensor fault only |
| green | `#4ADE80` | quiet verdict, sensor ok |
| violet | `#A78BFA` | model output, prediction chips |
| steel | `#7DD3FC` | second data series, model adapters |

Recording is amber, not red. Red is shared by the alarm and by sensor faults and
by nothing else, so a routine recording never reads as a failure.

Chart series (identity only, never health): MQ-2 `#FF7A45`, MQ-5 `#FFD166`,
MQ-7 `#7DD3FC` (dashed), MQ-8 `#A78BFA` (dotted), MQ-135 `#9AA0A6`.

Measured contrast on the rendered surfaces:

| Pair | Ratio |
|---|---|
| text on canvas | 17.94:1 |
| text on surface | 16.63:1 |
| text-2 on surface | 8.88:1 |
| text-3 on surface | 5.76:1 |
| ember on surface | 7.14:1 |
| red on surface | 6.05:1 |
| amber on surface | 10.10:1 |
| green on surface | 10.60:1 |
| primary button text on ember | 7.49:1 |

## Typography

Fluid and bounded, not viewport-proportional:

| Token | Value | Role |
|---|---|---|
| `t-verdict` | `clamp(38px, 2.2vw + 16px, 74px)` | alarm state band |
| `t-hero` | `clamp(34px, 1.4vw + 18px, 56px)` | device identity |
| `t-page` | `clamp(24px, 0.7vw + 16px, 34px)` | page titles |
| `t-section` | `clamp(15px, 0.25vw + 12px, 18px)` | section headings |
| `t-reading` | `clamp(28px, 1.4vw + 9px, 42px)` | sensor readings |
| `t-metric` | `clamp(19px, 0.5vw + 11px, 26px)` | secondary metrics |
| `t-body` | `clamp(14px, 0.25vw + 10.5px, 16px)` | body |
| `t-meta` | `clamp(11.5px, 0.15vw + 10px, 13px)` | secondary text |
| `t-label` | `clamp(10px, 0.1vw + 9px, 11px)` | mono labels |

JetBrains Mono for titles, readings, identifiers and timestamps. Inter for prose,
controls and table text. Radius 5 px surfaces, 4 px controls, 3 px tags. No glow,
no soft shadows, no gradients except the skeleton shimmer.

## Measured layout

Playwright against a preview build, every area, three viewports:

| Viewport | Page width | Right gap | Horizontal overflow | h2 | Body |
|---|---|---|---|---|---|
| 1920 | 1880 wide track, 1560 room, 1040 focus | 20 / 180 / 440 | 0 px | 29.4 px | 15.3 px |
| 1366 | 1366 | 0 px | 0 px | 25.6 px | 14 px |
| 390 | 390 | 0 px | 0 px | 24 px | 14 px |

No text node under 10 px in any area at any of the three widths. The top bar is
60 px at 1920, 104 px at 1366 (two deliberate rows), 132 px at 390. The 3D stage
renders 78 faces, 77 with non-zero area, all inside the stage box at 1920.

## States

| Screen | Loading | Empty | Error | Stale |
|---|---|---|---|---|
| Overview | module tiles, chart skeleton | nothing for device, names the cause | retry copy | stale banner, muted readings |
| Architecture | live values absent, parts still listed | n/a (schematic) | n/a | n/a |
| Recording | live modules | idle form | start or stop error | stale banner |
| Datasets | 5-row skeleton | no sessions, link to recording | unavailable | n/a |
| Train | readiness first | no datasets selected | train error | n/a |
| Registry | 3-row skeleton | no models | unavailable | n/a |
| Alarm | tiles and rows | no events | alarm unavailable | n/a |
| Settings | field skeletons | n/a | config error | n/a |

Slow requests over 2.5 s add a "Still loading" line naming the plausible cause.
Skeletons reuse the real geometry; the Overview skeleton is the tile strip plus
the chart block, matching the loaded layout.

## Copy

- The Overview verdict is one sentence per state: alarm, quiet, unknown, no
  model. "Unknown is not safe" and "a quiet verdict is not a false-alarm
  certificate" stay visible, not inside a disclosure.
- Long explanations live in Info disclosures: channel mapping, verdict meaning,
  baseline rule, why the architecture drawing is schematic.
- Actuation stays stated where it matters: the pump is wired, the alarm is
  virtual, and the decision panel says so.

## Known limitations

- MQ-135 is not emitted by the simulator, so that module reads n/a on synthetic
  runs.
- Chart history is seeded from `/series` (last 300 stored samples) and keeps
  extending from the socket; a 15 min window clips at the 600-point cap.
- The architecture drawing is schematic and not to scale. Socket to channel
  assignment is reference-derived; no meter measurement is recorded yet.
- Measurements above came from Playwright geometry and computed contrast. The
  agent doing this pass has no vision model, so no pixel judgement was made; a
  human look at the captured screenshots is still worth doing.
