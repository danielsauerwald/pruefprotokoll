"use client";

import { useEffect, useMemo, useRef, useState, type Dispatch } from "react";
import { analyzeItem } from "@/lib/analysis";
import { canvasToBlob, loadImageFile, scaleCanvas } from "@/lib/image/load";
import {
  deriveItem,
  printableItems,
  type ProtocolAction,
} from "@/lib/protocol";
import { protocolIdFromQr, readQr } from "@/lib/qr";
import { loadHistory } from "@/lib/storage";
import { isUnrecognized } from "@/lib/tolerance/parse";
import type { InspectionProtocol } from "@/lib/types";
import type { ActualRowQuery, ActualsResult } from "@/lib/vision/actuals";
import { Dialog } from "./Dialog";
import { STATUS_LABEL, STATUS_STYLE, ToleranceBar } from "./ToleranceBar";

interface Props {
  protocol: InspectionProtocol;
  dispatch: Dispatch<ProtocolAction>;
  /** Liest die Istwerte (KI). Wirft bei fehlendem Schlüssel/Verbindung. */
  readActuals: (
    image: Blob,
    rows: ActualRowQuery[],
    signal: AbortSignal,
  ) => Promise<ActualsResult>;
  onClose: () => void;
  onApplied: () => void;
}

interface Row {
  id: string;
  pos: number;
  feature: string;
  summary: string;
  value: string;
  confidence: "high" | "medium" | "low";
  confirmed: boolean;
  previous: string;
}

type Phase = "pick" | "reading" | "review" | "error";

