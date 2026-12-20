import { describe, expect, it } from "vitest";
import { normalizeVisionResponse } from "./normalize";

describe("Hinweise der Auswertung", () => {
  it("filtert Stempel- und Leerfeld-Hinweise, behält echte Probleme", () => {
    const r = normalizeVisionResponse(
      {
        title_block: {},
        features: [],
        remarks: ["Zusätzlicher Textstempel/Vermerk links unten: 'Nagel 123456'.", "Werkstoffangabe im Schriftfeld ist nicht ausgefüllt.", "Maß bei Pos. 5 verdeckt."],
      },
      "gemini",
    );
    expect(r.remarks).toEqual(["Maß bei Pos. 5 verdeckt."]);
  });
});
