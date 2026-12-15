"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavBar() {
  const pathname = usePathname();

  const linkClass = (href: string) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
      pathname === href
        ? "bg-amber-800 text-white shadow-xs"
        : "text-stone-700 hover:bg-amber-100/80"
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-[#e7decb] bg-[#fbf8f1]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-800 text-sm font-bold text-white">
            খ
          </span>
          <div>
            <div className="text-sm font-bold leading-tight text-stone-900">Mudi-Fied</div>
            <div className="text-[11px] text-stone-500">Digital Khata · Kolkata</div>
          </div>
        </Link>

        <nav className="flex items-center gap-1.5">
          <Link href="/chat" className={linkClass("/chat")}>
            Customer Chat
          </Link>
          <Link href="/owner" className={linkClass("/owner")}>
            Owner Khata
          </Link>
        </nav>
      </div>
    </header>
  );
}
