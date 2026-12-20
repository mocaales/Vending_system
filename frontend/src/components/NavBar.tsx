import { ReactNode } from "react";

/**
 * NavBar po prenovi (#240) ni več glavna navigacija — to vlogo prevzema
 * `<Sidebar/>` v PageShell. Tu ohranimo samo lahki glavi strani: naslov na levi
 * in slot za morebitne akcije na desni, da obstoječe strani z `<NavBar title="…"/>`
 * še naprej delajo brez sprememb.
 */
export default function NavBar({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="page-header">
      <h1>{title}</h1>
      {children ? <div className="nav">{children}</div> : null}
    </div>
  );
}
