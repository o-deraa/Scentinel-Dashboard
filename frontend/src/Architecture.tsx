import { useEffect, useRef, useState } from "react";
import { Info, PageHeader, Panel, Pill } from "./ui";
import { Icon } from "./Icon";

// The architecture drawing continues the login composition: six sockets in a
// 3 x 2 array feeding a signal trace. Same visual language, but here every part
// is a real hotspot: clicking one opens a note with what it does. Positions are
// schematic, and the sockets show identity, not live millivolts, so the drawing
// stays about the hardware.

type Facts = { k: string; v: string }[];
type Part = { id: string; label: string; sub: string; what: string; facts: Facts };

const DEVICE_PARTS: Part[] = [
  { id: "S1", label: "S1 · MQ-2", sub: "0x48 · A0", what: "MQ-2 detector. Smoke, LPG, methane and propane. The first channel a smoke plume reaches.", facts: [{ k: "ADC", v: "0x48 · A0" }, { k: "Load", v: "10 kΩ" }, { k: "SVM feature", v: "yes" }] },
  { id: "S2", label: "S2 · MQ-5", sub: "0x48 · A1", what: "MQ-5 detector. LPG, natural gas and coal gas.", facts: [{ k: "ADC", v: "0x48 · A1" }, { k: "Load", v: "200 kΩ" }, { k: "SVM feature", v: "yes" }] },
  { id: "S3", label: "S3 · MQ-7", sub: "0x48 · A2", what: "MQ-7 detector. Carbon monoxide. Its heater wants a 60 s high / 90 s low cycle, which a fixed 5 V supply cannot follow yet.", facts: [{ k: "ADC", v: "0x48 · A2" }, { k: "Load", v: "20 kΩ" }, { k: "SVM feature", v: "yes" }] },
  { id: "S4", label: "S4 · MQ-8", sub: "0x48 · A3", what: "MQ-8 detector. Hydrogen.", facts: [{ k: "ADC", v: "0x48 · A3" }, { k: "Load", v: "10 kΩ" }, { k: "SVM feature", v: "yes" }] },
  { id: "S5", label: "S5 · empty", sub: "0x49 · A0", what: "Wired to the second converter but deliberately unpopulated. An empty socket is not a fault and the console never reports it as one.", facts: [{ k: "ADC", v: "0x49 · A0" }, { k: "State", v: "reserved for expansion" }] },
  { id: "S6", label: "S6 · MQ-135", sub: "0x49 · A1", what: "MQ-135 air-quality channel: NH3, benzene, smoke. Recorded and shown, kept out of the classifier feature set.", facts: [{ k: "ADC", v: "0x49 · A1" }, { k: "Load", v: "10 kΩ" }, { k: "SVM feature", v: "monitoring only" }] },
  { id: "adc1", label: "ADS1115 #1", sub: "0x48", what: "16-bit converter for S1-S4. All four inputs are used by the gas channels that feed the model.", facts: [{ k: "Address", v: "0x48" }, { k: "Gain", v: "2/3, FSR 6.144 V" }, { k: "Rate", v: "860 samples/s" }] },
  { id: "adc2", label: "ADS1115 #2", sub: "0x49", what: "Second converter for S5 (reserved) and S6 (MQ-135).", facts: [{ k: "Address", v: "0x49" }, { k: "Inputs used", v: "A0 empty, A1 MQ-135" }] },
  { id: "mcu", label: "ESP32-C3 SuperMini", sub: "I2C master", what: "Samples the converters, averages four readings per channel, stamps boot id and sequence number, and posts JSON over one keep-alive TLS connection.", facts: [{ k: "I2C SDA", v: "GPIO 6" }, { k: "I2C SCL", v: "GPIO 7" }, { k: "Status LED", v: "GPIO 8, active LOW" }] },
  { id: "dht", label: "DHT11", sub: "GPIO 2", what: "Temperature and humidity, two classifier features. A hot dry room and a humid kitchen shift every gas reading; humidity is how steam is told apart from smoke.", facts: [{ k: "Pin", v: "GPIO 2 (boot strap pin)" }, { k: "Range", v: "0-50 C, 20-90 %RH" }, { k: "SVM feature", v: "yes, two features" }] },
  { id: "relay", label: "Relay K1", sub: "GPIO 10", what: "Switches the spray pump through Q3, active HIGH, so the pin idles low and the pump stays off through a reset.", facts: [{ k: "Pin", v: "GPIO 10" }, { k: "Logic", v: "active HIGH" }, { k: "Lease", v: "10 s renewable, auto-OFF" }] },
  { id: "pump", label: "Pump / J3", sub: "connector", what: "Spray pump terminals. Low-voltage pump rail, not mains; the alarm itself is a virtual state, not a siren.", facts: [{ k: "Voltage", v: "pump rail, not mains" }] },
];

