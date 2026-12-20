import { describe, expect, it } from "vitest";
import { normalizeActuals } from "./actuals";

describe("normalizeActuals", () => {
  const rows = [
    { pos: 1, feature: "Ø 18", tolerance: "h7" },
    { pos: 2, feature: "25,5", tolerance: "" },
  ];
  it("bereinigt und ergänzt fehlende Positionen als nicht gelesen", () => {
    const r = normalizeActuals({ readings: [{ pos: 1, value: " 17,99 ", confidence: "high" }], remarks: ["x"] }, rows);
    expect(r.readings[0]).toEqual({ pos: 1, value: "17,99", confidence: "high" });
    expect(r.readings[1]).toMatchObject({ pos: 2, value: "Nicht erkannt", confidence: "low" });
  });
  it("verträgt Unsinn", () => {
    expect(normalizeActuals(null, rows).readings).toHaveLength(2);
  });
});
