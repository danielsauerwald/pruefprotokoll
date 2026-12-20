/**
 * Istwerte aus dem Foto eines ausgefüllten Prüfprotokolls lesen.
 * Bewusst schmal gehalten: Die App kennt Merkmale und Toleranzen bereits, die KI liest nur die
 * handschriftlich eingetragene Istwert-Spalte – nichts wird geraten, berechnet oder ergänzt.
 */

import { NICHT_ERKANNT } from "../types";
import { geminiCall } from "./gemini";
import { VisionError } from "./types";

export interface ActualRowQuery {
  pos: number;
  feature: string;
  tolerance: string;
}

export interface ActualReading {
  pos: number;
  /** Gelesener Wert wie geschrieben; "" = nichts eingetragen; „Nicht erkannt“ = unleserlich. */
  value: string;
  confidence: "high" | "medium" | "low";
}

export interface ActualsResult {
  readings: ActualReading[];
  remarks: string[];
  model?: string;
}

const SYSTEM = `Du liest handschriftliche Messwerte von einem Foto eines ausgefüllten Prüfprotokolls (Tabelle mit den Spalten Pos, Merkmal, Toleranz, Grenzmaße, Messmittel, Istwert, i.O., n.i.O.).

Strenge Regeln – es geht um Qualitätsprüfung:
- Lies AUSSCHLIESSLICH die handschriftlich eingetragenen Werte in der Spalte „Istwert“, je Zeile die Position aus der gedruckten Spalte „Pos“.
- Erfinde, rate, runde oder berechne nichts. Leite keinen Wert aus Soll, Toleranz oder Grenzmaßen ab.
- Steht in der Istwert-Zelle nichts, gib "" zurück.
- Ist ein Wert nicht sicher lesbar (verwischt, durchgestrichen, mehrdeutige Ziffer, Komma unklar), gib "${NICHT_ERKANNT}" zurück und confidence "low".
- Übernimm die Zahl so, wie sie geschrieben ist (Dezimalkomma bleibt Komma). Keine Einheit hinzufügen. Winkel mit ° oder ′, wenn so geschrieben.
- Kreuze in den Spalten i.O. und n.i.O. sind keine Istwerte – ignorieren.
- Mehrere Werte in einer Zelle (mehrere Teile): alle durch " / " getrennt in der Reihenfolge der Zeile.
- confidence: "high" nur wenn jede Ziffer eindeutig ist, "medium" bei kleinem Zweifel, "low" bei deutlichem Zweifel.
- Gib für JEDE angefragte Position genau einen Eintrag zurück.`;

export const ACTUALS_SCHEMA = {
  type: "OBJECT",
  properties: {
    readings: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          pos: { type: "INTEGER" },
          value: { type: "STRING" },
          confidence: { type: "STRING", enum: ["high", "medium", "low"] },
        },
        required: ["pos", "value", "confidence"],
        propertyOrdering: ["pos", "value", "confidence"],
      },
    },
    remarks: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["readings", "remarks"],
  propertyOrdering: ["readings", "remarks"],
} as const;

export function actualsPrompt(rows: ActualRowQuery[]): string {
  const list = rows
    .map(
      (r) =>
        `Pos ${r.pos}: ${r.feature || "?"}${r.tolerance ? "  " + r.tolerance : ""}`,
    )
    .join("\n");
  return `Das Foto zeigt das ausgefüllte Protokoll. Gedruckte Zeilen (zur Orientierung, NICHT als Quelle für Istwerte):\n${list}\n\nLies für jede dieser Positionen den handschriftlichen Istwert.`;
}

/** Antwort der KI bereinigen. Fehlende Positionen werden als „nicht gelesen“ (low) ergänzt. */
export function normalizeActuals(
  raw: unknown,
  rows: ActualRowQuery[],
): ActualsResult {
  const obj = (raw && typeof raw === "object" ? raw : {}) as {
    readings?: unknown;
    remarks?: unknown;
  };
  const byPos = new Map<number, ActualReading>();
  const list = Array.isArray(obj.readings) ? obj.readings : [];
  for (const r of list) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const pos = Number(o.pos);
    if (!Number.isInteger(pos) || byPos.has(pos)) continue;
    const value =
      typeof o.value === "string" ? o.value.trim().slice(0, 40) : "";
    const c = o.confidence;
    byPos.set(pos, {
      pos,
      value,
      confidence: c === "high" || c === "medium" || c === "low" ? c : "low",
    });
  }
  const readings = rows.map<ActualReading>(
    (row) =>
      byPos.get(row.pos) ?? {
        pos: row.pos,
        value: NICHT_ERKANNT,
        confidence: "low",
      },
  );
  const remarks = (Array.isArray(obj.remarks) ? obj.remarks : [])
    .filter((x): x is string => typeof x === "string")
    .slice(0, 5);
  return { readings, remarks };
}

export interface ReadActualsRequest {
  apiKey: string;
  model?: string;
  imageBase64: string;
  mimeType: string;
  rows: ActualRowQuery[];
  signal?: AbortSignal;
}

export async function readActualsWithGemini(
  req: ReadActualsRequest,
): Promise<ActualsResult> {
  if (!req.apiKey)
    throw new VisionError("Kein Gemini-API-Schlüssel hinterlegt.", 401);
  const { json, model } = await geminiCall({
    apiKey: req.apiKey,
    model: req.model,
    signal: req.signal,
    body: {
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType: req.mimeType, data: req.imageBase64 } },
            { text: actualsPrompt(req.rows) },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: ACTUALS_SCHEMA,
      },
    },
  });
  const result = normalizeActuals(json, req.rows);
  result.model = model;
  return result;
}
