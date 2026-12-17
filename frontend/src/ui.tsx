import type { ReactNode } from "react";

// Shared primitives. Three weights only: page header, panel, and the spec strip
// that carries technical values without a box around each one.

export function PageHeader({ title, sub, right }: {
  title: string; sub?: ReactNode; right?: ReactNode;
}) {
  return (
    <div className="page-head">
      <div className="page-head-main">
        <h2>{title}</h2>
        {sub && <p className="sub">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

// Kept as the name the older screens import.
export const SectionHead = PageHeader;

export function Panel({ title, right, children, className = "", prime = false }: {
  title?: string; right?: ReactNode; children: ReactNode; className?: string; prime?: boolean;
}) {
  return (
    <section className={`panel${prime ? " panel--prime" : ""} ${className}`}>
      {(title || right) && (
        <div className="panel-head">
          {title && <h3>{title}</h3>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export const Card = Panel;

/** A data-sheet row: label and value cells separated by hairlines. */
export function Spec({ items }: { items: { k: string; v: ReactNode; big?: boolean }[] }) {
  return (
    <dl className="spec">
      {items.map((it) => (
        <div key={it.k}>
          <dt>{it.k}</dt>
          <dd className={it.big ? "big" : undefined}>{it.v}</dd>
        </div>
      ))}
    </dl>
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

/** Explanation that stays out of the way until asked for. Safety-critical text
 * never lives only here. */
export function Info({ label = "Details", children }: { label?: string; children: ReactNode }) {
  return (
    <details className="inline-note">
      <summary>{label}</summary>
      <p>{children}</p>
    </details>
  );
}

export function Empty({ title, children, action }: {
  title: string; children?: ReactNode; action?: ReactNode;
}) {
  return (
    <div className="empty">
      <b>{title}</b>
      {children}
      {action && <div className="row">{action}</div>}
    </div>
  );
}

export function Loading({ what }: { what: string }) {
  return <p className="loading">loading {what}</p>;
}

export function ErrorNote({ what, message }: { what: string; message: string }) {
  return <p className="error" role="alert">{what}: {message}</p>;
}

export function Pill({ tone, children }: {
  tone: "ok" | "warn" | "bad" | "neut" | "cyan" | "purple" | "ember" | "violet"; children: ReactNode;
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
