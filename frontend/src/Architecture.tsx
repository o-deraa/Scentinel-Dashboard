import { useState } from "react";
import { api } from "./api";
import { usePoll } from "./hooks";
import { Box, Scene, type Vec3 } from "./scene3d";
import { Info, PageHeader, Panel, Pill } from "./ui";
import { Icon } from "./Icon";

type Part = {
  id: string;
  label: string;
  sub: string;
  color: string;
  at: Vec3;
  size: { w: number; h: number; d: number };
  what: string;
  facts: { k: string; v: string }[];
};

const PCB = "#1a2028";
const SILK = "#232b34";
const SENSOR = "#ff7a45";
const SENSOR_IDLE = "#ffd166";
const ADC = "#a78bfa";
const MCU = "#7dd3fc";
const ACTUATOR = "#ffb020";
const EMPTY = "#39414b";

// Room view: where the unit sits and what it is pointed at. Coordinates are
// schematic centimetres, origin at the floor centre, y grows downward.
const ROOM: Part[] = [
  {
    id: "room-floor", label: "Room", sub: "enclosure", color: "#14181e",
    at: { x: 0, y: 0, z: 0 }, size: { w: 340, h: 6, d: 300 },
    what: "The test volume. The board samples the air in this room, not the air at the sensor inlet alone, so placement decides how fast a plume reaches the inlet.",
    facts: [{ k: "Scale", v: "schematic, not a measured plan" }],
  },
  {
    id: "room-wall", label: "Walls", sub: "mounting surface", color: "#171c22",
    at: { x: 0, y: -60, z: -150 }, size: { w: 340, h: 120, d: 6 },
    what: "The unit hangs on a wall at head height, clear of the floor where dust and steam collect. The enclosure is open at the inlet side so the sensors see moving air.",
    facts: [{ k: "Mount", v: "wall, above furniture height" }],
  },
  {
    id: "unit", label: "Scentinel unit", sub: "ESP32-C3 + 6 sockets", color: SENSOR,
    at: { x: 0, y: -80, z: -140 }, size: { w: 96, h: 32, d: 18 },
    what: "The sensor head. Six MQ sockets, one DHT11, two ADS1115 converters and the ESP32-C3 that samples them once a second and posts the result.",
    facts: [
      { k: "MCU", v: "ESP32-C3 SuperMini, Wi-Fi" },
      { k: "Sample rate", v: "1 Hz, batched on a slow link" },
      { k: "Inlets", v: "5 populated + 1 reserved" },
    ],
  },
  {
    id: "inlets", label: "Sensor inlets", sub: "gas path", color: SENSOR_IDLE,
    at: { x: 0, y: -80, z: -130 }, size: { w: 74, h: 12, d: 6 },
    what: "The five MQ cans face the room. A plume has to reach them, which is why the unit sits where air moves rather than in a dead corner.",
    facts: [{ k: "Detects", v: "smoke, LPG, CO, H2, air quality" }],
  },
  {
    id: "source", label: "Nuisance source", sub: "cooking / steam / dust", color: "#8b9099",
    at: { x: -62, y: -3, z: 32 }, size: { w: 18, h: 6, d: 18 },
    what: "The whole point of the project: burnt toast, a kettle, a candle or dust all raise a gas sensor. The unit has to tell that apart from a real fire signature instead of shrieking.",
    facts: [{ k: "Handled by", v: "multi-channel model, not a threshold" }],
  },
  {
    id: "pump", label: "Spray pump", sub: "GPIO 10 relay", color: ACTUATOR,
    at: { x: 62, y: -14, z: 62 }, size: { w: 34, h: 26, d: 34 },
    what: "A 5 V pump switched by a relay on GPIO 10, active HIGH through K1/Q3. It runs while a collection session is recording so the plume is reproducible, and it is the only actuator wired.",
    facts: [
      { k: "Pin", v: "GPIO 10, active HIGH" },
      { k: "Driver", v: "K1 relay, Q3, J3 connector" },
      { k: "Alarm actuation", v: "disabled: the alarm is virtual" },
    ],
  },
  {
    id: "nozzle", label: "Nozzle", sub: "spray direction", color: SENSOR_IDLE,
    at: { x: 62, y: -36, z: 62 }, size: { w: 8, h: 12, d: 8 },
    what: "Aim the nozzle at the source, not at the sensors: spraying straight into an MQ can reads as a huge step and teaches the model the wrong thing.",
    facts: [{ k: "Aim", v: "source side, offset from inlets" }],
  },
];