const ROOM_PARTS: Part[] = [
  { id: "room", label: "Room", sub: "test volume", what: "The unit samples the air in the room, not the air inside the inlet alone, so placement decides how fast a plume reaches the sensors.", facts: [{ k: "Scale", v: "schematic, not a measured plan" }] },
  { id: "unit", label: "Scentinel unit", sub: "wall mount", what: "Sensor head hung at head height on a wall, clear of the floor where dust and steam collect. Open at the inlet side so the sensors see moving air.", facts: [{ k: "MCU", v: "ESP32-C3 SuperMini, Wi-Fi" }, { k: "Sample rate", v: "1 Hz, batched on a slow link" }, { k: "Inlets", v: "5 populated + 1 reserved" }] },
  { id: "source", label: "Nuisance source", sub: "cooking / steam / dust", what: "Burnt toast, a kettle, a candle, dust: each of these raises a gas sensor. The model has to tell that apart from a real fire signature instead of shrieking.", facts: [{ k: "Handled by", v: "multi-channel model, not a threshold" }] },
  { id: "pump", label: "Spray pump", sub: "GPIO 10", what: "Low-voltage pump on a relay, running while a collection session records so the plume is reproducible. The only actuator wired.", facts: [{ k: "Pin", v: "GPIO 10, active HIGH" }, { k: "Alarm actuation", v: "disabled: the alarm is virtual" }] },
  { id: "nozzle", label: "Nozzle", sub: "aim", what: "Aim at the source, not at the sensors: spraying straight into an MQ can reads as a huge step and teaches the model the wrong thing.", facts: [{ k: "Aim", v: "source side, offset from inlets" }] },
];

const COLS = [74, 170, 266];
const ROWS = [92, 192];

type Pick = (id: string, el: Element) => void;

function selectProps(id: string, selected: string, onPick: Pick, onLeave: () => void) {
  return {
    className: `as-part${selected === id ? " is-sel" : ""}${selected && selected !== id ? " is-dim" : ""}`,
    role: "button" as const,
    tabIndex: 0,
    "aria-label": `${id} details`,
    onClick: (e: React.MouseEvent<SVGGElement>) => onPick(id, e.currentTarget),
    // Hover (or keyboard focus) is what opens the note; a click only pins the
    // selection so the detail panel below follows it.
    onMouseEnter: (e: React.MouseEvent<SVGGElement>) => onPick(id, e.currentTarget),
    onMouseLeave: onLeave,
    onFocus: (e: React.FocusEvent<SVGGElement>) => onPick(id, e.currentTarget),
    onBlur: onLeave,
    onKeyDown: (e: React.KeyboardEvent<SVGGElement>) => {
      if (e.key === "Enter" || e.key === " ") { onPick(id, e.currentTarget); e.preventDefault(); }
    },
  };
}

function Socket({ id, cx, cy, selected, onPick, onLeave }: {
  id: string; cx: number; cy: number; selected: string; onPick: Pick; onLeave: () => void;
}) {
  const empty = id === "S5";
  const meta = DEVICE_PARTS.find((p) => p.id === id)!;
  const name = meta.label.split(" · ")[1];
  return (
    <g {...selectProps(id, selected, onPick, onLeave)}>
      <circle className="as-hit" cx={cx} cy={cy} r="30" />
      <circle cx={cx} cy={cy} r="23" fill="none"
              stroke={empty ? "#4b5058" : "var(--ember)"} strokeWidth="1.4"
              strokeOpacity={empty ? 0.9 : 0.55}
              strokeDasharray={empty ? "3 3" : undefined} />
      {!empty && (
        <>
          <circle cx={cx} cy={cy} r="15" fill="rgba(255,122,69,0.07)"
                  stroke="var(--ember)" strokeWidth="1" strokeOpacity="0.45" />
          <path d={`M${cx - 9} ${cy - 4}h18M${cx - 9} ${cy + 1}h18M${cx - 9} ${cy + 6}h18`}
                stroke="var(--ember)" strokeWidth="1" strokeOpacity="0.28" />
        </>
      )}
      <text className="as-id" x={cx} y={cy - 31} textAnchor="middle">{id}</text>
      <text className="as-name" x={cx} y={cy + 40} textAnchor="middle">{name}</text>
      <text className="as-sub" x={cx} y={cy + 53} textAnchor="middle">{meta.sub}</text>
    </g>
  );
}

