"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { download, fileBaseName, toCsv, toJson } from "@/lib/export";
import {
  activeItems,
  createItem,
  deriveItem,
  removedItems,
  type ProtocolAction,
} from "@/lib/protocol";
import type {
  Instrument,
  InspectionItem,
  InspectionProtocol,
} from "@/lib/types";
import { DeletedPanel } from "./DeletedPanel";
import { Dialog } from "./Dialog";
import { PrintPreview } from "./PrintPreview";
import { ResultDialog } from "./ResultDialog";
import { ScanDialog } from "./ScanDialog";
import type { ActualRowQuery, ActualsResult } from "@/lib/vision/actuals";
import { ItemRow, type ItemRowHandlers } from "./ItemRow";
import { PrintProtocol, type PrintOptions } from "./PrintProtocol";
import { ProtocolHeaderForm } from "./ProtocolHeaderForm";
import type { ToastData } from "./Toast";

interface Props {
  protocol: InspectionProtocol;
  dispatch: (a: ProtocolAction) => void;
  instruments: Instrument[];
  drawingUrl?: string;
  onAddInstrument: (itemId: string) => void;
  onToast: (t: Omit<ToastData, "id">) => void;
  onReadActuals: (
    image: Blob,
    rows: ActualRowQuery[],
    signal: AbortSignal,
  ) => Promise<ActualsResult>;
}