/** Foto des ausgefüllten Protokolls einlesen: nur Istwerte, jeder Wert wird vom Prüfer bestätigt. */
export function ScanDialog({
  protocol,
  dispatch,
  readActuals,
  onClose,
  onApplied,
}: Props) {
  const [phase, setPhase] = useState<Phase>("pick");
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [target, setTarget] = useState(protocol);
  const [rows, setRows] = useState<Row[]>([]);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Beim Schließen laufende Anfrage abbrechen; Foto-URL wieder freigeben
  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(
    () => () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    },
    [photoUrl],
  );

  const fail = (msg: string) => {
    setMessage(msg);
    setPhase("error");
  };

  async function handleFile(file: File) {
    setPhase("reading");
    setNotice("");
    try {
      const canvas = await loadImageFile(file, 3600);
      // QR-Code prüfen: gehört das Foto zu diesem Protokoll?
      let proto = protocol;
      const qrId = protocolIdFromQr(await readQr(canvas).catch(() => null));
      if (qrId && qrId !== protocol.id) {
        const other = loadHistory().find((p) => p.id === qrId);
        if (!other)
          return fail(
            "Dieses Blatt gehört zu einem anderen Protokoll, das auf diesem Gerät nicht gespeichert ist.",
          );
        proto = other;
        setNotice(
          `Das Foto gehört zum Protokoll „${other.header.drawingTitle || other.header.drawingNumber || "ohne Titel"}“ – es wurde dieses verwendet.`,
        );
      } else if (!qrId) {
        setNotice(
          "QR-Code nicht erkannt – die Werte werden dem geöffneten Protokoll zugeordnet. Bitte genau prüfen.",
        );
      }
      setTarget(proto);
      const items = printableItems(proto);
      if (items.length === 0) return fail("Das Protokoll hat keine Merkmale.");
      const query: ActualRowQuery[] = items.map((item, i) => ({
        pos: i + 1,
        feature: item.feature,
        tolerance: item.tolerance,
      }));

      const send = scaleCanvas(canvas, 2600);
      const blob = await canvasToBlob(send, "image/jpeg", 0.88);
      setPhotoUrl(URL.createObjectURL(blob));
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const result = await readActuals(blob, query, ctrl.signal);
      const by = new Map(result.readings.map((r) => [r.pos, r]));
      setRows(
        items.map((item, i) => {
          const r = by.get(i + 1);
          const d = deriveItem(item, proto.header).resolved;
          return {
            id: item.id,
            pos: i + 1,
            feature: item.feature,
            summary: d.summary,
            value: r?.value ?? "",
            confidence: r?.confidence ?? "low",
            confirmed: false,
            previous: item.actual,
          };
        }),
      );
      setPhase("review");
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      fail((e as Error).message || "Das Foto konnte nicht gelesen werden.");
    }
  }

  const evaluated = useMemo(
    () =>
      rows.map((row) => {
        const item = target.items.find((i) => i.id === row.id)!;
        const value = isUnrecognized(row.value) ? "" : row.value;
        return {
          row,
          a: analyzeItem({ ...item, actual: value }, target.header, row.pos),
        };
      }),
    [rows, target],
  );

  const needs = rows.filter((r) => r.value.trim() !== "");
  const blocked = needs.some((r) => isUnrecognized(r.value));
  const allConfirmed =
    needs.length > 0 && needs.every((r) => r.confirmed) && !blocked;

  const update = (id: string, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const confirmSafe = () =>
    setRows((rs) =>
      rs.map((r) => {
        const ev = evaluated.find((e) => e.row.id === r.id);
        const safe =
          r.value.trim() !== "" &&
          !isUnrecognized(r.value) &&
          r.confidence === "high" &&
          ev &&
          (ev.a.status === "ok" || ev.a.status === "warn");
        return safe ? { ...r, confirmed: true } : r;
      }),
    );

  const apply = () => {
    if (target.id !== protocol.id)
      dispatch({ type: "replace", protocol: target });
    for (const r of needs)
      dispatch({
        type: "updateItem",
        id: r.id,
        patch: { actual: r.value.trim() },
      });
    onApplied();
  };

  const openCount = rows.filter((r) => r.value.trim() === "").length;
  const unconfirmed = needs.filter((r) => !r.confirmed).length;

  return (
    <Dialog
      open
      onClose={onClose}
      title="Ausgefülltes Protokoll einlesen"
      wide
      footer={
        phase === "review" ? (
          <>
            <button
              type="button"
              className="btn"
              onClick={() => setPhase("pick")}
            >
              Anderes Foto
            </button>
            <button type="button" className="btn" onClick={confirmSafe}>
              Sichere Werte bestätigen
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!allConfirmed}
              onClick={apply}
            >
              {allConfirmed
                ? "Werte übernehmen"
                : blocked
                  ? "Unleserliche Werte klären"
                  : `Noch ${unconfirmed} zu bestätigen`}
            </button>
          </>
        ) : (
          <button type="button" className="btn" onClick={onClose}>
            Abbrechen
          </button>
        )
      }
    >
      <input
        ref={camRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void handleFile(f);
        }}
      />
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void handleFile(f);
        }}
      />

      {phase === "pick" && (
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary min-h-12 px-5"
              onClick={() => camRef.current?.click()}
            >
              📷 Foto aufnehmen
            </button>
            <button
              type="button"
              className="btn min-h-12 px-5"
              onClick={() => fileRef.current?.click()}
            >
              Bild wählen
            </button>
          </div>
          <ul className="list-disc space-y-1 pl-5 text-slate-600">
            <li>
              Blatt flach hinlegen, ganz im Bild, gut ausgeleuchtet, ohne
              Schatten.
            </li>
            <li>
              Der QR-Code oben rechts muss mit aufs Bild – er ordnet das Blatt
              dem Protokoll zu.
            </li>
            <li>
              Gelesen werden nur die handschriftlichen Istwerte. Du bestätigst
              jeden Wert, bevor er übernommen wird.
            </li>
          </ul>
        </div>
      )}

      {phase === "reading" && (
        <p className="py-8 text-center text-slate-600">
          Istwerte werden gelesen … (einige Sekunden)
        </p>
      )}

      {phase === "error" && (
        <div className="space-y-3">
          <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
            {message}
          </p>
          <button
            type="button"
            className="btn"
            onClick={() => setPhase("pick")}
          >
            Erneut versuchen
          </button>
        </div>
      )}

      {phase === "review" && (
        <div className="space-y-3 text-sm">
          {notice && (
            <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
              {notice}
            </p>
          )}
          <p className="text-slate-600">
            Vergleiche die gelesenen Werte mit dem Blatt und bestätige jede
            Zeile mit ✓. Orange = unsicher gelesen, rot = außerhalb der
            Toleranz.
            {openCount > 0 &&
              ` ${openCount} Zeile${openCount > 1 ? "n" : ""} ohne Eintrag.`}
          </p>
          {photoUrl && (
            <details>
              <summary className="cursor-pointer font-semibold">
                Foto ansehen
              </summary>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photoUrl}
                alt="Foto des Protokolls"
                className="mt-2 max-h-[60dvh] w-full rounded border border-slate-300 object-contain"
              />
            </details>
          )}
          <ul className="divide-y divide-slate-200">
            {evaluated.map(({ row, a }) => {
              const empty = row.value.trim() === "";
              const unsure =
                !empty &&
                (row.confidence !== "high" || isUnrecognized(row.value));
              return (
                <li
                  key={row.id}
                  className={`grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 py-2 ${empty ? "opacity-60" : ""}`}
                >
                  <span className="font-mono font-bold text-slate-600">
                    {row.pos}
                  </span>
                  <span className="min-w-0">
                    <span className="font-mono font-semibold">
                      {row.feature || "–"}
                    </span>{" "}
                    <span className="text-xs text-slate-500">
                      {row.summary}
                    </span>
                  </span>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-xs font-bold ${STATUS_STYLE[a.status]}`}
                  >
                    {empty ? "leer" : STATUS_LABEL[a.status]}
                  </span>
                  <span />
                  <span className="flex items-center gap-2">
                    <input
                      className={`input w-32 font-mono ${unsure ? "border-orange-400 bg-orange-50" : ""} ${a.status === "nok" ? "border-red-400 bg-red-50" : ""}`}
                      value={row.value}
                      inputMode="decimal"
                      placeholder="–"
                      aria-label={`Gelesener Istwert Pos. ${row.pos}`}
                      onChange={(e) =>
                        update(row.id, {
                          value: e.target.value,
                          confirmed: false,
                          confidence: "high",
                        })
                      }
                    />
                    {unsure && (
                      <span className="text-xs text-orange-700">
                        {isUnrecognized(row.value)
                          ? "nicht lesbar – bitte eintragen oder leeren"
                          : "unsicher gelesen"}
                      </span>
                    )}
                    {!empty && row.previous && row.previous !== row.value && (
                      <span className="text-xs text-slate-500">
                        bisher: {row.previous}
                      </span>
                    )}
                  </span>
                  {empty ? (
                    <span />
                  ) : (
                    <button
                      type="button"
                      disabled={isUnrecognized(row.value)}
                      className={`btn min-h-10 w-12 px-0 ${row.confirmed ? "border-green-600 bg-green-600 text-white" : ""}`}
                      aria-pressed={row.confirmed}
                      aria-label={`Pos. ${row.pos} bestätigen`}
                      onClick={() =>
                        update(row.id, { confirmed: !row.confirmed })
                      }
                    >
                      ✓
                    </button>
                  )}
                  {a.fraction !== null && !empty && (
                    <span className="col-span-3 pl-8">
                      <ToleranceBar a={a} />
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Dialog>
  );
}
