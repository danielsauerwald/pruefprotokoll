/**
 * Automatische Sortierung des Prüfprotokolls (stabil: innerhalb einer Gruppe bleibt die Reihenfolge der Zeichnung).
 *
 *  1  Genaue Maße mit Messschieber, Bügelmessschraube, Lehrdorn, Lehrring, Gewindelehrdorn/-ring u. Ä.
 *  2  übrige Maße (Messuhr, Keyence, Profilprojektor … und nicht Zuordenbares)
 *  3  Winkel, Fasen, Radien
 *  4  Oberflächenbehandlung und Oberfläche (Verzinkung/Schichtdicke, Rauheit, Sichtprüfung)
 *  5  Form- und Lagetoleranzen
 */

import { deriveItem } from "./protocol";
import type { InspectionItem, ProtocolHeader } from "./types";

const PRECISE_INSTRUMENTS = new Set([
  "messschieber",
  "tiefenmessschieber",
  "buegelmessschraube",
  "tiefenmessschraube",
  "innenmessschraube",
  "innen_2punkt",
  "innen_3punkt",
  "grenzlehrdorn",
  "messstifte",
  "gewindelehrdorn",
  "gewindelehrring",
  "gewindemessschraube",
  "feinzeiger_rachenlehre",
  "grenzrachenlehre",
  "hoehenmessgeraet",
  "innenmessuhr",
]);
const ANGLE_INSTRUMENTS = new Set(["winkelmesser", "sinuslineal", "radiuslehre"]);
const SURFACE_INSTRUMENTS = new Set(["rauheit", "rauheit_vergleich", "schichtdicke", "sichtpruefung", "vergleichsmuster"]);
const FORM_INSTRUMENTS = new Set(["kmg", "formmessgeraet", "taster_3d", "fuehlhebel", "messuhr_stativ"]);

export function sortRank(item: InspectionItem, header: ProtocolHeader): number {
  const d = deriveItem(item, header);
  const type = d.resolved.type;
  const inst = d.instrumentId ?? "";
  if (d.resolved.gdt || FORM_INSTRUMENTS.has(inst)) return 5;
  if (type === "surface" || type === "visual" || SURFACE_INSTRUMENTS.has(inst)) return 4;
  if (type === "angle" || type === "chamfer" || type === "radius" || ANGLE_INSTRUMENTS.has(inst)) return 3;
  if (PRECISE_INSTRUMENTS.has(inst)) return 1;
  return 2;
}

/** Neue Reihenfolge (stabil). Gelöschte Zeilen sortieren mit. */
export function sortItems(items: InspectionItem[], header: ProtocolHeader): InspectionItem[] {
  return items
    .map((item, idx) => ({ item, idx, rank: sortRank(item, header) }))
    .sort((a, b) => a.rank - b.rank || a.idx - b.idx)
    .map((x) => x.item);
}
