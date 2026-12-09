"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  Activity,
  Briefcase,
  Home,
  LayoutDashboard,
  Moon,
  Plane,
  Search,
  Settings,
  Sparkles,
  Sun,
  Target,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { MODULES, type ModuleKey } from "@/lib/modules";

const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard,
  Wallet,
  Users,
  Activity,
  Briefcase,
  Home,
  Plane,
  Target,
  Sparkles,
};

/**
 * The theme is decided before React loads (an inline script in the root
 * layout), so the class on <html> is the source of truth. Reading it through
 * useSyncExternalStore keeps the toggle label in step with the DOM without a
 * setState-in-effect and without a hydration mismatch.
 */
function subscribeToTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

const isDarkNow = () => document.documentElement.classList.contains("dark");
const isDarkOnServer = () => false;

const isActive = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

export function AppShell({
  children,
  displayName,
  email,
  enabledModules,
}: {
  children: React.ReactNode;
  displayName: string | null;
  email: string | null;
  enabledModules: ModuleKey[];
}) {
  const pathname = usePathname();
  const dark = useSyncExternalStore(subscribeToTheme, isDarkNow, isDarkOnServer);
  const [moreOpen, setMoreOpen] = useState(false);

  function toggleTheme() {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("life-os-theme", next ? "dark" : "light");
    } catch {}
  }

  // The full-screen menu has to behave like a real dialog: Escape closes it,
  // and the page underneath must not scroll while it is open.
  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [moreOpen]);

  const visible = MODULES.filter((m) => m.key === "today" || enabledModules.includes(m.key));
  // Four destinations fit a phone's bottom bar; everything else is one tap
  // away behind "More" rather than unreachable.
  const mobileNav = visible.slice(0, 4);
  const moreActive = visible.slice(4).some((m) => isActive(pathname, m.href));

  return (
    <div className="flex min-h-dvh">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between bg-[var(--navy)] p-4 text-[var(--navy-ink)] lg:flex">
        <div>
          <div className="px-2 pb-6">
            <p className="text-lg font-semibold tracking-tight">LIFE OS</p>
            <p className="mt-0.5 truncate text-xs text-slate-400">
              {displayName || email || "Your life, one place"}
            </p>
          </div>
          <form action="/search" method="get" className="mb-4">
            <input
              name="q"
              aria-label="Search your data"
              placeholder="Search…"
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-white placeholder:text-slate-400"
            />
          </form>
          <nav className="space-y-1">
            {visible.map((m) => {
              const Icon = ICONS[m.icon] ?? LayoutDashboard;
              const active = isActive(pathname, m.href);
              return (
                <Link
                  key={m.key}
                  href={m.href}
                  className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-sm transition ${
                    active
                      ? "bg-white/10 font-medium text-white"
                      : "text-slate-300 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {m.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-1">
          <Link
            href="/settings"
            className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-sm transition ${
              pathname.startsWith("/settings")
                ? "bg-white/10 font-medium text-white"
                : "text-slate-300 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Settings className="h-4 w-4" />
            Settings
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm text-slate-300 transition hover:bg-white/5 hover:text-white"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            {dark ? "Light mode" : "Dark mode"}
          </button>
        </div>
      </aside>

      {/* Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2 lg:hidden">
          <p className="text-sm font-semibold tracking-tight">LIFE OS</p>
          <div className="flex items-center gap-1">
            <Link
              href="/search"
              aria-label="Search"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[var(--muted)] hover:bg-black/5 dark:hover:bg-white/5"
            >
              <Search className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[var(--muted)] hover:bg-black/5 dark:hover:bg-white/5"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link
              href="/settings"
              aria-label="Settings"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[var(--muted)] hover:bg-black/5 dark:hover:bg-white/5"
            >
              <Settings className="h-4 w-4" />
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-28 sm:px-6 lg:px-8 lg:pb-10">
          {children}
        </main>

        {/* Mobile bottom nav */}
        <nav className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur lg:hidden">
          <div className="mx-auto flex max-w-md items-stretch justify-around px-2 pt-1">
            {mobileNav.map((m) => {
              const Icon = ICONS[m.icon] ?? LayoutDashboard;
              const active = isActive(pathname, m.href);
              return (
                <Link
                  key={m.key}
                  href={m.href}
                  className={`flex min-h-[48px] flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] ${
                    active ? "font-medium text-[var(--ink)]" : "text-[var(--muted)]"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {m.label}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-expanded={moreOpen}
              aria-controls="module-menu"
              className={`flex min-h-[48px] flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] ${
                moreActive ? "font-medium text-[var(--ink)]" : "text-[var(--muted)]"
              }`}
            >
              <LayoutDashboard className="h-5 w-5" />
              More
            </button>
          </div>
        </nav>

        {/* Full-screen module menu */}
        {moreOpen ? (
          <div
            id="module-menu"
            role="dialog"
            aria-modal="true"
            aria-label="All modules"
            className="fixed inset-0 z-40 flex flex-col bg-[var(--bg)] lg:hidden"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2">
              <p className="text-sm font-semibold">All modules</p>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close menu"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[var(--muted)] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-4">
              <ul className="space-y-1">
                {visible.map((m) => {
                  const Icon = ICONS[m.icon] ?? LayoutDashboard;
                  const active = isActive(pathname, m.href);
                  return (
                    <li key={m.key}>
                      <Link
                        href={m.href}
                        onClick={() => setMoreOpen(false)}
                        className={`flex min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-base ${
                          active ? "bg-black/5 font-medium dark:bg-white/10" : ""
                        }`}
                      >
                        <Icon className="h-5 w-5 text-[var(--muted)]" />
                        <span>{m.label}</span>
                      </Link>
                    </li>
                  );
                })}
                <li>
                  <Link
                    href="/settings"
                    onClick={() => setMoreOpen(false)}
                    className="flex min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-base"
                  >
                    <Settings className="h-5 w-5 text-[var(--muted)]" />
                    <span>Settings</span>
                  </Link>
                </li>
              </ul>
            </nav>
          </div>
        ) : null}
      </div>
    </div>
  );
}
