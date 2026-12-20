import { describe, expect, it } from "vitest";
import { createItem, newProtocol, protocolFromVision } from "./protocol";
import { sortItems, sortRank } from "./sort";

const header = newProtocol("").header;

describe("Sortierung", () => {
  it("sortiert genaue Maße oben, Form/Lage unten", () => {
    const items = [
      createItem({ feature: "⌖ 0,05 A", tolerance: "", type: "geometric", gdt: "position" }),
      createItem({ feature: "Ra 3,2", tolerance: "", type: "surface" }),
      createItem({ feature: "30°", tolerance: "±30'", type: "angle" }),
      createItem({ feature: "Ø 18", tolerance: "h7", type: "outer_diameter" }),
      createItem({ feature: "M10", tolerance: "6g", type: "thread" }),
    ];
    const sorted = sortItems(items, header).map((i) => i.feature);
    expect(sorted.slice(0, 2)).toEqual(["Ø 18", "M10"]);
    expect(sorted.at(-1)).toBe("⌖ 0,05 A");
    expect(sorted.indexOf("30°")).toBeLessThan(sorted.indexOf("Ra 3,2"));
  });
  it("ist stabil innerhalb einer Gruppe", () => {
    const a = createItem({ feature: "Ø 20", tolerance: "h7", type: "outer_diameter" });
    const b = createItem({ feature: "Ø 10", tolerance: "h7", type: "outer_diameter" });
    expect(sortItems([a, b], header).map((i) => i.id)).toEqual([a.id, b.id]);
    expect(sortRank(a, header)).toBe(1);
  });
  it("wird nach der Auswertung angewendet", () => {
    const p = protocolFromVision({
      provider: "demo",
      model: "x",
      remarks: [],
      header: {},
      features: [
        { view: "", type: "angle", feature: "30°", tolerance: "", internal: false, isReference: false, confidence: "high", note: "" },
        { view: "", type: "outer_diameter", feature: "Ø 18", tolerance: "h7", internal: false, isReference: false, confidence: "high", note: "" },
      ],
    } as never);
    expect(p.items[0].feature).toBe("Ø 18");
  });
});
