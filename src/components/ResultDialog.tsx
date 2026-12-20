"use client";

import { useMemo } from "react";
import { analyzeProtocol, type ItemStatus } from "@/lib/analysis";
import type { InspectionProtocol } from "@/lib/types";
import { Dialog } from "./Dialog";
import { STATUS_LABEL, STATUS_STYLE, ToleranceBar } from "./ToleranceBar";
import { deriveItem } from "@/lib/protocol";

interface Props {
  protocol: InspectionProtocol;
  onClose: () => void;
}

const ORDER: ItemStatus[] = ["nok", "warn", "ok", "open", "unrated"];

/** Auswertung der eingetragenen Istwerte: Übersicht, Toleranzbalken, Gesamtergebnis. */
export function ResultDialog({ protocol, onClose }: Props) {
  const res = useMemo(() => analyzeProtocol(protocol), [protocol]);
  const measured = res.items.length - res.counts.open;
  const verdict =
    res.counts.nok > 0
      ? "nok"
      : measured === 0
        ? "open"
        : res.counts.open > 0
          ? "open"
          : res.counts.warn > 0
            ? "warn"
            : "ok";
  const headline =
    verdict === "nok"
      ? `${res.counts.nok} Maß${res.counts.nok > 1 ? "e" : ""} außerhalb der Toleranz`
      : verdict === "open"
        ? measured === 0
          ? "Noch keine Istwerte eingetragen"
          : `${res.counts.open} Merkmal${res.counts.open > 1 ? "e" : ""} noch offen`
        : verdict === "warn"
          ? "Alle i.O., aber einzelne Maße grenznah"
          : "Alle Maße in Ordnung";
  const sorted = [...res.items].sort(
    (a, b) =>
      ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.pos - b.pos,
  );

  return (
    <Dialog
      open
      onClose={onClose}
      title="Auswertung"
      wide
      footer={
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Schließen
        </button>
      }
    >
      <div
        className={`mb-3 rounded-lg border px-3 py-2.5 text-base font-bold ${STATUS_STYLE[verdict]}`}
      >
        {headline}
      </div>
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        {(["ok", "warn", "nok", "open"] as ItemStatus[]).map((s) => (
          <span
            key={s}
            className={`rounded-full border px-3 py-1 font-semibold ${STATUS_STYLE[s]}`}
          >
            {res.counts[s]} {STATUS_LABEL[s]}
          </span>
        ))}
        {res.counts.unrated > 0 && (
          <span
            className={`rounded-full border px-3 py-1 ${STATUS_STYLE.unrated}`}
          >
            {res.counts.unrated} nicht bewertbar
          </span>
        )}
      </div>
      <p className="mb-2 text-xs text-slate-500">
        Balken: linke Kante = untere Grenze, rechte Kante = obere Grenze, Strich
        = Mitte. „Grenznah“ = innerhalb der äußeren 10 % der Toleranz.
      </p>
      <ul className="divide-y divide-slate-200">
        {sorted.map((a) => {
          const r = deriveItem(a.item, protocol.header).resolved;
          return (
            <li
              key={a.item.id}
              className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1 py-2 sm:grid-cols-[2.5rem_minmax(0,1fr)_minmax(8rem,1fr)_6rem]"
            >
              <span className="font-mono font-bold text-slate-600">
                {a.pos}
              </span>
              <span className="min-w-0">
                <span className="font-mono font-semibold">
                  {a.item.feature || "–"}
                </span>{" "}
                <span className="text-xs text-slate-500">{r.summary}</span>
              </span>
              <span className="col-span-2 sm:col-span-1">
                <ToleranceBar a={a} />
                {a.item.actual && (
                  <span className="mt-0.5 block font-mono text-xs text-slate-700">
                    Ist: {a.item.actual}
                  </span>
                )}
              </span>
              <span
                className={`col-span-2 w-fit rounded-md border px-2 py-0.5 text-center text-xs font-bold sm:col-span-1 sm:w-full ${STATUS_STYLE[a.status]}`}
              >
                {STATUS_LABEL[a.status]}
              </span>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
