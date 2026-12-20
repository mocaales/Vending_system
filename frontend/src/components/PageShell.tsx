import { ReactNode } from "react";
import Sidebar from "./Sidebar";

/**
 * Enoten okvir strani: levi stranski meni + glavno območje vsebine.
 * Stran z vsebino ohrani svoj `<h1>` in »page-header« za lastne akcije.
 */
export default function PageShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <Sidebar />
      <main className="app-main">{children}</main>
    </div>
  );
}
