"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  LogOut,
  MapPin,
  MessageCircle,
  Navigation,
  PackageCheck,
  ReceiptIndianRupee,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import { MudiLogo } from "@/components/MudiLogo";
import { buildShopMapLinks } from "@/lib/maps";
import type { OrderItem, PaymentRow, PromiseRow } from "@/lib/db";

interface PortalOrder {
  id: number;
  items: OrderItem[];
  total: number;
  discount?: number;
  status: "draft" | "confirmed" | "delivered";
  deliver_on: string | null;
  cancelled_at?: string | null;
  created_at: string;
}

interface PortalPayload {
  customer: {
    id: number;
    shop_id: number;
    name: string;
    phone: string;
    language: "en" | "bn" | "hinglish";
  };
  balance: {
    total_billed: number;
    total_paid: number;
    due: number;
  };
  orders: PortalOrder[];
  payments: PaymentRow[];
  promises: PromiseRow[];
}

export default function CustomerAccountPage() {
  const router = useRouter();
  const [data, setData] = useState<PortalPayload | null>(null);
  const [shopInfo, setShopInfo] = useState<{
    name: string;
    address?: string;
    phone?: string;
    latitude?: number | null;
    longitude?: number | null;
    map_url?: string | null;
  }>({ name: "Mudi-Fied Shop" });
  const [loading, setLoading] = useState(true);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadPortal() {
      try {
        const meRes = await fetch("/api/auth/me");
        const meData = await meRes.json();
        if (!active) return;

        if (!meData.authenticated) {
          setUnauthenticated(true);
          setLoading(false);
          return;
        }
        if (meData.shop?.name) {
          setShopInfo(meData.shop);
        }

        const query =
          meData.role === "owner"
            ? `/api/customer/portal${window.location.search}`
            : "/api/customer/portal";
        const res = await fetch(query);
        const json = await res.json();
        if (!active) return;

        if (res.status === 401) {
          setUnauthenticated(true);
          setLoading(false);
          return;
        }
        if (!res.ok) {
          throw new Error(json.error || "Could not load your khata.");
        }
        setData(json as PortalPayload);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load khata.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadPortal();
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login?tab=customer");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[#FFF8EF] text-[#292321]">
      <header className="border-b border-[#EAD9C7] bg-[#FFF8EF]/95">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/">
            <MudiLogo compact />
          </Link>
          <div className="flex items-center gap-2.5">
            <Link
              href="/chat"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#47765A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#3A634A]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Order on Chat</span>
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EAD9C7] bg-white px-3.5 py-2 text-xs font-semibold text-[#5E4A44] hover:text-[#8F251F]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Catalog</span>
            </Link>
            {data && (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EAD9C7] bg-white px-3 py-2 text-xs font-semibold text-[#8F251F] hover:bg-[#FBE9E7]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {loading ? (
          <div className="space-y-4">
            <div className="h-28 animate-pulse rounded-3xl bg-[#FCEBDD]" />
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="h-24 animate-pulse rounded-2xl bg-[#FCEBDD]" />
              <div className="h-24 animate-pulse rounded-2xl bg-[#FCEBDD]" />
              <div className="h-24 animate-pulse rounded-2xl bg-[#FCEBDD]" />
            </div>
          </div>
        ) : unauthenticated ? (
          <div className="mx-auto max-w-lg rounded-3xl border border-[#EAD9C7] bg-white p-8 text-center shadow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FCEBDD] text-[#8F251F]">
              <Wallet className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-[#292321]">
              Sign In to View Your Digital Khata
            </h1>
            <p className="mt-2 text-sm text-[#6D5E57]">
              Enter your phone number and shopkeeper-issued Khata PIN to check your outstanding balance, past orders, and payment history.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/login?tab=customer"
                className="rounded-xl bg-[#8F251F] px-5 py-2.5 text-sm font-semibold text-[#FFF8EF] hover:bg-[#7A1E19]"
              >
                Customer PIN Sign In
              </Link>
              <Link
                href="/login"
                className="rounded-xl border border-[#EAD9C7] bg-white px-5 py-2.5 text-sm font-semibold text-[#5E4A44] hover:border-[#8F251F]/30"
              >
                Owner Login
              </Link>
            </div>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-[#8F251F]/30 bg-[#FBE9E7] p-6 text-sm text-[#8F251F]">
            <p className="font-semibold">{error}</p>
            <div className="mt-3">
              <Link href="/owner" className="underline">
                Return to Owner Dashboard
              </Link>
            </div>
          </div>
        ) : data ? (
          <div className="space-y-6">
            {/* Header Card */}
            <div className="rounded-3xl bg-[#8F251F] p-6 text-[#FFF8EF] shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-[#FCEBDD]/80">
                    {shopInfo.name} · Digital Khata
                  </p>
                  <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
                    নমস্কার, {data.customer.name}
                  </h1>
                  <p className="mt-1 text-xs text-[#FCEBDD]/90">
                    Phone: {data.customer.phone} · Language: {data.customer.language.toUpperCase()}
                  </p>
                  {(() => {
                    const shopMap = buildShopMapLinks({
                      shopName: shopInfo.name,
                      address: shopInfo.address,
                      latitude: shopInfo.latitude,
                      longitude: shopInfo.longitude,
                      mapUrl: shopInfo.map_url,
                    });
                    if (!shopMap.hasLocation && !shopInfo.address) return null;
                    return (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                        {shopInfo.address && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[#FCEBDD]">
                            <MapPin className="h-3 w-3" />
                            <span>{shopInfo.address}</span>
                          </span>
                        )}
                        {shopMap.directionsUrl && (
                          <a
                            href={shopMap.directionsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-full bg-[#FFF8EF] px-3 py-1 font-semibold text-[#8F251F] hover:bg-[#FCEBDD]"
                          >
                            <Navigation className="h-3 w-3" />
                            <span>Google Maps Directions</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    );
                  })()}
                </div>
                <div className="rounded-2xl bg-white/15 px-5 py-3 text-right">
                  <div className="text-xs text-[#FCEBDD]/85">Outstanding Balance</div>
                  <div className="mt-0.5 text-3xl font-extrabold text-[#FFF8EF]">
                    ₹{data.balance.due}
                  </div>
                </div>
              </div>
            </div>

            {/* Balance Breakdown */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-[#EAD9C7] bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#6D5E57]">
                  <ShoppingBag className="h-4 w-4 text-[#8F251F]" />
                  <span>Total Confirmed Orders</span>
                </div>
                <div className="mt-2 text-2xl font-bold text-[#292321]">
                  ₹{data.balance.total_billed}
                </div>
              </div>
              <div className="rounded-2xl border border-[#EAD9C7] bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#6D5E57]">
                  <CreditCard className="h-4 w-4 text-[#47765A]" />
                  <span>Total Payments Recorded</span>
                </div>
                <div className="mt-2 text-2xl font-bold text-[#47765A]">
                  ₹{data.balance.total_paid}
                </div>
              </div>
              <div className="rounded-2xl border border-[#EAD9C7] bg-[#FCEBDD]/60 p-5 shadow-sm">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#8F251F]">
                  <ReceiptIndianRupee className="h-4 w-4" />
                  <span>Net Khata Balance Due</span>
                </div>
                <div className="mt-2 text-2xl font-bold text-[#8F251F]">
                  ₹{data.balance.due}
                </div>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-5">
              {/* Order History */}
              <section className="rounded-3xl border border-[#EAD9C7] bg-white p-5 shadow-sm lg:col-span-3">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-base font-bold">
                    <PackageCheck className="h-4 w-4 text-[#8F251F]" />
                    <span>Order History ({data.orders.length})</span>
                  </h2>
                  <Link
                    href="/chat"
                    className="text-xs font-semibold text-[#8F251F] hover:underline"
                  >
                    + New Order
                  </Link>
                </div>
                {data.orders.length === 0 ? (
                  <p className="rounded-2xl bg-[#FFF8EF] p-5 text-center text-xs text-[#8C7A72]">
                    No orders recorded yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {data.orders.map((order) => {
                      const isCancelled = Boolean(order.cancelled_at);
                      const statusLabel = isCancelled
                        ? "Cancelled"
                        : order.status === "delivered"
                        ? "Delivered"
                        : order.status === "confirmed"
                        ? "Confirmed"
                        : "Draft (Pending Approval)";
                      const badgeCls = isCancelled
                        ? "bg-gray-100 text-gray-600"
                        : order.status === "delivered"
                        ? "bg-[#EDF4EC] text-[#2E593F]"
                        : order.status === "confirmed"
                        ? "bg-[#FFF4DC] text-[#A06B14]"
                        : "bg-[#FCEBDD] text-[#8F251F]";

                      return (
                        <div
                          key={order.id}
                          className="rounded-2xl border border-[#EAD9C7] bg-[#FFF8EF]/40 p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold">Order #{order.id}</span>
                              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeCls}`}>
                                {statusLabel}
                              </span>
                            </div>
                            <span className="text-base font-bold text-[#292321]">
                              ₹{order.total}
                            </span>
                          </div>
                          <div className="mt-2 text-xs text-[#5E4A44]">
                            {order.items
                              .map((i) => `${i.qty} ${i.unit} ${i.name}`)
                              .join(" · ")}
                          </div>
                          <div className="mt-2 text-[11px] text-[#8C7A72]">
                            Delivery: {order.deliver_on || "TBD"} · Created:{" "}
                            {order.created_at.slice(0, 10)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Payment & Promise History */}
              <div className="space-y-6 lg:col-span-2">
                <section className="rounded-3xl border border-[#EAD9C7] bg-white p-5 shadow-sm">
                  <h2 className="mb-4 flex items-center gap-2 text-base font-bold">
                    <CheckCircle2 className="h-4 w-4 text-[#47765A]" />
                    <span>Payment History ({data.payments.length})</span>
                  </h2>
                  {data.payments.length === 0 ? (
                    <p className="rounded-2xl bg-[#FFF8EF] p-4 text-center text-xs text-[#8C7A72]">
                      No payments recorded yet.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {data.payments.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/40 px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <div className="font-semibold text-[#292321]">
                              Paid ₹{p.amount}
                            </div>
                            <div className="text-[11px] text-[#8C7A72]">
                              {p.created_at.slice(0, 16).replace("T", " ")}
                              {p.note ? ` · ${p.note}` : ""}
                            </div>
                          </div>
                          <span className="rounded-full bg-[#EDF4EC] px-2 py-0.5 text-[10px] font-semibold text-[#2E593F]">
                            Recorded
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {data.promises.length > 0 && (
                  <section className="rounded-3xl border border-[#EAD9C7] bg-white p-5 shadow-sm">
                    <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
                      <CalendarClock className="h-4 w-4 text-[#D99A3D]" />
                      <span>Payment Promises</span>
                    </h2>
                    <div className="space-y-2">
                      {data.promises.map((pr) => (
                        <div
                          key={pr.id}
                          className="rounded-xl border border-[#EAD9C7] bg-[#FFF4DC]/50 px-3 py-2 text-xs"
                        >
                          <div className="font-semibold text-[#292321]">{pr.note}</div>
                          <div className="mt-0.5 text-[11px] text-[#8C7A72]">
                            Due: {pr.due_date || "Flexible"} · {pr.done ? "Settled" : "Open"}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
