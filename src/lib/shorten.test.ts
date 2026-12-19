import { describe, expect, it } from "vitest";
import { shortenInstrumentName, shortenNote } from "./shorten";

describe("shorten", () => {
  it("kürzt Messmittelnamen", () => {
    expect(shortenInstrumentName("Messschieber (Schieblehre)")).toBe("Messschieber");
    expect(shortenInstrumentName("Bügelmessschraube außen")).toBe("Bügelmessschr. a.");
    expect(shortenInstrumentName("Koordinatenmessgerät (KMG)")).toBe("KMG");
  });
  it("lässt Kurzes unverändert", () => {
    expect(shortenInstrumentName("Messuhr")).toBe("Messuhr");
    expect(shortenNote("kurz")).toBe("kurz");
  });
  it("kürzt lange Notizen am Wortende", () => {
    const out = shortenNote("Maß teilweise durch Spiegelung verdeckt und deshalb nur schwer lesbar auf dem Foto", 40);
    expect(out.length).toBeLessThanOrEqual(40);
    expect(out.endsWith("…")).toBe(true);
  });
});
