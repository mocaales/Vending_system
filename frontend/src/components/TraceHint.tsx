import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "../auth/AuthContext";

interface Props {
  traceId: string;
  // Prikaz kot inline opomba ali bolj viden blok; privzeto inline.
  variant?: "inline" | "block";
}

/**
 * Prikaže `traceId` tako, da operater lahko najde ustrezen log.
 * ADMIN dobi povezavo na stran Dnevniki s prednastavljenim filtrom; VIEWER samo gumb za kopiranje.
 */
export function TraceHint({ traceId, variant = "inline" }: Props) {
  const { role } = useAuth();
  if (!traceId) return null;
  const Tag = variant === "block" ? "div" : "span";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(traceId);
      toast.success("Koda za sledenje kopirana.");
    } catch {
      toast.error("Kopiranja ni bilo mogoče izvesti.");
    }
  };

  return (
    <Tag className="trace-hint" style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
      Koda za sledenje: <code>{traceId}</code>{" "}
      <button
        type="button"
        onClick={copy}
        className="ghost"
        style={{ padding: "2px 6px", fontSize: "0.75rem" }}
      >
        Kopiraj
      </button>
      {role === "ADMIN" && (
        <>
          {" "}
          <Link to={`/logs?correlationId=${encodeURIComponent(traceId)}`}>Odpri dnevnike</Link>
        </>
      )}
    </Tag>
  );
}