/** Schritt 4: Prüfprotokoll bearbeiten, löschen/wiederherstellen, drucken, exportieren. */
export function ProtocolView({
  protocol,
  dispatch,
  instruments,
  drawingUrl,
  onAddInstrument,
  onToast,
  onReadActuals,
}: Props) {
  const [tab, setTab] = useState<"items" | "deleted">("items");
  const [onlyUnrecognized, setOnlyUnrecognized] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [imageOpen, setImageOpen] = useState(false);
  const [printOptions, setPrintOptions] = useState<PrintOptions>({
    orientation: "portrait",
    attachDrawing: false,
    includeActuals: true,
    showThumbnail: false,
    compact: false,
    scale: 1,
    fit: false,
  });
  const [fitResult, setFitResult] = useState({ scale: 1, ok: true });
  const onFit = useCallback(
    (scale: number, ok: boolean) =>
      setFitResult((r) =>
        r.scale === scale && r.ok === ok ? r : { scale, ok },
      ),
    [],
  );
  // Wirksame Optionen: „Auf 1 Seite anpassen“ schaltet kompakt ein und wählt die Verkleinerung selbst
  const effOptions: PrintOptions = printOptions.fit
    ? { ...printOptions, compact: true, scale: fitResult.scale }
    : printOptions;

  // PDF-Code im Hintergrund vorladen, damit „Als PDF teilen“ auch ohne Netz sofort geht
  useEffect(() => {
    const t = setTimeout(
      () => void import("@/lib/pdf").then((m) => m.warmPdf()).catch(() => {}),
      1500,
    );
    return () => clearTimeout(t);
  }, []);

  const sharePdfFile = async () => {
    setPdfBusy(true);
    try {
      const { buildPdf, sharePdf, pdfFileName } = await import("@/lib/pdf");
      const blob = await buildPdf(
        protocol,
        instruments,
        printOptions.fit ? { ...printOptions, compact: true } : printOptions,
        drawingUrl,
      );
      const result = await sharePdf(
        blob,
        pdfFileName(protocol),
        "Prüfprotokoll",
      );
      if (result === "downloaded")
        onToast({
          message: "PDF gespeichert (Ordner „Downloads“).",
          tone: "info",
        });
      if (result !== "cancelled") setPrintOpen(false);
    } catch (e) {
      onToast({
        message: `PDF konnte nicht erstellt werden: ${(e as Error).message}`,
        tone: "error",
      });
    } finally {
      setPdfBusy(false);
    }
  };

  const active = activeItems(protocol);
  const removed = removedItems(protocol);
  const header = protocol.header;

  const derived = useMemo(
    () => new Map(active.map((i) => [i.id, deriveItem(i, header)])),
    [active, header],
  );
  const unrecognizedIds = active
    .filter((i) => derived.get(i.id)?.unrecognized)
    .map((i) => i.id);
  const generalIds = active
    .filter((i) => derived.get(i.id)?.resolved.source === "general")
    .map((i) => i.id);
  const hiddenGeneral = removed
    .filter((i) => i.removed?.reason === "general_tolerance")
    .map((i) => i.id);
  const visible = onlyUnrecognized
    ? active.filter((i) => unrecognizedIds.includes(i.id))
    : active;

  const positions = useMemo(
    () => new Map(active.map((i, idx) => [i.id, idx + 1])),
    [active],
  );

  const handlers: ItemRowHandlers = useMemo(
    () => ({
      onPatch: (id, patch) => dispatch({ type: "updateItem", id, patch }),
      onFeature: (id, value) => dispatch({ type: "setFeature", id, value }),
      onInstrument: (id, instrumentId) =>
        dispatch({ type: "setInstrument", id, instrumentId }),
      onResetInstrument: (id) => dispatch({ type: "resetInstrument", id }),
      onAddInstrument,
      onDelete: () => {},
      onMove: (id, delta) => dispatch({ type: "moveItem", id, delta }),
      onEnterNext: (pos) => {
        const next = document.querySelector<HTMLInputElement>(
          `[data-actual="${pos + 1}"]`,
        );
        if (next) {
          next.focus();
          next.select();
        } else (document.activeElement as HTMLElement | null)?.blur();
      },
    }),
    [dispatch, onAddInstrument],
  );

  const onDelete = useCallback(
    (id: string) => {
      const item = protocol.items.find((i) => i.id === id);
      const pos = positions.get(id);
      dispatch({ type: "removeItem", id });
      onToast({
        message: `Pos. ${pos} „${item?.feature || "leer"}“ gelöscht`,
        actionLabel: "Rückgängig",
        onAction: () => dispatch({ type: "restoreItem", id }),
      });
    },
    [dispatch, onToast, positions, protocol.items],
  );
  const rowHandlers = useMemo(
    () => ({ ...handlers, onDelete }),
    [handlers, onDelete],
  );

  const addItem = () => {
    const item: InspectionItem = createItem({
      view: active.at(-1)?.view ?? "",
    });
    dispatch({ type: "addItem", item });
    setTab("items");
    setOnlyUnrecognized(false);
    setTimeout(() => {
      const el = document.getElementById(`f-${item.id}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus();
    }, 50);
  };

  const autoSort = () => {
    const before = protocol.items.map((i) => i.id);
    dispatch({ type: "sortItems" });
    onToast({
      message:
        "Sortiert: genaue Maße oben, Winkel, Oberfläche, Form/Lage unten",
      actionLabel: "Rückgängig",
      onAction: () => dispatch({ type: "setOrder", ids: before }),
    });
  };

  const hideGeneral = () => {
    dispatch({
      type: "removeMany",
      ids: generalIds,
      reason: "general_tolerance",
    });
    onToast({
      message: `${generalIds.length} Maße mit Allgemeintoleranz ausgeblendet`,
      actionLabel: "Rückgängig",
      onAction: () => dispatch({ type: "restoreMany", ids: generalIds }),
    });
  };

  const exportCsv = () =>
    download(
      `${fileBaseName(protocol)}.csv`,
      toCsv(protocol, instruments),
      "text/csv;charset=utf-8",
    );
  const exportJson = () =>
    download(
      `${fileBaseName(protocol)}.json`,
      toJson(protocol),
      "application/json",
    );

  const isDemo = protocol.analysis?.provider === "demo";

  return (
    <>
      <div className="mx-auto max-w-7xl px-2 pt-3 pb-24 sm:px-3 print:hidden">
        {isDemo && (
          <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <b>Demo-Modus:</b> Beispieldaten zur Musterzeichnung – nicht aus
            Ihrem Foto gelesen. Für echte Auswertung einen Gemini-API-Schlüssel
            unter <b>Einstellungen</b> eintragen.
          </div>
        )}
        {!isDemo &&
          (!!protocol.analysis?.notes?.length ||
            unrecognizedIds.length > 0) && (
            <div className="mb-3 rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-sm text-orange-900">
              <b>Bitte prüfen:</b>{" "}
              {[
                unrecognizedIds.length > 0
                  ? `${unrecognizedIds.length} Merkmal${unrecognizedIds.length > 1 ? "e" : ""} nicht erkannt (orange markiert)`
                  : "",
                ...(protocol.analysis?.notes ?? []),
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
          )}

        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2.5">
          <span className="text-2xl" aria-hidden>
            📷
          </span>
          <div className="min-w-0 flex-1 basis-48 text-sm text-sky-950">
            <div className="font-bold">Protokoll ausgefüllt?</div>
            <div className="text-sky-900">
              Foto machen – die Istwerte werden gelesen und gleich bewertet.
            </div>
          </div>
          <div className="flex w-full gap-2 sm:w-auto">
            <button
              type="button"
              className="btn btn-primary min-h-11 flex-1 sm:flex-none"
              onClick={() => setScanOpen(true)}
            >
              Istwerte einlesen
            </button>
            {active.some((i) => i.actual.trim()) && (
              <button
                type="button"
                className="btn min-h-11 flex-1 sm:flex-none"
                onClick={() => setResultOpen(true)}
              >
                📊 Auswertung
              </button>
            )}
          </div>
        </div>

        <ProtocolHeaderForm
          header={header}
          thumbnail={protocol.thumbnail}
          onChange={(field, value) =>
            dispatch({ type: "setHeader", field, value })
          }
          onShowImage={() => setImageOpen(true)}
        />

        {/* Werkzeugleiste */}
        <div className="z-20 -mx-2 mt-3 md:sticky md:top-[52px] border-y border-slate-300 bg-slate-100/95 px-2 py-2 backdrop-blur sm:mx-0 sm:rounded-t-xl sm:border sm:px-3">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex rounded-lg border border-slate-300 bg-white p-0.5"
              role="tablist"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === "items"}
                className={`rounded-md px-3 py-1.5 text-sm font-semibold ${tab === "items" ? "bg-ink text-white" : "text-slate-700"}`}
                onClick={() => setTab("items")}
              >
                Prüfmerkmale ({active.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "deleted"}
                className={`rounded-md px-3 py-1.5 text-sm font-semibold ${tab === "deleted" ? "bg-ink text-white" : "text-slate-700"}`}
                onClick={() => setTab("deleted")}
              >
                Gelöscht ({removed.length})
              </button>
            </div>

            {tab === "items" && (
              <>
                {unrecognizedIds.length > 0 && (
                  <button
                    type="button"
                    className={`chip ${onlyUnrecognized ? "chip-active" : "border-orange-300 bg-orange-50 text-orange-800"}`}
                    onClick={() => setOnlyUnrecognized((v) => !v)}
                  >
                    {onlyUnrecognized
                      ? "Alle zeigen"
                      : `Nur „Nicht erkannt“ (${unrecognizedIds.length})`}
                  </button>
                )}
                {generalIds.length > 0 ? (
                  <button
                    type="button"
                    className="chip"
                    onClick={hideGeneral}
                    title="Maße ohne eigene Toleranz in „Gelöscht“ verschieben"
                  >
                    <span className="sm:hidden">Allg.-Tol. ausblenden</span>
                    <span className="hidden sm:inline">
                      Allgemeintoleranzen ausblenden
                    </span>{" "}
                    ({generalIds.length})
                  </button>
                ) : (
                  hiddenGeneral.length > 0 && (
                    <button
                      type="button"
                      className="chip"
                      onClick={() =>
                        dispatch({ type: "restoreMany", ids: hiddenGeneral })
                      }
                    >
                      Allgemeintoleranzen einblenden ({hiddenGeneral.length})
                    </button>
                  )
                )}
              </>
            )}

            <div className="ml-auto flex flex-wrap gap-2">
              <button
                type="button"
                className="btn"
                onClick={autoSort}
                title="Genaue Maße (Messschieber, Bügelmessschraube, Lehrdorn, Lehrring) oben; Winkel, Oberfläche, Form und Lage unten"
              >
                ⇅ Sortieren
              </button>
              <button type="button" className="btn" onClick={addItem}>
                ＋ Maß hinzufügen
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setPrintOpen(true)}
              >
                🖨 Drucken
              </button>
              <details className="relative">
                <summary className="btn list-none">Export ▾</summary>
                <div className="absolute left-0 z-30 sm:right-0 sm:left-auto mt-1 flex w-48 flex-col rounded-lg border border-slate-300 bg-white p-1 shadow-lg">
                  <button
                    type="button"
                    className="rounded px-3 py-2 text-left text-sm hover:bg-slate-100"
                    onClick={exportCsv}
                  >
                    CSV (Excel)
                  </button>
                  <button
                    type="button"
                    className="rounded px-3 py-2 text-left text-sm hover:bg-slate-100"
                    onClick={exportJson}
                  >
                    JSON (vollständig)
                  </button>
                </div>
              </details>
            </div>
          </div>
        </div>

        {tab === "items" ? (
          <section className="overflow-hidden border-x border-b border-slate-300 bg-slate-200 sm:rounded-b-xl md:bg-white">
            <div className="item-grid hidden border-b border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold tracking-wide text-slate-500 uppercase md:grid">
              <div className="ga-pos text-center">Pos</div>
              <div className="ga-feat">Art · Merkmal / Nennmaß · Toleranz</div>
              <div className="ga-inst">Messmittel</div>
              <div className="ga-val">Istwert</div>
              <div className="ga-act" />
            </div>
            {visible.length === 0 &&
            !protocol.items.some((i) => i.removed?.reason === "manual") ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Keine Prüfmerkmale. Mit „＋ Maß hinzufügen“ eine Zeile anlegen.
              </div>
            ) : (
              protocol.items.map((item) => {
                if (item.removed?.reason === "manual" && !onlyUnrecognized) {
                  // Gelöscht: als schmale Zeile eingeklappt, nicht im Ausdruck, per Klick wiederherstellbar
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        dispatch({ type: "restoreItem", id: item.id })
                      }
                      className="mx-2 my-2 flex w-[calc(100%-1rem)] items-center justify-between gap-2 rounded-lg border-2 border-dashed border-slate-400 bg-slate-100 px-3 py-2 text-left text-sm text-slate-600 hover:bg-white md:mx-0 md:my-0 md:w-full md:rounded-none md:border-0 md:border-b md:border-dashed"
                    >
                      <span className="min-w-0 truncate line-through">
                        Gelöscht: {item.feature || "leer"}
                      </span>
                      <span className="shrink-0 rounded-md bg-white px-2 py-1 text-xs font-semibold text-slate-800 shadow-xs">
                        ↺ Wiederherstellen
                      </span>
                    </button>
                  );
                }
                if (!visible.includes(item)) return null;
                const pos = positions.get(item.id)!;
                return (
                  <ItemRow
                    key={item.id}
                    item={item}
                    pos={pos}
                    header={header}
                    instruments={instruments}
                    isFirst={pos === 1}
                    isLast={pos === active.length}
                    {...rowHandlers}
                  />
                );
              })
            )}
            <div className="p-3">
              <button
                type="button"
                className="btn w-full border-dashed"
                onClick={addItem}
              >
                ＋ Maß hinzufügen
              </button>
            </div>
          </section>
        ) : (
          <div className="mt-3">
            <DeletedPanel
              items={removed}
              onRestore={(ids) => dispatch({ type: "restoreMany", ids })}
              onPurge={(ids) => dispatch({ type: "purgeMany", ids })}
            />
          </div>
        )}
      </div>

      {scanOpen && (
        <ScanDialog
          protocol={protocol}
          dispatch={dispatch}
          readActuals={onReadActuals}
          onClose={() => setScanOpen(false)}
          onApplied={() => {
            setScanOpen(false);
            setResultOpen(true);
          }}
        />
      )}
      {resultOpen && (
        <ResultDialog
          protocol={protocol}
          onClose={() => setResultOpen(false)}
        />
      )}

      <PrintProtocol
        protocol={protocol}
        instruments={instruments}
        options={effOptions}
        drawingUrl={drawingUrl}
      />

      <Dialog
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title="Drucken / Vorschau"
        wide
        footer={
          <>
            <button
              type="button"
              className="btn"
              onClick={() => setPrintOpen(false)}
            >
              Abbrechen
            </button>
            <button
              type="button"
              className="btn"
              disabled={pdfBusy}
              onClick={sharePdfFile}
            >
              {pdfBusy ? "PDF wird erstellt …" : "📤 Als PDF teilen"}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setPrintOpen(false);
                setTimeout(() => window.print(), 150);
              }}
            >
              🖨 Jetzt drucken
            </button>
          </>
        }
      >
        <div className="grid gap-4 text-sm md:grid-cols-[18rem_minmax(0,1fr)]">
          <div className="space-y-4">
            <div>
              <div className="label">Format</div>
              <div className="flex gap-2">
                {(["portrait", "landscape"] as const).map((o) => (
                  <button
                    key={o}
                    type="button"
                    className={`chip min-h-10 px-4 ${printOptions.orientation === o ? "chip-active" : ""}`}
                    onClick={() =>
                      setPrintOptions((p) => ({ ...p, orientation: o }))
                    }
                  >
                    {o === "portrait" ? "A4 hoch" : "A4 quer"}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={printOptions.includeActuals}
                onChange={(e) =>
                  setPrintOptions((p) => ({
                    ...p,
                    includeActuals: e.target.checked,
                  }))
                }
              />
              Bereits eingetragene Istwerte mitdrucken (sonst leere Felder zum
              Ausfüllen)
            </label>
            <div className="space-y-2 rounded-lg border border-slate-300 p-2.5">
              <div className="label">Platz sparen</div>
              <button
                type="button"
                className={`chip min-h-10 px-4 ${printOptions.fit ? "chip-active" : ""}`}
                onClick={() => setPrintOptions((p) => ({ ...p, fit: !p.fit }))}
              >
                {printOptions.fit ? "✓ " : ""}Auf 1 Seite anpassen (automatisch)
              </button>
              {printOptions.fit && fitResult.ok && fitResult.scale < 0.65 && (
                <p className="text-orange-700">
                  Schrift wird sehr klein. Besser auf zwei Seiten drucken oder
                  Zeilen ausblenden.
                </p>
              )}
              {printOptions.fit && !fitResult.ok && (
                <p className="text-orange-700">
                  Passt auch stark verkleinert nicht auf eine Seite. Querformat
                  wählen oder Zeilen ausblenden.
                </p>
              )}
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={!!effOptions.compact}
                  disabled={printOptions.fit}
                  onChange={(e) =>
                    setPrintOptions((p) => ({
                      ...p,
                      compact: e.target.checked,
                    }))
                  }
                />
                Texte kürzen und Zeilen enger (Messmittel, Notizen)
              </label>
              <label className="block">
                Verkleinern:{" "}
                <b>{Math.round((effOptions.scale ?? 1) * 100)} %</b>
                {printOptions.fit && " (automatisch)"}
                <input
                  type="range"
                  min={55}
                  max={100}
                  step={5}
                  className="mt-1 block w-full"
                  disabled={printOptions.fit}
                  value={Math.round((effOptions.scale ?? 1) * 100)}
                  onChange={(e) =>
                    setPrintOptions((p) => ({
                      ...p,
                      scale: Number(e.target.value) / 100,
                    }))
                  }
                />
              </label>
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={!!printOptions.showThumbnail}
                disabled={!protocol.thumbnail}
                onChange={(e) =>
                  setPrintOptions((p) => ({
                    ...p,
                    showThumbnail: e.target.checked,
                  }))
                }
              />
              Kleine Zeichnungsansicht im Kopf (Standard: aus)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="h-5 w-5"
                checked={printOptions.attachDrawing}
                disabled={!drawingUrl && !protocol.thumbnail}
                onChange={(e) =>
                  setPrintOptions((p) => ({
                    ...p,
                    attachDrawing: e.target.checked,
                  }))
                }
              />
              Zeichnung als Anlage auf eigener Seite
            </label>
            <p className="rounded bg-slate-100 px-2.5 py-2 text-slate-600">
              <b>Am Handy:</b> „Jetzt drucken“ zeigt die Druckauswahl des Geräts
              (WLAN-Drucker per AirPrint bzw. Android-Druckdienst). „Als PDF
              teilen“ öffnet das Teilen-Menü, dort den Drucker oder die App des
              Druckerherstellers wählen (auch für Bluetooth-Drucker), oder das
              PDF per Mail/Messenger senden.
            </p>
            <p className="text-slate-500">
              {active.length} Prüfmerkmale. Gelöschte Zeilen werden nicht
              gedruckt. „Nicht erkannt“ erscheint als leeres Feld zum
              handschriftlichen Ausfüllen.
            </p>
          </div>
          <div className="max-h-[70dvh] overflow-auto rounded-lg bg-slate-200 p-2 order-first md:order-none">
            {printOpen && (
              <PrintPreview
                protocol={protocol}
                instruments={instruments}
                options={effOptions}
                drawingUrl={drawingUrl}
                onFit={onFit}
              />
            )}
          </div>
        </div>
      </Dialog>

      <Dialog
        open={imageOpen}
        onClose={() => setImageOpen(false)}
        title="Zeichnung"
        wide
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={drawingUrl || protocol.thumbnail}
          alt="Zeichnung"
          className="w-full"
        />
      </Dialog>
    </>
  );
}
