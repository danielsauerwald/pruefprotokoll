"use client";

import { useCallback, useEffect, useState } from "react";
import { assetUrl } from "@/lib/basePath";

const CURRENT = process.env.NEXT_PUBLIC_BUILD_ID ?? "";
const INTERVAL_MS = 10 * 60 * 1000;

/**
 * Prüft, ob online eine neuere Version der App liegt (Vergleich der Build-Kennung mit
 * /version.json). Geprüft wird kurz nach dem Start, beim Zurückkehren in die App und alle 10 Minuten.
 */
export function useUpdateCheck() {
  const [available, setAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  /** Prüft sofort. Ergebnis: neuer Stand gefunden, aktuell, offline oder nicht prüfbar. */
  const checkNow = useCallback(async (): Promise<
    "new" | "current" | "offline" | "unavailable"
  > => {
    if (!CURRENT || process.env.NODE_ENV !== "production") return "unavailable";
    if (!navigator.onLine) return "offline";
    try {
      const res = await fetch(`${assetUrl("/version.json")}?t=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) return "unavailable";
      const data = await res.json();
      if (data?.id && data.id !== CURRENT) {
        setAvailable(true);
        return "new";
      }
      return "current";
    } catch {
      return "offline";
    }
  }, []);

  useEffect(() => {
    if (!CURRENT || process.env.NODE_ENV !== "production") return;
    const check = () => {
      if (document.visibilityState === "visible") void checkNow();
    };
    const first = setTimeout(check, 8000);
    const timer = setInterval(check, INTERVAL_MS);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, [checkNow]);

  /** Alte Zwischenspeicher verwerfen und neu laden (Protokolle liegen im localStorage und bleiben erhalten). */
  const apply = useCallback(async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith("pp-")).map((k) => caches.delete(k)),
      );
      const reg = await navigator.serviceWorker?.getRegistration();
      await reg?.update();
    } catch {
      /* Neuladen reicht auch so */
    }
    window.location.reload();
  }, []);

  return {
    updateAvailable: available && !dismissed,
    /** Update vorhanden, auch wenn das Popup weggetippt wurde (für Knöpfe in der Leiste/den Einstellungen). */
    hasUpdate: available,
    checkNow,
    applyUpdate: apply,
    dismissUpdate: () => setDismissed(true),
  };
}
