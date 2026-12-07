import Link from "next/link";

export const metadata = {
  title: "Offline — LIFE OS",
};

/**
 * Shown when a page is opened with no connection. The service worker serves
 * this instead of the browser's error screen; nothing private is cached, so
 * this page is the same for everyone.
 */
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="card w-full max-w-sm p-6">
        <h1 className="text-lg font-semibold tracking-tight">You are offline</h1>
        <p className="mt-2 text-sm muted">
          LIFE OS needs a connection to load your data. Nothing you entered has been lost; it is
          stored the moment the connection returns.
        </p>
        <Link
          href="/today"
          className="mt-5 inline-flex min-h-[44px] items-center rounded-lg bg-[var(--navy)] px-4 text-sm font-medium text-white dark:bg-white dark:text-[var(--navy)]"
        >
          Try again
        </Link>
      </div>
    </main>
  );
}
