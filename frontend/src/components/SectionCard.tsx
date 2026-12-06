import { ReactNode } from "react";
import { Section } from "../api/client";
import { formatDateTime } from "../format";

const LABELS = {
  OK: ["section-ok", "Ažurno"],
  STALE: ["section-stale", "Zastarelo"],
  UNAVAILABLE: ["section-unavailable", "Ni na voljo"],
} as const;

interface Props<T> {
  title: string;
  section: Section<T>;
  children: (data: T) => ReactNode;
  /** Keep the status label but skip the STALE banner (the same banner is shown by a sibling card). */
  hideStaleBanner?: boolean;
}

export default function SectionCard<T>({ title, section, children, hideStaleBanner }: Props<T>) {
  const [cls, label] = LABELS[section.status];
  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <h2 style={{ marginBottom: 12 }}>
        {title}
        <span className={`section-status ${cls}`}>{label}</span>
      </h2>
      {section.status === "STALE" && !hideStaleBanner && (
        <p className="alert alert-info">
          Prikazani so zadnji znani podatki z {formatDateTime(section.asOf)}.
        </p>
      )}
      {section.status === "UNAVAILABLE" || section.data === null ? (
        <p role="status" style={{ color: "var(--text-secondary)" }}>
          Podatki trenutno niso na voljo.
        </p>
      ) : (
        children(section.data)
      )}
    </div>
  );
}
