import type { ReactNode } from "react";

export function SectionHead({ title, sub, right }: {
  title: string; sub?: ReactNode; right?: ReactNode;
}) {
  return (
    <div className="card-head" style={{ marginBottom: 14 }}>
      <div>
        <h2>{title}</h2>
        {sub && <p className="sub" style={{ marginBottom: 0 }}>{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Card({ title, right, children, className = "" }: {
  title?: string; right?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={`card ${className}`}>
      {(title || right) && (
        <div className="card-head">
          {title && <h3 style={{ margin: 0 }}>{title}</h3>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <dl className="stat">
      <dt>{label}</dt>
      <dd>{value}{hint && <small> {hint}</small>}</dd>
    </dl>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty"><b>{title}</b>{children}</div>;
}

export function Loading({ what }: { what: string }) {
  return <p className="loading">loading {what}</p>;
}

export function ErrorNote({ what, message }: { what: string; message: string }) {
  return <p className="error" role="alert">{what}: {message}</p>;
}

export function Pill({ tone, children }: {
  tone: "ok" | "warn" | "bad" | "neut" | "cyan" | "purple"; children: ReactNode;
}) {
  return <span className={`pill pill-${tone}`}>{children}</span>;
}

export function SourceTag({ source }: { source: string }) {
  const label: Record<string, string> = {
    physically_verified: "verified",
    owner_confirmed: "owner",
    reference_derived: "reference",
    proposed: "proposed",
    unconfigured: "unconfigured",
  };
  return <span className={`src src-${source}`}>{label[source] ?? source}</span>;
}
