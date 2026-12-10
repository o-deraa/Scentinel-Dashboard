import { api } from "./api";
import { usePoll } from "./hooks";
import { ProfilePanel } from "./ProfilePanel";
import { useAuth } from "./auth";
import { Card, Loading, ErrorNote, Pill, SectionHead } from "./ui";

export function Settings() {
  const cfg = usePoll(() => api.config(), 15000);
  const auth = useAuth();

  return (
    <section>
      <SectionHead
        title="Settings"
        sub="Hardware profile, runtime configuration and session."
      />

      <div className="grid-2">
        <Card title="Runtime configuration">
          {cfg.error && <ErrorNote what="Config" message={cfg.error} />}
          {!cfg.data ? <Loading what="configuration" /> : (
            <dl className="kv">
              <dt>Profile</dt><dd className="mono">{cfg.data.profile_id}</dd>
              <dt>Profile state</dt>
              <dd>{cfg.data.profile_verified ? <Pill tone="ok">verified</Pill> : <Pill tone="warn">unverified</Pill>}</dd>
              <dt>Features</dt><dd className="mono small">{cfg.data.features.join(", ")}</dd>
              <dt>Stale after</dt><dd className="mono">{cfg.data.stale_after_s} s</dd>
              <dt>Actuation</dt><dd>{cfg.data.actuation_enabled ? <Pill tone="bad">enabled</Pill> : <Pill tone="neut">disabled</Pill>}</dd>
            </dl>
          )}
        </Card>

        <Card title="Session">
          {auth.configured ? (
            <>
              <dl className="kv">
                <dt>User</dt><dd>{auth.email ?? "-"}</dd>
                <dt>Mode</dt><dd><Pill tone="cyan">supabase jwt</Pill></dd>
              </dl>
              <div className="row" style={{ marginTop: 14 }}>
                <button onClick={() => void auth.signOut()}>Sign out</button>
              </div>
            </>
          ) : (
            <>
              <p className="dim small">Local development mode: the backend dev token is used, no Supabase session.</p>
              <Pill tone="warn">no authentication configured</Pill>
            </>
          )}
        </Card>
      </div>

      <ProfilePanel />
    </section>
  );
}
