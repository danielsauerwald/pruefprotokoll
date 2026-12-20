/** QR-Code fürs Protokoll: erzeugen (Matrix) und aus einem Foto lesen. */

import qrcode from "qrcode-generator";

const PREFIX = "PP1:";

export function protocolQrText(protocolId: string): string {
  return PREFIX + protocolId;
}

export function protocolIdFromQr(
  text: string | null | undefined,
): string | null {
  return text && text.startsWith(PREFIX) ? text.slice(PREFIX.length) : null;
}

/** Hell/Dunkel-Matrix (true = dunkel). */
export function qrMatrix(text: string): boolean[][] {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (_, c) => qr.isDark(r, c)),
  );
}

/** Sucht einen QR-Code im Bild (Text oder null). */
export async function readQr(
  canvas: HTMLCanvasElement,
): Promise<string | null> {
  const { default: jsQR } = await import("jsqr");
  for (const dim of [1600, 2600, 1000]) {
    const k = Math.min(1, dim / Math.max(canvas.width, canvas.height));
    const w = Math.max(1, Math.round(canvas.width * k));
    const h = Math.max(1, Math.round(canvas.height * k));
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(canvas, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h);
    const hit = jsQR(data.data, w, h, { inversionAttempts: "attemptBoth" });
    if (hit?.data) return hit.data;
  }
  return null;
}