// Device view: the board itself. Positions are schematic.
function sockets(): Part[] {
  const map: { id: string; sensor: string; chan: string; detects: string; load: string; feature: string }[] = [
    { id: "S1", sensor: "MQ-2", chan: "0x48 · A0", detects: "smoke, LPG, methane, propane", load: "10 kΩ", feature: "yes" },
    { id: "S2", sensor: "MQ-5", chan: "0x48 · A1", detects: "LPG, natural gas, coal gas", load: "200 kΩ", feature: "yes" },
    { id: "S3", sensor: "MQ-7", chan: "0x48 · A2", detects: "carbon monoxide", load: "20 kΩ", feature: "yes" },
    { id: "S4", sensor: "MQ-8", chan: "0x48 · A3", detects: "hydrogen", load: "10 kΩ", feature: "yes" },
    { id: "S5", sensor: "empty", chan: "0x49 · A0", detects: "reserved for expansion", load: "-", feature: "no" },
    { id: "S6", sensor: "MQ-135", chan: "0x49 · A1", detects: "air quality: NH3, benzene, smoke", load: "10 kΩ", feature: "monitoring only" },
  ];
  const pos = [
    { x: -74, z: 58 }, { x: -26, z: 58 }, { x: 22, z: 58 },
    { x: -74, z: 8 }, { x: -26, z: 8 }, { x: 22, z: 8 },
  ];
  return map.map((s, i) => ({
    id: s.id,
    label: `${s.id} · ${s.sensor}`,
    sub: s.chan,
    color: s.sensor === "empty" ? EMPTY : SENSOR,
    at: { x: pos[i].x, y: -30, z: pos[i].z },
    size: { w: 26, h: 52, d: 26 },
    what: s.sensor === "empty"
      ? "S5 is wired to the second converter but deliberately unpopulated. An empty socket is not a fault, and the console must not report it as one."
      : `${s.sensor} detector. ${s.detects.charAt(0).toUpperCase()}${s.detects.slice(1)}.`,
    facts: [
      { k: "ADC", v: s.chan },
      { k: "Load resistor", v: s.load },
      { k: "SVM feature", v: s.feature },
    ],
  }));
}

