import { ReactNode } from "react";
import { PublicMachine } from "../api/client";
import { formatDateTime } from "../format";

interface Props {
  machines: PublicMachine[];
  selectedId?: string;
  onSelect: (id: string) => void;
  // Rendered directly after the selected item (details next to / under the list).
  renderDetail?: (machine: PublicMachine) => ReactNode;
}

const availabilityText = (m: PublicMachine) =>
  m.available
    ? "Razpoložljiv"
    : m.serviceUntil
      ? `V servisu do ${formatDateTime(m.serviceUntil)}`
      : "V servisu";

export default function PublicMachineList({ machines, selectedId, onSelect, renderDetail }: Props) {
  return (
    <ul aria-label="Seznam avtomatov" style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {machines.map((m) => {
        const selected = m.id === selectedId;
        return (
          <li key={m.id} style={{ marginBottom: 8 }}>
            <button
              type="button"
              className={selected ? undefined : "ghost"}
              aria-pressed={selected}
              aria-current={selected ? "true" : undefined}
              onClick={() => onSelect(m.id)}
              style={{
                width: "100%",
                textAlign: "left",
                ...(selected
                  ? { borderColor: "var(--primary, #1d4ed8)", borderWidth: 2, fontWeight: 600 }
                  : {}),
              }}
            >
              <strong>{m.name}</strong>
              <br />
              {m.address}
              <br />
              {availabilityText(m)}
            </button>
            {selected && renderDetail?.(m)}
          </li>
        );
      })}
    </ul>
  );
}
