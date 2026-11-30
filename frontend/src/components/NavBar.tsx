import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

// One entry per screen; other screens add their link here.
const LINKS: { to: string; label: string }[] = [
  { to: "/map", label: "Zemljevid" },
  { to: "/machines", label: "Avtomati" },
  { to: "/products", label: "Izdelki" },
  { to: "/inventory", label: "Zaloga" },
  { to: "/operators", label: "Operaterji" },
  { to: "/account", label: "Moj račun" },
  { to: "/reconciliations", label: "Uskladitve" },
  { to: "/closings", label: "Zaključki" },
];

export default function NavBar({ title }: { title: string }) {
  const { logout, operator } = useAuth();
  return (
    <div className="page-header">
      <h1>{title}</h1>
      <nav className="nav" aria-label="Glavna navigacija">
        <span style={{ color: "var(--text-secondary)", fontSize: "0.875rem" }}>
          {operator?.email}
        </span>
        {LINKS.map((l) => (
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
