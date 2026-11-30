import { useState } from "react";

export interface SlotRow {
  slotCode: string;
  label: string;
}

const SLOT_CODE = /^[A-Za-z0-9_-]{1,8}$/;
const LETTERS = "ABCDEFGHIJ";

// Returns the first validation error as a Slovenian message, or null when valid.
export function validateSlots(rows: SlotRow[]): string | null {
  if (rows.length < 1 || rows.length > 100) return "Avtomat mora imeti od 1 do 100 predalov.";
  const seen = new Set<string>();
  for (const { slotCode } of rows) {
    if (!SLOT_CODE.test(slotCode)) return "Oznaka predala ima 1–8 znakov: črke, številke, - ali _.";
    const key = slotCode.toLowerCase();
    if (seen.has(key)) return `Oznaka predala ${slotCode} se ponovi.`;
    seen.add(key);
  }
  return null;
}

const clamp = (v: string) => Math.min(10, Math.max(1, Number(v) || 1));

export default function SlotEditor({
  value,
  onChange,
}: {
  value: SlotRow[];
  onChange: (rows: SlotRow[]) => void;
}) {
  const [grid, setGrid] = useState({ rows: "2", cols: "3" });
  const error = validateSlots(value);

  const makeGrid = () => {
    const r = clamp(grid.rows);
    const c = clamp(grid.cols);
    const rows: SlotRow[] = [];
    for (let i = 0; i < r; i++)
      for (let j = 1; j <= c; j++) rows.push({ slotCode: `${LETTERS[i]}${j}`, label: "" });
    onChange(rows);
  };
  const update = (i: number, patch: Partial<SlotRow>) =>
    onChange(value.map((row, k) => (k === i ? { ...row, ...patch } : row)));

  return (
    <fieldset style={{ border: "1px solid var(--border)", borderRadius: 8, padding: 12 }}>
      <legend>Predali</legend>
      <div className="flex-row" style={{ alignItems: "flex-end", marginBottom: 12 }}>
        <div className="form-group" style={{ margin: 0 }}>
          <label htmlFor="grid-rows">Vrst</label>
          <input
            id="grid-rows"
            type="number"
            min={1}
            max={10}
            value={grid.rows}
            onChange={(e) => setGrid({ ...grid, rows: e.target.value })}
            style={{ width: 80 }}
          />
        </div>
        <div className="form-group" style={{ margin: 0 }}>
          <label htmlFor="grid-cols">Stolpcev</label>
          <input
            id="grid-cols"
            type="number"
            min={1}
            max={10}
            value={grid.cols}
            onChange={(e) => setGrid({ ...grid, cols: e.target.value })}
            style={{ width: 80 }}
          />
        </div>
        <button type="button" onClick={makeGrid}>
          Ustvari mrežo
        </button>
      </div>
      {value.map((row, i) => (
        <div key={i} className="flex-row" style={{ marginBottom: 8 }}>
          <input
            aria-label="Oznaka predala"
            value={row.slotCode}
            maxLength={8}
            onChange={(e) => update(i, { slotCode: e.target.value })}
            style={{ width: 110 }}
          />
          <input
            aria-label="Opis (neobvezno)"
            value={row.label}
            maxLength={40}
            placeholder="Opis (neobvezno)"
            onChange={(e) => update(i, { label: e.target.value })}
          />
          <button
            type="button"
            className="ghost"
            onClick={() => onChange(value.filter((_, k) => k !== i))}
          >
            Odstrani
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...value, { slotCode: "", label: "" }])}>
        + Predal
      </button>
      {error && (
        <p role="alert" className="alert alert-error" style={{ marginTop: 8 }}>
          {error}
        </p>
      )}
    </fieldset>
  );
}
