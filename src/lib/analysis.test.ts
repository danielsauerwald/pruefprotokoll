import { describe, expect, it } from "vitest";
import { analyzeItem, analyzeProtocol } from "./analysis";
import { createItem, newProtocol } from "./protocol";

const header = newProtocol("").header;
const mk = (actual: string) =>
  createItem({
    feature: "Ø 18",
    tolerance: "17,84 … 17,95",
    type: "outer_diameter",
    actual,
  });
const mkTol = (actual: string) =>
  createItem({
    feature: "Ø 18",
    tolerance: "h7",
    type: "outer_diameter",
    actual,
  });

describe("analyzeItem", () => {
  it("offen ohne Istwert", () => {
    expect(analyzeItem(mkTol(""), header, 1).status).toBe("open");
  });
  it("bewertet ok / warn / nok", () => {
    // h7 bei 18: 0 / -0,018 → 17,982 … 18,000
    expect(analyzeItem(mkTol("17,99"), header, 1).status).toBe("ok");
    expect(analyzeItem(mkTol("17,983"), header, 1).status).toBe("warn");
    expect(analyzeItem(mkTol("17,97"), header, 1).status).toBe("nok");
    expect(analyzeItem(mkTol("18,01"), header, 1).status).toBe("nok");
  });
  it("liefert Lage in der Toleranz", () => {
    const a = analyzeItem(mkTol("17,991"), header, 1);
    expect(a.fraction).toBeGreaterThan(0.45);
    expect(a.fraction).toBeLessThan(0.55);
  });
  it("Text i.O./n.i.O. wird übernommen", () => {
    expect(analyzeItem(mkTol("n.i.O."), header, 1).status).toBe("nok");
    expect(analyzeItem(mkTol("i.O."), header, 1).status).toBe("ok");
  });
  it("zählt im Protokoll", () => {
    const p = newProtocol("");
    p.items = [mkTol("17,99"), mkTol("17,97"), mkTol("")];
    const r = analyzeProtocol(p);
    expect(r.counts).toMatchObject({ ok: 1, nok: 1, open: 1 });
    expect(r.items.map((i) => i.pos)).toEqual([1, 2, 3]);
  });
  void mk;
});