const DEVICE: Part[] = [
  {
    id: "pcb", label: "Carrier board", sub: "3 × 2 socket array", color: PCB,
    at: { x: 0, y: 0, z: 0 }, size: { w: 210, h: 6, d: 150 },
    what: "The carrier that holds the sockets, the converters and the module. Six sockets in a 3 × 2 array, one of them reserved.",
    facts: [{ k: "Layout", v: "3 columns × 2 rows" }],
  },
  {
    id: "mcu", label: "ESP32-C3 SuperMini", sub: "I²C master", color: MCU,
    at: { x: 0, y: -12, z: -56 }, size: { w: 58, h: 12, d: 26 },
    what: "Samples the converters, averages four readings per channel, stamps boot id and sequence number, and posts JSON over TLS from the one keep-alive connection.",
    facts: [
      { k: "I²C SDA", v: "GPIO 6" },
      { k: "I²C SCL", v: "GPIO 7" },
      { k: "Status LED", v: "GPIO 8, active LOW" },
    ],
  },
  {
    id: "adc1", label: "ADS1115 #1", sub: "0x48", color: ADC,
    at: { x: -62, y: -9, z: 16 }, size: { w: 22, h: 8, d: 22 },
    what: "16-bit converter for S1–S4. All four inputs are used by the four gas channels that feed the classifier.",
    facts: [
      { k: "Address", v: "0x48" },
      { k: "Gain", v: "2/3, FSR 6.144 V" },
      { k: "Rate", v: "860 samples/s" },
    ],
  },
  {
    id: "adc2", label: "ADS1115 #2", sub: "0x49", color: ADC,
    at: { x: 62, y: -9, z: 16 }, size: { w: 22, h: 8, d: 22 },
    what: "Second converter for S5 (reserved) and S6 (MQ-135). MQ-135 is recorded and shown but stays out of the feature vector.",
    facts: [
      { k: "Address", v: "0x49" },
      { k: "Inputs used", v: "A0 empty, A1 MQ-135" },
    ],
  },
  {
    id: "dht", label: "DHT11", sub: "GPIO 2", color: ACTUATOR,
    at: { x: 76, y: -18, z: 58 }, size: { w: 14, h: 20, d: 10 },
    what: "Temperature and humidity. Both go into the classifier: a hot, dry room and a humid kitchen shift every gas reading, and humidity is how steam is told apart from smoke.",
    facts: [
      { k: "Pin", v: "GPIO 2 (also a boot strap pin)" },
      { k: "Range", v: "0–50 °C, 20–90 %RH" },
      { k: "SVM feature", v: "yes, two features" },
    ],
  },
  {
    id: "relay", label: "Relay K1", sub: "pump channel", color: ACTUATOR,
    at: { x: 76, y: -12, z: 8 }, size: { w: 26, h: 16, d: 24 },
    what: "Switches the spray pump through Q3. Active HIGH, so the pin idles low and the pump stays off when the board resets.",
    facts: [
      { k: "Pin", v: "GPIO 10" },
      { k: "Logic", v: "active HIGH" },
      { k: "Lease", v: "10 s renewable, auto-OFF" },
    ],
  },
  {
    id: "j3", label: "J3 pump out", sub: "connector", color: "#8b9099",
    at: { x: 76, y: -8, z: -30 }, size: { w: 14, h: 10, d: 12 },
    what: "Pump terminals. No mains voltage runs on this board: the pump is low voltage and the alarm itself is a virtual state, not a siren.",
    facts: [{ k: "Voltage", v: "pump rail, not mains" }],
  },
  ...sockets(),
];

const FLOW = [
  { t: "Acquire", n: "5 gas channels + temperature/humidity, once a second, 4-sample average per channel." },
  { t: "Normalise", n: "millivolts per channel, with age and quality, so a stale reading is never scored as fresh air." },
  { t: "Classify", n: "SVM over the labelled sessions; quiet classes versus fire classes, one verdict per sample." },
  { t: "Decide", n: "alarm policy applies a streak, then the state is QUIET, ALARM or UNKNOWN and is logged as an event." },
];

