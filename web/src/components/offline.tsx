"use client";

import { useEffect } from "react";

/** Registers the service worker (scripts/build-sw.mjs) in production builds, so the app can open offline. */
export function OfflineSupport() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Offline use is a bonus: the app works the same without it.
    });
  }, []);
  return null;
}
