import { useState } from "react";
import { useAuth } from "./auth";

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
      <h1>Scentinel</h1>
      <form onSubmit={submit} className="login-form">
        <label>Email
          <input type="email" autoComplete="username" value={email} required
                 onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>Password
          <input type="password" autoComplete="current-password" value={password} required
                 onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button type="submit" disabled={busy}>{busy ? "Signing in..." : "Sign in"}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="dim small">
        Accounts are created by the project owner in Supabase. Public registration is
        disabled; this console has no sign-up screen.
      </p>
    </main>
  );
}
