"use client";

import { useState } from "react";
import { Dialog } from "./Dialog";

const REPO = "https://github.com/danielsauerwald/pruefprotokoll";
const RELEASES = `${REPO}/releases/latest`;

interface Props {
  onClose: () => void;
  install: (() => Promise<void>) | null;
}

/** Installieren, Windows-Version laden und App-Link weitergeben. */
export function DownloadDialog({ onClose, install }: Props) {
  const [note, setNote] = useState("");
  const appUrl = typeof window === "undefined" ? "" : window.location.origin + window.location.pathname;

  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ title: "Prüfprotokoll", url: appUrl });
        return;
      }
      await navigator.clipboard.writeText(appUrl);
      setNote("Link kopiert.");
    } catch {
      /* abgebrochen */
    }
  }

  const btn = "rounded-md bg-slate-800 px-3 py-2 text-sm font-medium text-white hover:bg-slate-700";
  return (
    <Dialog open onClose={onClose} title="App laden & weitergeben">
      <div className="space-y-4 p-4 text-sm">
        <section>
          <h3 className="font-semibold">Auf diesem Gerät installieren</h3>
          {install ? (
            <button type="button" className={`${btn} mt-2`} onClick={install}>
              ⤓ App installieren
            </button>
          ) : (
            <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-700">
              <li><b>iPhone/iPad (Safari):</b> Teilen-Symbol → „Zum Home-Bildschirm“.</li>
              <li><b>Android (Chrome):</b> Menü ⋮ → „App installieren“.</li>
              <li><b>PC (Chrome/Edge):</b> Installieren-Symbol rechts in der Adresszeile.</li>
            </ul>
          )}
        </section>
        <section>
          <h3 className="font-semibold">Windows-Programm (.exe)</h3>
          <p className="text-slate-600">Läuft ohne Installation auf dem PC, auch ohne Internet.</p>
          <a className={`${btn} mt-2 inline-block`} href={RELEASES} target="_blank" rel="noreferrer">
            ⤓ Windows-Version herunterladen
          </a>
        </section>
        <section>
          <h3 className="font-semibold">An andere weitergeben</h3>
          <p className="break-all text-slate-600">{appUrl}</p>
          <button type="button" className={`${btn} mt-2`} onClick={share}>
            Link teilen / kopieren
          </button>
          {note && <span className="ml-2 text-green-700">{note}</span>}
          <p className="mt-2 text-xs text-slate-500">Der Link funktioniert ohne Anmeldung. Jeder trägt seinen eigenen Gemini-Schlüssel in den Einstellungen ein.</p>
        </section>
      </div>
    </Dialog>
  );
}