function DeviceSvg({ selected, onPick, onLeave, onDismiss }: {
  selected: string; onPick: Pick; onLeave: () => void; onDismiss: () => void;
}) {
  const socketIds = ["S1", "S2", "S3", "S4", "S5", "S6"];
  const adcInput = (i: number) => (i < 4 ? 60 + i * 26 : 196 + (i - 4) * 32);

  return (
    <svg className="as-svg" viewBox="0 0 960 392" role="img"
         aria-label="Board schematic: six sensor sockets feeding two ADS1115 converters and the ESP32-C3"
         onClick={(e) => { if (!(e.target as Element).closest(".as-part")) onDismiss(); }}>
      {/* socket to converter wiring */}
      {socketIds.map((id, i) => {
        const cx = COLS[i % 3], cy = ROWS[Math.floor(i / 3)];
        const iy = adcInput(i);
        return (
          <path key={`w-${id}`}
                d={`M${cx + 23} ${cy} H300 V${iy} H352`}
                fill="none" stroke="#2b3038" strokeWidth="1" />
        );
      })}

      {/* converters */}
      <g {...selectProps("adc1", selected, onPick, onLeave)}>
        <rect className="as-hit" x="352" y="40" width="108" height="104" />
        <rect x="352" y="40" width="108" height="104" rx="5" fill="#14181e" stroke="var(--violet)" strokeWidth="1.2" strokeOpacity="0.6" />
        <text className="as-name" x="362" y="58">ADS1115</text>
        <text className="as-sub" x="362" y="72">0x48</text>
        {["A0", "A1", "A2", "A3"].map((a, i) => (
          <text key={a} className="as-pin" x="352" y={adcInput(i) + 3} textAnchor="end">{a}</text>
        ))}
      </g>
      <g {...selectProps("adc2", selected, onPick, onLeave)}>
        <rect className="as-hit" x="352" y="176" width="108" height="80" />
        <rect x="352" y="176" width="108" height="80" rx="5" fill="#14181e" stroke="var(--violet)" strokeWidth="1.2" strokeOpacity="0.6" />
        <text className="as-name" x="362" y="194">ADS1115</text>
        <text className="as-sub" x="362" y="208">0x49</text>
        {["A0", "A1"].map((a, i) => (
          <text key={a} className="as-pin" x="352" y={adcInput(4 + i) + 3} textAnchor="end">{a}</text>
        ))}
      </g>

      {/* I2C bus */}
      <path d="M460 92 H520 M460 216 H520" fill="none" stroke="var(--steel)" strokeWidth="1" strokeOpacity="0.5" />
      <text className="as-sub" x="466" y="86">SDA GPIO6</text>
      <text className="as-sub" x="466" y="232">SCL GPIO7</text>

      {/* MCU */}
      <g {...selectProps("mcu", selected, onPick, onLeave)}>
        <rect className="as-hit" x="520" y="70" width="132" height="170" />
        <rect x="520" y="70" width="132" height="170" rx="6" fill="#14181e" stroke="var(--steel)" strokeWidth="1.2" strokeOpacity="0.65" />
        <text className="as-name" x="532" y="90">ESP32-C3</text>
        <text className="as-sub" x="532" y="104">SuperMini · Wi-Fi</text>
        <text className="as-sub" x="532" y="132">sample 1 Hz</text>
        <text className="as-sub" x="532" y="148">POST /telemetry</text>
        <text className="as-sub" x="532" y="164">keep-alive TLS</text>
      </g>

      {/* DHT11 */}
      <g {...selectProps("dht", selected, onPick, onLeave)}>
        <rect className="as-hit" x="532" y="262" width="56" height="54" />
        <rect x="532" y="262" width="56" height="54" rx="5" fill="#14181e" stroke="var(--amber)" strokeWidth="1.2" strokeOpacity="0.65" />
        <text className="as-name" x="540" y="280">DHT11</text>
        <text className="as-sub" x="540" y="294">T / RH</text>
        <text className="as-sub" x="540" y="308">GPIO 2</text>
      </g>
      <path d="M560 262 V241" fill="none" stroke="var(--amber)" strokeWidth="1" strokeOpacity="0.55" />

      {/* relay and pump */}
      <g {...selectProps("relay", selected, onPick, onLeave)}>
        <rect className="as-hit" x="710" y="112" width="92" height="68" />
        <rect x="710" y="112" width="92" height="68" rx="5" fill="#14181e" stroke="var(--amber)" strokeWidth="1.2" strokeOpacity="0.65" />
        <text className="as-name" x="720" y="132">Relay K1</text>
        <text className="as-sub" x="720" y="148">GPIO 10</text>
        <text className="as-sub" x="720" y="164">active HIGH</text>
      </g>
      <path d="M652 146 H710" fill="none" stroke="var(--amber)" strokeWidth="1" strokeOpacity="0.55" />

      <g {...selectProps("pump", selected, onPick, onLeave)}>
        <rect className="as-hit" x="853" y="119" width="54" height="54" />
        <circle cx="880" cy="146" r="27" fill="none" stroke="var(--amber)" strokeWidth="1.2" strokeOpacity="0.65" />
        <text className="as-name" x="880" y="143" textAnchor="middle">Pump</text>
        <text className="as-sub" x="880" y="158" textAnchor="middle">J3</text>
      </g>
      <path d="M802 146 H853" fill="none" stroke="var(--amber)" strokeWidth="1" strokeOpacity="0.55" />

      {/* sockets, on top of their wiring */}
      {socketIds.map((id, i) => (
        <Socket key={id} id={id}
                cx={COLS[i % 3]} cy={ROWS[Math.floor(i / 3)]}
                selected={selected} onPick={onPick} onLeave={onLeave} />
      ))}

      {/* the login composition: acquisition trace through to the verdict */}
      <line x1="24" y1="356" x2="936" y2="356" stroke="#2b3038" strokeWidth="1" />
      <path d="M40 356h22l9-13 11 24 11-31 11 29 11-24 11 19 11-28 11 22 11-13 11 17 11-10 11 8 11-5 11 9 11-6 11 4 11-4 11 5 11-3 11 3 11-3 11 2 11-2 11 2"
            fill="none" stroke="var(--ember)" strokeWidth="1.4" strokeOpacity="0.8"
            strokeLinejoin="round" strokeLinecap="round" />
      <circle cx="936" cy="356" r="3" fill="var(--ember)" />
      <text className="as-sub" x="40" y="380">acquisition → features → verdict</text>
      <text className="as-sub" x="880" y="380" textAnchor="end">classify</text>
    </svg>
  );
}

