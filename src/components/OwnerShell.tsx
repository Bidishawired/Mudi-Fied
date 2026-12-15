"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ClipboardList,
  Headphones,
  LayoutDashboard,
  Menu,
  MessageCircle,
  Package,
  Settings,
  Store,
  UserCircle,
  Users,
  X,
} from "lucide-react";
import { MudiLogo } from "./MudiLogo";

interface OwnerShellProps {
  children: React.ReactNode;
  activeNav?: "dashboard" | "orders" | "customers" | "products" | "account" | "settings" | "chat";
}

export function OwnerShell({ children, activeNav }: OwnerShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const resolvedNav =
    activeNav ??
    (pathname.startsWith("/owner/orders")
      ? "orders"
      : pathname.startsWith("/chat")
      ? "chat"
      : "dashboard");

  const navItems = [
    { id: "dashboard", label: "Dashboard", href: "/owner", icon: LayoutDashboard },
    { id: "orders", label: "Orders", href: "/owner/orders", icon: ClipboardList },
    { id: "chat", label: "Chat Order", href: "/chat", icon: MessageCircle },
    { id: "customers", label: "Customers", href: "/owner#customers", icon: Users },
    { id: "products", label: "Products", href: "/owner#products", icon: Package },
    { id: "account", label: "Account", href: "/owner#account", icon: UserCircle },
    { id: "settings", label: "Settings", href: "/owner#settings", icon: Settings },
  ] as const;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#8F251F] px-4 py-5 text-[#FFF8EF]">
      <div>
        <div className="mb-6 flex items-center justify-between px-1">
          <Link href="/" onClick={() => setMobileOpen(false)}>
            <MudiLogo variant="sidebar" showTagline={false} compact />
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-[#FCEBDD] hover:bg-white/10 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1.5" aria-label="Owner sidebar navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = resolvedNav === item.id;
            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? "bg-[#FFF8EF] text-[#8F251F] shadow-sm font-semibold"
                    : "text-[#FCEBDD]/90 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 pt-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-medium text-[#FFF8EF] transition hover:bg-white/15"
        >
          <Store className="h-4 w-4 shrink-0" />
          <span>View Customer Storefront</span>
        </Link>

        <a
          href="/owner#help"
          onClick={() => setMobileOpen(false)}
          className="flex items-start gap-2.5 rounded-xl bg-[#741C17] px-3.5 py-3 text-xs text-[#FCEBDD] transition hover:bg-[#651712]"
        >
          <Headphones className="mt-0.5 h-4 w-4 shrink-0 text-[#D99A3D]" />
          <div>
            <div className="font-semibold text-[#FFF8EF]">Need Help?</div>
            <div className="mt-0.5 text-[11px] text-[#FCEBDD]/80">+91 90000 00000 · Support</div>
          </div>
        </a>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FFF8EF] lg:flex">
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:w-64 lg:shrink-0">
        {sidebarContent}
      </aside>

      {/* Mobile Header */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-[#EAD9C7] bg-[#8F251F] px-4 py-3 text-[#FFF8EF] lg:hidden">
        <Link href="/">
          <MudiLogo variant="sidebar" showTagline={false} compact />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="rounded-lg p-2 text-[#FFF8EF] hover:bg-white/10"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>

      {/* Mobile Slide-Out Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-64 shrink-0 shadow-xl">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Close overlay"
            className="flex-1 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
