"use client";

import { useEffect, useRef, useState } from "react";
import { PrintProtocol, type PrintOptions } from "./PrintProtocol";
import type { Instrument, InspectionProtocol } from "@/lib/types";

interface Props {
  protocol: InspectionProtocol;
  instruments: Instrument[];
  options: PrintOptions;
  drawingUrl?: string;
  /** meldet die für „Auf 1 Seite anpassen“ berechnete Verkleinerung */
  onFit?: (scale: number, ok: boolean) => void;
}

const MM = 96 / 25.4; // CSS-Pixel pro mm

/** Maßstabsgetreue A4-Vorschau (verkleinert) mit ungefähren Seitenumbrüchen. */
export function PrintPreview({
  protocol,
  instruments,
  options,
  drawingUrl,
  onFit,
}: Props) {
  const measureRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.4);
  const [innerH, setInnerH] = useState(0);
  const landscape = options.orientation === "landscape";
  const pageW = landscape ? 297 : 210;
  const pageH = landscape ? 210 : 297;
  const contentH = pageH - 9 - 12; // Seitenränder oben/unten

  useEffect(() => {
    const box = boxRef.current;
    const inner = innerRef.current;
    if (!box || !inner) return;
    const update = () => {
      setScale(Math.min(1, (box.clientWidth - 2) / (pageW * MM)));
      setInnerH(inner.offsetHeight);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(box);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [pageW, options, protocol]);

  // „Auf 1 Seite anpassen“: größte Verkleinerung suchen, bei der der Inhalt in die Seitenhöhe passt
  const fitOn = !!options.fit;
  useEffect(() => {
    if (!fitOn || !onFit) return;
    const el = measureRef.current?.firstElementChild as HTMLElement | null;
    if (!el) return;
    const target = contentH * MM * 0.985;
    const h = (z: number) => {
      el.style.zoom = String(z);
      return el.offsetHeight;
    };
    if (h(1) <= target) return onFit(1, true);
    if (h(0.5) > target) return onFit(0.5, false);
    let lo = 0.5;
    let hi = 1;
    for (let i = 0; i < 10; i++) {
      const mid = (lo + hi) / 2;
      if (h(mid) <= target) lo = mid;
      else hi = mid;
    }
    onFit(Math.floor(lo * 100) / 100, true);
  }, [
    fitOn,
    onFit,
    contentH,
    options.orientation,
    options.includeActuals,
    options.showThumbnail,
    protocol,
    instruments,
  ]);

  const pages = Math.max(1, Math.ceil((innerH / MM - 9 - 12 - 0.5) / contentH));
  return (
    <div ref={boxRef} className="w-full">
      {fitOn && (
        <div
          ref={measureRef}
          aria-hidden
          style={{
            position: "absolute",
            visibility: "hidden",
            left: -99999,
            width: `${pageW - 18}mm`,
          }}
        >
          <PrintProtocol
            protocol={protocol}
            instruments={instruments}
            options={{
              ...options,
              compact: true,
              scale: 1,
              fit: false,
              attachDrawing: false,
            }}
            preview
          />
        </div>
      )}
      <div className="mb-1 text-xs text-slate-500">
        Vorschau A4 {landscape ? "quer" : "hoch"} · ca. {pages} Seite
        {pages > 1 ? "n" : ""} (rote Linien: ungefähre Seitenumbrüche)
      </div>
      <div
        className="overflow-hidden border border-slate-400 shadow-md"
        style={{ height: innerH * scale + 2, width: pageW * MM * scale + 2 }}
      >
        <div
          ref={innerRef}
          className="relative bg-white"
          style={{
            width: `${pageW}mm`,
            minHeight: `${pageH}mm`,
            padding: "9mm 9mm 12mm 9mm",
            transform: `scale(${scale})`,
            transformOrigin: "top left",
            backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent calc(${contentH}mm - 1px), rgb(248 113 113) calc(${contentH}mm - 1px), rgb(248 113 113) ${contentH}mm)`,
            backgroundOrigin: "content-box",
            backgroundClip: "content-box",
          }}
        >
          <PrintProtocol
            protocol={protocol}
            instruments={instruments}
            options={options}
            drawingUrl={drawingUrl}
            preview
          />
        </div>
      </div>
    </div>
  );
}
