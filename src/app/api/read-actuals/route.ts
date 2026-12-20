import { checkAccess, serverConfig } from "@/lib/server/config";
import {
  readActualsWithGemini,
  type ActualRowQuery,
} from "@/lib/vision/actuals";
import { VisionError } from "@/lib/vision/types";

export const maxDuration = 120;

const MAX_BYTES = 15 * 1024 * 1024;
const ALLOWED = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
];

function parseRows(raw: unknown): ActualRowQuery[] | null {
  if (typeof raw !== "string") return null;
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list) || list.length === 0 || list.length > 200)
      return null;
    return list.map((r) => ({
      pos: Number(r?.pos),
      feature: String(r?.feature ?? "").slice(0, 80),
      tolerance: String(r?.tolerance ?? "").slice(0, 80),
    }));
  } catch {
    return null;
  }
}

/** Istwerte aus einem Protokollfoto lesen: multipart/form-data mit „image“, „rows“ (JSON) und optional „model“. */
export async function POST(request: Request) {
  const denied = checkAccess(request);
  if (denied) return denied;
  const cfg = serverConfig();
  if (!cfg.apiKey) {
    return Response.json(
      {
        error:
          "Auf dem Server ist kein GEMINI_API_KEY hinterlegt. Eigenen Schlüssel in den Einstellungen eintragen.",
      },
      { status: 503 },
    );
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json(
      { error: "Ungültige Anfrage – Bild fehlt." },
      { status: 400 },
    );
  }
  const image = form.get("image");
  const rows = parseRows(form.get("rows"));
  if (
    !(image instanceof Blob) ||
    image.size === 0 ||
    !rows ||
    rows.some((r) => !Number.isInteger(r.pos))
  ) {
    return Response.json(
      { error: "Bild oder Zeilenliste fehlt." },
      { status: 400 },
    );
  }
  if (image.size > MAX_BYTES)
    return Response.json(
      { error: "Bild zu groß (max. 15 MB)." },
      { status: 413 },
    );
  const mimeType = image.type || "image/jpeg";
  if (!ALLOWED.includes(mimeType))
    return Response.json(
      { error: `Bildformat ${mimeType} wird nicht unterstützt.` },
      { status: 415 },
    );
  const requested = form.get("model");
  const model =
    typeof requested === "string" && requested.trim() ? requested : cfg.model;
  try {
    const result = await readActualsWithGemini({
      apiKey: cfg.apiKey,
      model,
      imageBase64: Buffer.from(await image.arrayBuffer()).toString("base64"),
      mimeType,
      rows,
      signal: request.signal,
    });
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof VisionError)
      return Response.json({ error: e.message }, { status: e.status });
    if ((e as Error).name === "AbortError")
      return Response.json({ error: "Abgebrochen." }, { status: 499 });
    console.error("Istwerte lesen fehlgeschlagen", e);
    return Response.json(
      { error: "Unerwarteter Fehler beim Lesen." },
      { status: 500 },
    );
  }
}