function RoomSvg({ selected, onPick, onLeave, onDismiss }: {
  selected: string; onPick: Pick; onLeave: () => void; onDismiss: () => void;
}) {
  return (
    <svg className="as-svg" viewBox="0 0 960 392" role="img"
         aria-label="Room elevation: wall-mounted unit above a nuisance source, spray pump on the floor"
         onClick={(e) => { if (!(e.target as Element).closest(".as-part")) onDismiss(); }}>
      {/* room shell */}
      <g {...selectProps("room", selected, onPick, onLeave)}>
        <rect className="as-hit" x="60" y="40" width="600" height="290" />
        <path d="M60 40 H660 V330 H60 Z" fill="none" stroke="#2b3038" strokeWidth="1.2" />
        <line x1="24" y1="330" x2="936" y2="330" stroke="#2b3038" strokeWidth="1.2" />
        <text className="as-sub" x="70" y="60">room · schematic elevation</text>
      </g>

      {/* unit on the wall */}
      <g {...selectProps("unit", selected, onPick, onLeave)}>
        <rect className="as-hit" x="150" y="78" width="180" height="92" />
        <rect x="150" y="96" width="150" height="52" rx="4" fill="none" stroke="var(--ember)" strokeWidth="1.4" strokeOpacity="0.7" />
        <text className="as-name" x="150" y="86">Scentinel unit</text>
        <text className="as-sub" x="150" y="166">wall mount · 5 inlets + DHT11</text>
        {[0, 1, 2, 3, 4].map((i) => (
          <circle key={i} cx={172 + i * 24} cy="122" r="7" fill="none" stroke="var(--ember)" strokeWidth="1" strokeOpacity="0.6" />
        ))}
        <rect x="292" y="108" width="26" height="26" rx="3" fill="none" stroke="var(--amber)" strokeWidth="1.1" strokeOpacity="0.7" />
      </g>

      {/* intake zone */}
      <path d="M150 148 Q225 230 300 148" fill="none" stroke="var(--ember)" strokeWidth="1"
            strokeOpacity="0.3" strokeDasharray="4 5" />
      <text className="as-sub" x="225" y="252" textAnchor="middle">intake zone</text>

      {/* nuisance source with plume */}
      <g {...selectProps("source", selected, onPick, onLeave)}>
        <rect className="as-hit" x="220" y="160" width="80" height="205" />
        <rect x="230" y="304" width="52" height="18" rx="3" fill="none" stroke="var(--text-3)" strokeWidth="1.2" />
        <path d="M244 304 C232 268 262 258 248 226 C236 200 262 190 252 166"
              fill="none" stroke="var(--amber)" strokeWidth="1.2" strokeOpacity="0.6"
              strokeDasharray="3 4" />
        <text className="as-name" x="230" y="346">nuisance source</text>
        <text className="as-sub" x="230" y="360">cooking · steam · dust</text>
      </g>

      {/* pump and nozzle */}
      <g {...selectProps("pump", selected, onPick, onLeave)}>
        <rect className="as-hit" x="636" y="258" width="72" height="90" />
        <rect x="640" y="270" width="64" height="60" rx="4" fill="none" stroke="var(--amber)" strokeWidth="1.2" strokeOpacity="0.7" />
        <text className="as-name" x="672" y="264" textAnchor="middle">Spray pump</text>
        <text className="as-sub" x="672" y="348" textAnchor="middle">GPIO 10 · relay K1</text>
      </g>
      <g {...selectProps("nozzle", selected, onPick, onLeave)}>
        <rect className="as-hit" x="500" y="264" width="145" height="30" />
        <path d="M640 286 H520" fill="none" stroke="var(--amber)" strokeWidth="1.1" strokeOpacity="0.6" strokeDasharray="5 4" />
        <path d="M520 286 l-16 -6 v12 z" fill="var(--amber)" fillOpacity="0.8" />
        <text className="as-sub" x="560" y="278">nozzle aimed at the source</text>
      </g>
    </svg>
  );
}

