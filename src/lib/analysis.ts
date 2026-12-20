/** Auswertung der eingetragenen Istwerte: Status, Lage in der Toleranz (für Balken und Übersicht). */

import { parseActual } from "./conformity";
import { deriveItem, printableItems } from "./protocol";
import type {
  InspectionItem,
  InspectionProtocol,
  ProtocolHeader,
} from "./types";

export type ItemStatus = "ok" | "warn" | "nok" | "open" | "unrated";

export interface ItemAnalysis {
  item: InspectionItem;
  pos: number;
  status: ItemStatus;
  value: number | null;
  lower: number | null;
  upper: number | null;
  /** Lage in der Toleranz: 0 = untere Grenze, 1 = obere Grenze (außerhalb < 0 bzw. > 1). */
  fraction: number | null;
}

/** „Nah an der Grenze“: innerhalb dieses Anteils der Toleranzbreite von einer Grenze. */
export const WARN_BAND = 0.1;

export function analyzeItem(
  item: InspectionItem,
  header: ProtocolHeader,
  pos: number,
): ItemAnalysis {
  const r = deriveItem(item, header).resolved;
  const text = item.actual.trim();
  const base = {
    item,
    pos,
    lower: r.lower,
    upper: r.upper,
    value: null as number | null,
    fraction: null as number | null,
  };
  if (!text) return { ...base, status: "open" };
  const t = text.toLowerCase().replace(/\s+/g, "");
  if (/^(n\.?i\.?o\.?|nio|nok|ausschuss|schlecht|x)$/.test(t))
    return { ...base, status: "nok" };
  if (/^(i\.?o\.?|io|ok|gut|✓|✔)$/.test(t)) return { ...base, status: "ok" };
  if (r.lower === null && r.upper === null)
    return { ...base, status: "unrated" };
  const v = parseActual(text, r.unit);
  if (v === null) return { ...base, status: "unrated" };
  const eps = 1e-9;
  const out =
    (r.lower !== null && v < r.lower - eps) ||
    (r.upper !== null && v > r.upper + eps);
  let fraction: number | null = null;
  let warn = false;
  if (r.lower !== null && r.upper !== null && r.upper > r.lower) {
    fraction = (v - r.lower) / (r.upper - r.lower);
    warn = fraction < WARN_BAND || fraction > 1 - WARN_BAND;
  } else if (r.upper !== null && r.lower === null) {
    // nur Höchstwert: Balken von 0 bis Grenze
    fraction = r.upper > 0 ? v / r.upper : null;
    warn = fraction !== null && fraction > 1 - WARN_BAND;
  }
  return {
    ...base,
    value: v,
    fraction,
    status: out ? "nok" : warn ? "warn" : "ok",
  };
}

export interface ProtocolAnalysis {
  items: ItemAnalysis[];
  counts: Record<ItemStatus, number>;
}

/** Wie im Ausdruck: gelöschte und leere Zeilen zählen nicht; Positionsnummern wie gedruckt. */
export function analyzeProtocol(p: InspectionProtocol): ProtocolAnalysis {
  const items = printableItems(p).map((item, i) =>
    analyzeItem(item, p.header, i + 1),
  );
  const counts: Record<ItemStatus, number> = {
    ok: 0,
    warn: 0,
    nok: 0,
    open: 0,
    unrated: 0,
  };
  for (const a of items) counts[a.status]++;
  return { items, counts };
}
