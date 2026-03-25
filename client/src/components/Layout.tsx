import { Link } from "wouter";
import type { ReactNode } from "react";

const nav = [
  ["/", "Home"],
  ["/trends", "Trends"],
  ["/submit", "Submit issue"],
  ["/profile", "Profile"],
] as const;

export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 text-zinc-900">
      <header className="border-b border-zinc-200 bg-white/90 backdrop-blur sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <Link href="/">
            <a className="text-lg font-semibold tracking-tight text-zinc-800 hover:text-zinc-950">
              Public Signal
            </a>
          </Link>
          <nav className="flex flex-wrap gap-4 text-sm">
            {nav.map(([href, label]) => (
              <Link key={href} href={href}>
                <a className="text-zinc-600 hover:text-zinc-900">{label}</a>
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-8">{children}</main>
      <footer className="border-t border-zinc-200 py-6 text-center text-xs text-zinc-500">
        Aggregated civic signal — not a poll. Evidence-first, transparency by design.
      </footer>
    </div>
  );
}