export function Architecture({ deviceId }: { deviceId: string }) {
  const [view, setView] = useState<"room" | "device">("device");
  const [selected, setSelected] = useState<string>("S1");
  const live = usePoll(() => api.live(deviceId), 6000, [deviceId]);
  const parts = view === "room" ? ROOM : DEVICE;
  const part = parts.find((p) => p.id === selected) ?? parts[0];

  const mv = (sensor: string) => {
    const key = `${sensor.toLowerCase()}_mv`;
    const v = live.data?.readings[key];
    return v == null ? null : `${Math.round(v)} mV`;
  };
  // A populated socket shows its live millivolts where there is one; an empty
  // socket shows its channel, never a fake reading.
  const meta = (p: Part) => {
    const sensor = p.label.includes(" · ") ? p.label.split(" · ")[1] : null;
    if (!sensor) return p.sub;
    return mv(sensor) ?? p.sub;
  };

  return (
    <section className="page page--room">
      <PageHeader
        title="Architecture"
        sub="Where the unit sits, what it is made of, and what each sensor is actually answering."
        right={<Pill tone="warn">socket mapping reference-derived</Pill>}
      />

      <div className="arch-view">
        <div className="seg" role="group" aria-label="Architecture view" style={{ alignSelf: "start" }}>
          <button aria-pressed={view === "device"} onClick={() => { setView("device"); setSelected("mcu"); }}>
            Device &amp; sensors
          </button>
          <button aria-pressed={view === "room"} onClick={() => { setView("room"); setSelected("unit"); }}>
            Room placement
          </button>
        </div>

        <div className="arch-layout">
          <Scene className="arch-stage">
            {(view === "room" ? ROOM : DEVICE).map((p) => (
              <Box key={p.id}
                   at={p.at} size={p.size} color={p.color}
                   raised={p.id === "pcb" || p.id === "room-floor"}
                   className={selected === p.id ? "" : "part-dim"}
                   role="button" tabIndex={0}
                   aria-label={`${p.label}: ${p.what}`}
                   onClick={() => setSelected(p.id)}
                   onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { setSelected(p.id); e.preventDefault(); } }} />
            ))}
          </Scene>

          <Panel title="Parts" right={<span className="dim small">{parts.length}</span>}>
            <div className="part-list">
              {parts.map((p) => (
                <button key={p.id} className="part-btn" aria-pressed={selected === p.id}
                        onClick={() => setSelected(p.id)}>
                  <span className="part-swatch" style={{ background: p.color }} aria-hidden="true" />
                  <span>{p.label}</span>
                  <span className="part-meta">{meta(p)}</span>
                </button>
              ))}
            </div>
          </Panel>
        </div>

        <Panel title={part.label}
               right={<span className="part-meta">{part.sub}</span>}>
          <p className="part-fn">{part.what}</p>
          <dl className="kv">
            {part.facts.map((f) => (
              <div key={f.k} style={{ display: "contents" }}>
                <dt>{f.k}</dt><dd className="mono">{f.v}</dd>
              </div>
            ))}
          </dl>
          <Info label="Why this is a drawing, not a photo">
            The scene is a schematic built from the hardware profile. Positions are illustrative;
            the socket to channel assignment comes from the EasyEDA design and has not been
            confirmed with a meter on the physical board.
          </Info>
        </Panel>
      </div>

      <Panel title="Sensor function">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Socket</th><th>Sensor</th><th>Answers the question</th>
                <th>Channel</th><th>Load</th><th>In classifier</th>
              </tr>
            </thead>
            <tbody>
              {sockets().map((s) => (
                <tr key={s.id} className={s.color === EMPTY ? "unmapped" : ""}>
                  <td className="mono">{s.id}</td>
                  <td className="mono">{s.label.split(" · ")[1]}</td>
                  <td>{s.facts[0] ? s.what.replace(/^.*?\. /, "") : "-"}</td>
                  <td className="mono">{s.sub}</td>
                  <td className="mono">{s.facts[1].v}</td>
                  <td className="mono">{s.facts[2].v}</td>
                </tr>
              ))}
              <tr>
                <td className="mono">—</td>
                <td className="mono">DHT11</td>
                <td>Temperature and humidity, the context that separates steam from smoke.</td>
                <td className="mono">GPIO 2</td>
                <td className="mono">—</td>
                <td className="mono">yes, 2 features</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="From sample to verdict">
        <div className="workflow">
          {FLOW.map((f, i) => (
            <div className="step" key={f.t}>
              <span className="step-num">{String(i + 1).padStart(2, "0")}</span>
              <div className="step-body">
                <div className="step-title">{f.t}</div>
                <div className="step-note">{f.n}</div>
              </div>
              <Icon name="live" size={14} />
            </div>
          ))}
        </div>
      </Panel>
    </section>
  );
}
