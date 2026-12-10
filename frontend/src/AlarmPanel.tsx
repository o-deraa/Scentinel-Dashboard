import { useState } from "react";
import { api } from "./api";

export function AlarmPanel({ deviceId, alarm, onAck }: {
  deviceId: string;
  alarm: {
    state: "QUIET" | "ALARM" | "UNKNOWN"; alarm_streak: number; quiet_streak: number;
    last_label: string | null; acked_at: string | null; acked_by: string | null;
    policy: { version: number; name: string }; actuation_enabled: boolean;
  };
  onAck?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const ack = async () => {
    setBusy(true); setError(null);
    try {
      await api.ackAlarm(deviceId, note);
      onAck?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "ack failed");
    } finally {
      setBusy(false);
    }
  };

  const cls = alarm.state === "ALARM" ? "alarm-state alarm-on"
    : alarm.state === "QUIET" ? "alarm-state alarm-quiet" : "alarm-state alarm-unknown";

  return (
    <div className={cls}>
      <h3>Virtual alarm</h3>
      <p className="alarm-state-value" data-testid="alarm-state">{alarm.state}</p>
      <dl className="kv">
        <dt>Policy</dt><dd>{alarm.policy.name} v{alarm.policy.version}</dd>
        <dt>Last label</dt><dd>{alarm.last_label ?? "-"}</dd>
        <dt>Streaks</dt><dd>{alarm.alarm_streak} alarm / {alarm.quiet_streak} quiet</dd>
        <dt>Acknowledged</dt>
        <dd>{alarm.acked_at ? `${alarm.acked_by} @ ${alarm.acked_at}` : "no"}</dd>
        <dt>Actuation</dt><dd className="dim">disabled (no hardware output)</dd>
      </dl>
      {alarm.state === "ALARM" && (
        <div className="row">
          <input placeholder="acknowledgement note" value={note}
                 onChange={(e) => setNote(e.target.value)} />
          <button onClick={ack} disabled={busy}>Acknowledge</button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
      {alarm.state === "QUIET" && (
        <p className="dim small">Quiet means the model classified this sample as a quiet class. It is not a safety certificate.</p>
      )}
      {alarm.state === "UNKNOWN" && (
        <p className="banner warn">No usable prediction: this is not evidence of safety.</p>
      )}
    </div>
  );
}
