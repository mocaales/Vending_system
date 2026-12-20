import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

interface NavLink {
  to: string;
  label: string;
  adminOnly?: boolean;
}

// One entry per screen; other screens add their link here.
const LINKS: NavLink[] = [
  { to: "/map", label: "Zemljevid" },
  { to: "/stanje", label: "Stanje storitev" },
  { to: "/machines", label: "Avtomati" },
  { to: "/products", label: "Izdelki" },
  { to: "/inventory", label: "Zaloga" },
  { to: "/plan-polnjenja", label: "Plan polnjenja" },
  { to: "/porocila", label: "Poročila" },
  { to: "/operators", label: "Operaterji", adminOnly: true },
  { to: "/revizija", label: "Revizija", adminOnly: true },
  { to: "/logs", label: "Dnevniki", adminOnly: true },
  { to: "/account", label: "Moj račun" },
  { to: "/reconciliations", label: "Uskladitve" },
  { to: "/closings", label: "Zaključki" },
];

export default function NavBar({ title }: { title: string }) {
  const { logout, operator, role } = useAuth();
  return (
    <div className="page-header">
      <h1>{title}</h1>
      <nav className="nav" aria-label="Glavna navigacija">
        <span style={{ color: "var(--text-secondary)", fontSize: "0.875rem" }}>
          {operator?.email}
        </span>
        {role && (
          <span
            className={`badge ${role === "ADMIN" ? "badge-active" : "badge-stale"}`}
            aria-label={`Vloga: ${role}`}
          >
            {role === "ADMIN" ? "Skrbnik" : "Pregledovalec"}
          </span>
        )}
        {LINKS.filter((l) => !l.adminOnly || role === "ADMIN").map((l) => (
          <Link key={l.to} to={l.to}>
            {l.label}
          </Link>
        ))}
        <button className="ghost" onClick={logout}>
          Odjava
        </button>
      </nav>
    </div>
  );
}
