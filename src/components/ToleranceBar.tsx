import type { ItemAnalysis, ItemStatus } from "@/lib/analysis";

export const STATUS_LABEL: Record<ItemStatus, string> = {
  ok: "i.O.",
  warn: "grenznah",
  nok: "n.i.O.",
  open: "offen",
  unrated: "nicht bewertbar",
};

export const STATUS_STYLE: Record<ItemStatus, string> = {
  ok: "bg-green-100 text-green-800 border-green-300",
  warn: "bg-amber-100 text-amber-900 border-amber-300",
  nok: "bg-red-100 text-red-800 border-red-300",
  open: "bg-slate-100 text-slate-600 border-slate-300",
  unrated: "bg-slate-100 text-slate-600 border-slate-300",
};

const MARKER: Record<ItemStatus, string> = {
  ok: "bg-green-600",
  warn: "bg-amber-500",
  nok: "bg-red-600",
  open: "bg-slate-400",
  unrated: "bg-slate-400",
};

const MIN = -0.3;
const MAX = 1.3;
const pct = (f: number) =>
  ((Math.min(MAX, Math.max(MIN, f)) - MIN) / (MAX - MIN)) * 100;

/** Toleranzbalken: links untere, rechts obere Grenze; Punkt = Istwert. Außerhalb = rot. */
export function ToleranceBar({
  a,
}: {
  a: Pick<ItemAnalysis, "fraction" | "status">;
}) {
  if (a.fraction === null) return null;
  const z = (from: number, to: number, cls: string) => (
    <div
      className={`absolute inset-y-0 ${cls}`}
      style={{ left: `${pct(from)}%`, width: `${pct(to) - pct(from)}%` }}
    />
  );
  return (
    <div
      className="relative h-3 w-full overflow-hidden rounded-full border border-slate-300 bg-white"
      role="img"
      aria-label={`Lage in der Toleranz: ${Math.round(a.fraction * 100)} %`}
    >
      {z(MIN, 0, "bg-red-200")}
      {z(0, 0.1, "bg-amber-200")}
      {z(0.1, 0.9, "bg-green-200")}
      {z(0.9, 1, "bg-amber-200")}
      {z(1, MAX, "bg-red-200")}
      <div
        className="absolute inset-y-0 w-px bg-slate-500"
        style={{ left: `${pct(0.5)}%` }}
      />
      <div
        className={`absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow ${MARKER[a.status]}`}
        style={{ left: `${pct(a.fraction)}%` }}
      />
    </div>
  );
}
