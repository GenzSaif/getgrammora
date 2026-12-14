"use client";

import { useEffect } from "react";

/** Registers the service worker in production. Renders nothing. */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* Offline support is a bonus; the app works without it. */
    });
  }, []);

  return null;
}
