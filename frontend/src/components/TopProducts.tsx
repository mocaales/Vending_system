import { Trophy } from "lucide-react";
import { formatMoney } from "../format";

interface TopProduct {
  productId: string;
  productName: string;
  quantity: number;
  turnover: string;
}

interface Props {
  items: TopProduct[];
  currency: string;
}

const MEDAL_COLOR = ["#eab308", "#94a3b8", "#b45309"];

export default function TopProducts({ items, currency }: Props) {
  if (items.length === 0) return null;
  const max = Math.max(...items.map((i) => i.quantity), 1);
  return (
    <div className="top-products">
      {items.map((p, idx) => {
        const pct = Math.round((p.quantity / max) * 100);
        const color = MEDAL_COLOR[idx] ?? "var(--text-secondary)";
        return (
          <div className="top-product-row" key={p.productId}>
            <div className="top-product-rank" style={{ color }}>
              {idx < 3 ? <Trophy size={16} strokeWidth={2.5} /> : null}
              <span>{idx + 1}</span>
            </div>
            <div className="top-product-body">
              <div className="top-product-head">
                <strong>{p.productName}</strong>
                <span className="top-product-amount">
                  {p.quantity} kosov · {formatMoney(p.turnover, currency)}
                </span>
              </div>
              <div className="top-product-bar" aria-hidden>
                <div className="top-product-bar-fill" style={{ width: `${pct}%` }} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
