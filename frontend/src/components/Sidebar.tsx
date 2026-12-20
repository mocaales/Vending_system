import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Activity,
  BarChart3,
  Box,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileText,
  LayoutDashboard,
  LogIn,
  LogOut,
  Map,
  Package,
  Receipt,
  ScrollText,
  Scale,
  ShieldCheck,
  User,
  Users,
  Warehouse,
} from "lucide-react";
import { useAuth } from "../auth/AuthContext";

type IconComponent = typeof LayoutDashboard;

interface NavItem {
  to: string;
  label: string;
  icon: IconComponent;
  adminOnly?: boolean;
  publicOk?: boolean;
}

const PUBLIC_ITEMS: NavItem[] = [
  { to: "/map", label: "Zemljevid", icon: Map, publicOk: true },
  { to: "/stanje", label: "Stanje storitev", icon: Activity, publicOk: true },
];

const PROTECTED_ITEMS: NavItem[] = [
  { to: "/", label: "Nadzorna plošča", icon: LayoutDashboard },
  { to: "/machines", label: "Avtomati", icon: Box },
  { to: "/products", label: "Izdelki", icon: Package },
  { to: "/inventory", label: "Zaloga", icon: Warehouse },
  { to: "/plan-polnjenja", label: "Plan polnjenja", icon: ClipboardList },
  { to: "/porocila", label: "Poročila", icon: BarChart3 },
  { to: "/operators", label: "Operaterji", icon: Users, adminOnly: true },
  { to: "/revizija", label: "Revizija", icon: ShieldCheck, adminOnly: true },
  { to: "/logs", label: "Dnevniki", icon: ScrollText, adminOnly: true },
  { to: "/reconciliations", label: "Uskladitve", icon: Scale },
  { to: "/closings", label: "Zaključki", icon: Receipt },
  { to: "/account", label: "Moj račun", icon: User },
];

const STORAGE_KEY = "vending.sidebar.collapsed";

export default function Sidebar() {
  const { operator, role, logout } = useAuth();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, collapsed ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [collapsed]);

  const isAuthed = operator !== null;
  const items: NavItem[] = isAuthed
    ? [...PUBLIC_ITEMS, ...PROTECTED_ITEMS.filter((i) => !i.adminOnly || role === "ADMIN")]
    : PUBLIC_ITEMS;

  const isActive = (to: string): boolean => {
    if (to === "/") return location.pathname === "/";
    return location.pathname === to || location.pathname.startsWith(to + "/");
  };

  return (
    <aside className={`sidebar ${collapsed ? "sidebar-collapsed" : ""}`} aria-label="Stranski meni">
      <div className="sidebar-head">
        <Link to={isAuthed ? "/" : "/stanje"} className="sidebar-brand" title="Vending System">
          <FileText size={22} strokeWidth={2.2} />
          {!collapsed && <span>Vending</span>}
        </Link>
        <button
          type="button"
          className="sidebar-toggle"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Razširi meni" : "Zloži meni"}
          title={collapsed ? "Razširi meni" : "Zloži meni"}
        >
          {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>
      </div>

      <nav className="sidebar-nav" aria-label={isAuthed ? "Glavna navigacija" : "Javna navigacija"}>
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`sidebar-link ${isActive(item.to) ? "sidebar-link-active" : ""}`}
              title={item.label}
            >
              <Icon size={20} strokeWidth={2} />
              <span className="sidebar-label">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="sidebar-foot">
        {isAuthed ? (
          <>
            {!collapsed && (
              <div className="sidebar-user">
                <div className="sidebar-user-email" title={operator?.email}>
                  {operator?.email}
                </div>
                {role && (
                  <span className={`badge ${role === "ADMIN" ? "badge-active" : "badge-stale"}`}>
                    {role === "ADMIN" ? "Skrbnik" : "Pregledovalec"}
                  </span>
                )}
              </div>
            )}
            <button
              type="button"
              className="sidebar-link sidebar-logout"
              onClick={logout}
              title="Odjava"
            >
              <LogOut size={20} strokeWidth={2} />
              <span className="sidebar-label">Odjava</span>
            </button>
          </>
        ) : (
          <Link to="/login" className="sidebar-link sidebar-login" title="Prijava">
            <LogIn size={20} strokeWidth={2} />
            <span className="sidebar-label">Prijava</span>
          </Link>
        )}
      </div>
    </aside>
  );
}
