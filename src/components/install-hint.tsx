"use client";

import { useSyncExternalStore } from "react";

const KEY = "life-os-install-dismissed";
const EVENT = "life-os-install-change";

/**
 * iPhone Safari has no install button: the app is added from the Share menu.
 * This card tells the person how, and stays out of the way afterwards.
 *
 * Every environment read goes through useSyncExternalStore so the server
 * render and the first client render agree.
 */
const subscribe = (onChange: () => void) => {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
};
const onServer = () => false;

export function InstallHint() {
  const dismissed = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(KEY) === "1",
    onServer,
  );
  const standalone = useSyncExternalStore(
    subscribe,
    () =>
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as { standalone?: boolean }).standalone === true,
    onServer,
  );
  const isIOS = useSyncExternalStore(
    subscribe,
    () => /iphone|ipad|ipod/i.test(window.navigator.userAgent),
    onServer,
  );

  if (dismissed || standalone || !isIOS) return null;

  return (
    <section className="card flex items-start gap-3 p-4">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">Add LIFE OS to your home screen</p>
        <p className="mt-1 text-sm muted">
          Tap the Share button in Safari, then Add to Home Screen. It opens full-screen, like an
          app, with no browser bar.
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          localStorage.setItem(KEY, "1");
          window.dispatchEvent(new Event(EVENT));
        }}
        aria-label="Dismiss this tip"
        className="min-h-[44px] min-w-[44px] shrink-0 rounded-lg text-xs muted hover:bg-black/5 dark:hover:bg-white/5"
      >
        Close
      </button>
    </section>
  );
}
