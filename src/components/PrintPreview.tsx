"use client";

import { useEffect, useRef, useState } from "react";
import { PrintProtocol, type PrintOptions } from "./PrintProtocol";
import type { Instrument, InspectionProtocol } from "@/lib/types";

interface Props {
  protocol: InspectionProtocol;
  instruments: Instrument[];
  options: PrintOptions;
  drawingUrl?: string;
}

const MM = 96 / 25.4; // CSS-Pixel pro mm

/** Maßstabsgetreue A4-Vorschau (verkleinert) mit ungefähren Seitenumbrüchen. */
export function PrintPreview({ protocol, instruments, options, drawingUrl }: Props) {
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

  const pages = Math.max(1, Math.ceil((innerH / MM - 9 - 12) / contentH));
  return (
    <div ref={boxRef} className="w-full">
      <div className="mb-1 text-xs text-slate-500">
        Vorschau A4 {landscape ? "quer" : "hoch"} · ca. {pages} Seite{pages > 1 ? "n" : ""} (rote Linien: ungefähre Seitenumbrüche)
      </div>
      <div className="overflow-hidden border border-slate-400 shadow-md" style={{ height: innerH * scale + 2, width: pageW * MM * scale + 2 }}>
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
          <PrintProtocol protocol={protocol} instruments={instruments} options={options} drawingUrl={drawingUrl} preview />
        </div>
      </div>
    </div>
  );
}
