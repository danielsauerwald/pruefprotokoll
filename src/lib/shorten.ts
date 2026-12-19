/** Kürzt Texte fürs kompakte Protokoll (nur Darstellung, gespeicherte Daten bleiben unverändert). */

const ABBREVIATIONS: [RegExp, string][] = [
  [/\s*\([^)]*\)/g, ""], // Klammerzusätze: „(Schieblehre)“, „(KMG)“ …
  [/Koordinatenmessgerät/gi, "KMG"],
  [/Bügelmessschraube/gi, "Bügelmessschr."],
  [/Gewindemessschraube/gi, "Gewindemessschr."],
  [/Innenmessschraube/gi, "Innenmessschr."],
  [/Messschraube/gi, "Messschr."],
  [/Rauheitsmessgerät/gi, "Rauheitsmessgerät"],
  [/Fühlhebelmessgerät/gi, "Fühlhebelmessg."],
  [/Innenmessgerät/gi, "Innenmessg."],
  [/Profilprojektor/gi, "Profilproj."],
  [/Universalwinkelmesser/gi, "Univ.-Winkelm."],
  [/\saußen\b/gi, " a."],
  [/\sinnen\b/gi, " i."],
];

/** Messmittelname kürzen (Abkürzungen, ohne Klammerzusatz). */
export function shortenInstrumentName(name: string): string {
  let s = name;
  for (const [re, to] of ABBREVIATIONS) s = s.replace(re, to);
  s = s.replace(/\s{2,}/g, " ").trim();
  return s || name;
}

/** Freitext auf max. Länge kürzen, am Wortende, mit „…“. */
export function shortenNote(text: string, max = 60): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).trimEnd() + "…";
}
