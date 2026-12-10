import { api } from "./api";
import { usePoll } from "./hooks";
import { Card, Empty, ErrorNote, Loading, Pill, SectionHead } from "./ui";
import { AlarmPanel } from "./AlarmPanel";

export function AlarmEvents({ deviceId }: { deviceId: string }) {
  const alarm = usePoll(() => api.alarmState(deviceId), 6000, [deviceId]);
  const policy = usePoll(() => api.alarmPolicy(), 30000);
  const events = usePoll(() => api.events(), 10000);

  if (alarm.error) return <ErrorNote what="Alarm" message={alarm.error} />;
  if (!alarm.data) return <Loading what="alarm state" />;

  const classMap = (policy.data?.class_map ?? {}) as Record<string, string>;
  const groups = Object.entries(classMap).reduce<Record<string, string[]>>((acc, [k, v]) => {
    (acc[v] ??= []).push(k);
    return acc;
  }, {});

  return (
    <section>
      <SectionHead
        title="Alarm & Events"
        sub="Virtual policy state for this device, plus the event trail. No hardware output."
        right={<Pill tone="neut">actuation disabled</Pill>}
      />

      <AlarmPanel deviceId={deviceId} alarm={alarm.data} onAck={() => alarm.reload()} />

      <div className="grid-2">
        <Card title="Policy">
          {policy.data
            ? <>
                <dl className="kv">
                  <dt>Name</dt><dd className="mono">{String(policy.data.name)}</dd>
                  <dt>Version</dt><dd className="mono">v{String(policy.data.version)}</dd>
                  <dt>Trigger</dt><dd className="mono">
                    {String((policy.data.defaults as Record<string, unknown>)?.trigger_consecutive)} consecutive
                  </dd>
                  <dt>Recovery</dt><dd className="mono">
                    {String((policy.data.defaults as Record<string, unknown>)?.recovery_consecutive)} consecutive
                  </dd>
                </dl>
                {Object.entries(groups).map(([verdict, labels]) => (
                  <div key={verdict} style={{ marginTop: 12 }}>
                    <Pill tone={verdict === "ALARM" ? "bad" : verdict === "QUIET" ? "ok" : "warn"}>
                      {verdict}
                    </Pill>
                    <div className="dim small" style={{ marginTop: 6 }}>
                      {labels.join(", ")}
                    </div>
                  </div>
                ))}
              </>
            : <Loading what="policy" />}
        </Card>

        <Card title="Recent events">
          {events.error && <ErrorNote what="Events" message={events.error} />}
          {!events.data ? <Loading what="events" /> : events.data.events.length === 0 ? (
            <Empty title="No events recorded">Alarm changes, trainings and session actions appear here.</Empty>
          ) : (
            <div className="table-wrap"><table>
              <thead><tr><th>When</th><th>Kind</th><th>Detail</th></tr></thead>
              <tbody>
                {events.data.events.slice(0, 12).map((e) => (
                  <tr key={e.id}>
                    <td className="mono small">{new Date(e.at).toLocaleTimeString()}</td>
                    <td><Pill tone={e.kind === "detection" ? "bad" : e.kind === "model" ? "purple" : "neut"}>
                      {e.kind}
                    </Pill></td>
                    <td className="small dim">{e.device_id}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        </Card>
      </div>
    </section>
  );
}
