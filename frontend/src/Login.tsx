import { useState } from "react";
import { useAuth } from "./auth";

function SensorArray() {
  // Decorative only: six sockets, four populated, two reserved. It mirrors the
  // board layout, it is not a data display.
  const xs = [18, 58, 98, 138, 178, 218];
  return (
    <svg className="login-art" viewBox="0 0 236 120" aria-hidden="true">
      <defs>
        <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#57d3e6" stopOpacity="0.55" />
          <stop offset="1" stopColor="#57d3e6" stopOpacity="0.05" />
        </linearGradient>
      </defs>
      {xs.map((x, i) => {
        const reserved = i >= 4;
        return (
          <g key={x}>
            <rect x={x} y="18" width="18" height="26" rx="3"
                  fill="none" stroke={reserved ? "#61748f" : "#57d3e6"}
                  strokeDasharray={reserved ? "3 3" : undefined} strokeOpacity="0.8" />
            <line x1={x + 9} y1="44" x2={x + 9} y2={reserved ? 68 : 92}
                  stroke={reserved ? "#61748f" : "url(#fade)"} strokeWidth="1.4"
                  strokeDasharray={reserved ? "2 3" : undefined} />
            {!reserved && (
              <circle cx={x + 9} cy="98" r="3" fill="#57d3e6" opacity="0.9">
                <animate attributeName="opacity" values="0.9;0.25;0.9" dur="3s"
                         begin={`${i * 0.35}s`} repeatCount="indefinite" />
              </circle>
            )}
          </g>
        );
      })}
      <text x="18" y="14" className="login-art-label">S1</text>
      <text x="218" y="14" className="login-art-label">S6</text>
    </svg>
  );
}

export function Login() {
  const { signIn, error } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    await signIn(email.trim(), password);
    setBusy(false);
  };

  return (
    <main className="login">
      <div className="login-brand">
        <span className="login-mark">//</span>
        <h1>Scentinel</h1>
      </div>
      <p className="login-tagline">Sense. Analyze. Detect.</p>
      <SensorArray />
      <p className="login-lead">
        Electronic nose research console. Sign in to monitor sensors, collect labelled
        sessions and manage SVM models.
      </p>

      <form onSubmit={submit} className="login-form">
        <label>Email
          <input type="email" autoComplete="username" value={email} required
                 onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>Password
          <input type="password" autoComplete="current-password" value={password} required
                 onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button className="primary" type="submit" disabled={busy}>
          {busy ? "signing in" : "Sign in"}
        </button>
      </form>

      {error && <p className="banner bad" role="alert">{error}</p>}

      <p className="footnote">
        Accounts are created by the project owner in Supabase. Public registration is disabled.
        Actuation stays disabled after login.
      </p>
    </main>
  );
}
