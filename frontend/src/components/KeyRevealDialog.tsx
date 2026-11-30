import { useEffect, useRef, useState } from "react";

// The key lives only in this component's props/state; it is never persisted or logged.
export default function KeyRevealDialog({
  machineKey,
  onClose,
}: {
  machineKey: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus(), []);

  const copy = async () => {
    await navigator.clipboard.writeText(machineKey);
    setCopied(true);
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.45)",
        display: "grid",
        placeItems: "center",
        zIndex: 50,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="key-dialog-title"
        className="card"
        style={{ maxWidth: 520, width: "calc(100% - 32px)" }}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
      >
        <h2 id="key-dialog-title" style={{ marginBottom: 12 }}>
          Ključ avtomata
        </h2>
        <p>
          Ključ je prikazan samo enkrat. Vnesite ga v nastavitve simulatorja (glava X-Machine-Key).
          Po zaprtju ga ni mogoče več prikazati.
        </p>
        <p style={{ margin: "12px 0" }}>
          <code style={{ wordBreak: "break-all" }}>{machineKey}</code>
        </p>
        <input
          readOnly
          aria-label="Ključ za kopiranje"
          value={machineKey}
          onFocus={(e) => e.currentTarget.select()}
        />
        <div className="flex-row" style={{ marginTop: 16 }}>
          <button type="button" onClick={copy}>
            Kopiraj
          </button>
          <button type="button" className="primary" ref={closeRef} onClick={onClose}>
            Ključ sem shranil
          </button>
          {copied && <span role="status">Kopirano.</span>}
        </div>
      </div>
    </div>
  );
}
