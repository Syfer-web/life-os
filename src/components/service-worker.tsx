"use client";

import { useEffect } from "react";

/**
 * Registers the service worker.
 *
 * It runs after the page is interactive so it never competes with the first
 * paint, and it is a no-op in development and in browsers without support.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // A failed registration only costs the offline notice and the install
        // prompt; the app works exactly the same without it.
      });
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);

  return null;
}