export function Architecture() {
  const [view, setView] = useState<"device" | "room">("device");
  const [selected, setSelected] = useState("mcu");
  const [pop, setPop] = useState<{ id: string; left: number; top: number; mode: "right" | "left" | "above" | "below" } | null>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const stageRef = useRef<HTMLDivElement>(null);
  const parts = view === "device" ? DEVICE_PARTS : ROOM_PARTS;
  const part = parts.find((p) => p.id === selected) ?? parts[0];

  const pick = (id: string, el: Element) => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    setSelected(id);
    const stage = stageRef.current?.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    if (!stage) return;
    // The note sits beside the part, never on top of it: right of the part when
    // there is room, otherwise left, and when neither side fits it goes above
    // or below the part instead, centred on it.
    const W = Math.min(320, stage.width - 24);
    const px = rect.left - stage.left;
    const py = rect.top - stage.top;
    let mode: "right" | "left" | "above" | "below" = "right";
    let left = px + rect.width + 14;
    if (left + W > stage.width - 8) { mode = "left"; left = px - W - 14; }
    if (left < 8) {
      left = Math.max(W / 2 + 8, Math.min(stage.width - W / 2 - 8, px + rect.width / 2));
      mode = py > 150 ? "above" : "below";
    }
    const top = (mode === "right" || mode === "left") ? py + rect.height / 2
      : mode === "above" ? py - 14 : py + rect.height + 14;
    setPop({ id, left, top, mode });
  };
  const onLeave = () => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setPop(null), 120);
  };

  // Escape closes the note, like any other popover.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPop(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const popPart = pop ? parts.find((p) => p.id === pop.id) : null;

  return (
    <section className="page page--room">
      <PageHeader
        title="Architecture"
        sub="Where the unit sits, what it is made of, and what each sensor is answering."
        right={<Pill tone="warn">socket mapping reference-derived</Pill>}
      />

      <div className="arch-view">
        <div className="seg" role="group" aria-label="Architecture view" style={{ alignSelf: "start" }}>
          <button aria-pressed={view === "device"}
                  onClick={() => { setView("device"); setSelected("mcu"); setPop(null); }}>
            Device &amp; sensors
          </button>
          <button aria-pressed={view === "room"}
                  onClick={() => { setView("room"); setSelected("unit"); setPop(null); }}>
            Room placement
          </button>
        </div>

        <div className="arch-layout">
          <div className="arch-stage" ref={stageRef}>
            {view === "device"
              ? <DeviceSvg selected={selected} onPick={pick} onLeave={onLeave} onDismiss={() => setPop(null)} />
              : <RoomSvg selected={selected} onPick={pick} onLeave={onLeave} onDismiss={() => setPop(null)} />}

            {pop && popPart && (
              <div className={`as-pop is-${pop.mode}`} role="dialog"
                   aria-label={`${popPart.label} function`}
                   style={{ left: pop.left, top: pop.top }}
                   onMouseEnter={() => { if (hideTimer.current) window.clearTimeout(hideTimer.current); }}
                   onMouseLeave={onLeave}>
                <b>{popPart.label}</b>
                <p>{popPart.what}</p>
                <dl>
                  {popPart.facts.map((f) => (
                    <div key={f.k}><dt>{f.k}</dt><dd>{f.v}</dd></div>
                  ))}
                </dl>
              </div>
            )}
          </div>

          <Panel title="Parts" right={<span className="dim small">{parts.length}</span>}>
            <div className="part-list">
              {parts.map((p) => (
                <button key={p.id} className="part-btn" aria-pressed={selected === p.id}
                        onClick={() => setSelected(p.id)}>
                  <span>{p.label}</span>
                  <span className="part-sub">{p.sub}</span>
                </button>
              ))}
            </div>
          </Panel>
        </div>

        <Panel title={part.label} right={<span className="part-meta">{part.sub}</span>}>
          <p className="part-fn">{part.what}</p>
          <dl className="kv">
            {part.facts.map((f) => (
              <div key={f.k} style={{ display: "contents" }}>
                <dt>{f.k}</dt><dd className="mono">{f.v}</dd>
              </div>
            ))}
          </dl>
          <Info label="Why this is a drawing, not a photo">
            The diagram continues the login artwork and is built from the hardware profile. Positions
            are schematic; the socket to channel assignment comes from the EasyEDA design and has not
            been confirmed with a meter on the physical board.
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
              {DEVICE_PARTS.filter((p) => /^S\d$/.test(p.id)).map((p) => (
                <tr key={p.id} className={p.id === "S5" ? "unmapped" : ""}>
                  <td className="mono">{p.id}</td>
                  <td className="mono">{p.label.split(" · ")[1]}</td>
                  <td>{p.what.replace(/^.*?\.\s/, "")}</td>
                  <td className="mono">{p.sub}</td>
                  <td className="mono">{p.facts.find((f) => f.k === "Load")?.v ?? "-"}</td>
                  <td className="mono">{p.facts.find((f) => f.k === "SVM feature")?.v ?? "-"}</td>
                </tr>
              ))}
              <tr>
                <td className="mono">-</td>
                <td className="mono">DHT11</td>
                <td>Temperature and humidity, the context that separates steam from smoke.</td>
                <td className="mono">GPIO 2</td>
                <td className="mono">-</td>
                <td className="mono">yes, 2 features</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="From sample to verdict">
        <div className="workflow">
          {[
            { t: "Acquire", n: "5 gas channels + temperature/humidity, once a second, 4-sample average per channel." },
            { t: "Normalise", n: "millivolts per channel with age and quality, so a stale reading is never scored as fresh air." },
            { t: "Classify", n: "SVM over the labelled sessions; quiet classes versus fire classes, one verdict per sample." },
            { t: "Decide", n: "alarm policy applies a streak, then the state is QUIET, ALARM or UNKNOWN and is logged as an event." },
          ].map((f, i) => (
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
