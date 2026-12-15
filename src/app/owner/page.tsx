"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Bell,
  Brain,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShoppingCart,
  Trash2,
  Truck,
  Users,
  X,
} from "lucide-react";
import { OwnerShell } from "@/components/OwnerShell";
import { SalesOverviewChart, type SalesPoint } from "@/components/SalesOverviewChart";
import { ProductThumb } from "@/components/StoreIllustrations";

type Language = "en" | "bn" | "hinglish";

interface OrderItem {
  name: string;
  qty: number;
  unit: string;
  unitPrice?: number | null;
  lineTotal?: number | null;
}

interface OrderRecord {
  id: number;
  customer_id: number;
  customer_name: string;
  customer_phone: string;
  customer_language: Language;
  customer_due: number;
  total: number;
  status: "draft" | "confirmed" | "delivered";
  deliver_on: string | null;
  created_at: string;
  items: OrderItem[];
}

interface DeliveryOrder {
  id: number;
  customer_id: number;
  customer_name: string;
  customer_phone: string;
  customer_due: number;
  total: number;
  deliver_on: string | null;
  is_overdue: boolean;
  items: OrderItem[];
}

interface PromiseRow {
  id: number;
  customer_id: number;
  kind: string;
  due_date: string;
  note: string;
  done: number;
}

interface CollectionItem {
  customer_id: number;
  customer_name: string;
  customer_phone: string;
  customer_language: Language;
  due: number;
  open_promises: PromiseRow[];
}

interface CustomerLedger {
  id: number;
  shop_id: number;
  name: string;
  phone: string;
  language: Language;
  total_billed: number;
  total_paid: number;
  due: number;
}

interface CatalogItem {
  id: number;
  name: string;
  unit: string;
  price_per_unit: number;
}

interface DashboardStats {
  todaySales: number;
  totalOrders: number;
  pendingCount: number;
  outForDeliveryCount: number;
  deliveredCount: number;
  pendingDues: number;
  duesCustomerCount: number;
  pendingDeliveries: number;
  salesOverview: SalesPoint[];
}

interface MemoryRecallState {
  customerId: number;
  customerName: string;
  spaceId: string;
  briefing: string;
  context?: string;
  memories?: Array<{ id: number; text: string; kind: string; date?: string | null }>;
  error?: string;
}

interface ReminderState {
  customerId: number;
  customerName: string;
  due: number;
  language: Language;
  text: string;
  copied: boolean;
}

function statusPill(status: OrderRecord["status"]) {
  if (status === "delivered") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#E3F1E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#2E5E42]">
        <CheckCircle2 className="h-3 w-3" />
        Delivered
      </span>
    );
  }
  if (status === "confirmed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#FDEBD3] px-2.5 py-0.5 text-[11px] font-semibold text-[#9C5714]">
        Out for Delivery
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE9F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#5B4578]">
      Pending
    </span>
  );
}

export default function OwnerDashboardPage() {
  const [mounted, setMounted] = useState(false);
  const [today, setToday] = useState("");
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentOrders, setRecentOrders] = useState<OrderRecord[]>([]);
  const [drafts, setDrafts] = useState<OrderRecord[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryOrder[]>([]);
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [customers, setCustomers] = useState<CustomerLedger[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [draftEdits, setDraftEdits] = useState<
    Record<
      number,
      { total: string; deliverOn: string; paidNow: string; promiseDate: string; promiseNote: string }
    >
  >({});
  const [payAmounts, setPayAmounts] = useState<Record<number, string>>({});
  const [memoryPanel, setMemoryPanel] = useState<MemoryRecallState | null>(null);
  const [memoryLoading, setMemoryLoading] = useState(false);
  const [reminderPanel, setReminderPanel] = useState<ReminderState | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [scaleCustomer, setScaleCustomer] = useState("Rina");
  const [scaleItem, setScaleItem] = useState("Atta");
  const [scaleKg, setScaleKg] = useState("2.5");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/owner?shopId=1");
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Failed to load dashboard." });
        return;
      }
      setToday(data.today || "");
      setStats(data.stats || null);
      setRecentOrders((data.allOrders || []).slice(0, 4));
      setDrafts(data.drafts || []);
      setDeliveries(data.deliveries || []);
      setCollections(data.collections || []);
      setCustomers(data.customers || []);
      setCatalog(data.catalog || []);

      setDraftEdits((prev) => {
        const next = { ...prev };
        for (const d of data.drafts || []) {
          if (!next[d.id]) {
            next[d.id] = {
              total: String(d.total ?? 0),
              deliverOn: d.deliver_on || data.today,
              paidNow: "0",
              promiseDate: "",
              promiseNote: "",
            };
          }
        }
        return next;
      });
    } catch {
      setBanner({ type: "err", text: "Network error loading owner dashboard." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    loadDashboard();
  }, [loadDashboard]);

  async function confirmDraft(draft: OrderRecord) {
    const edit = draftEdits[draft.id];
    const total = Number(edit?.total ?? draft.total);
    const paidAmount = Number(edit?.paidNow ?? 0);
    const deliverOn = edit?.deliverOn || today;
    const promiseDate = edit?.promiseDate?.trim();
    const promiseNote = edit?.promiseNote?.trim();

    setBusyKey(`confirm-${draft.id}`);
    setBanner(null);
    try {
      const res = await fetch(`/api/orders/${draft.id}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          total: Number.isFinite(total) ? total : draft.total,
          deliverOn,
          paidAmount: Number.isFinite(paidAmount) && paidAmount > 0 ? paidAmount : 0,
          paymentPromise:
            promiseDate && promiseNote ? { dueDate: promiseDate, note: promiseNote } : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Could not confirm order." });
        return;
      }
      const warn = data.memoryWarning ? ` (Memory notice: ${data.memoryWarning})` : "";
      setBanner({
        type: "ok",
        text: `Confirmed Order #${draft.id} for ${draft.customer_name}. Remaining due: ₹${data.dueAfter}.${warn}`,
      });
      await loadDashboard();
    } catch {
      setBanner({ type: "err", text: "Failed to confirm order." });
    } finally {
      setBusyKey(null);
    }
  }

  async function markDelivered(orderId: number) {
    setBusyKey(`deliver-${orderId}`);
    setBanner(null);
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "deliver" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Could not mark delivered." });
        return;
      }
      setBanner({ type: "ok", text: `Order #${orderId} marked delivered.` });
      await loadDashboard();
    } catch {
      setBanner({ type: "err", text: "Failed to update delivery." });
    } finally {
      setBusyKey(null);
    }
  }

  async function recordPayment(customerId: number, customerName: string) {
    const amount = Number(payAmounts[customerId] ?? "");
    if (!Number.isFinite(amount) || amount <= 0) {
      setBanner({ type: "err", text: `Enter a valid payment amount for ${customerName}.` });
      return;
    }

    setBusyKey(`pay-${customerId}`);
    setBanner(null);
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId, amount }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Failed to record payment." });
        return;
      }
      setPayAmounts((prev) => ({ ...prev, [customerId]: "" }));
      const warn = data.memoryWarning ? ` (Memory notice: ${data.memoryWarning})` : "";
      setBanner({
        type: "ok",
        text: `Recorded ₹${amount} from ${customerName}. New balance due: ₹${data.dueAfter}.${warn}`,
      });
      await loadDashboard();
    } catch {
      setBanner({ type: "err", text: "Network error recording payment." });
    } finally {
      setBusyKey(null);
    }
  }

  async function openReminder(customerId: number, language?: Language) {
    setBusyKey(`rem-${customerId}`);
    try {
      const res = await fetch("/api/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId, language }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Failed to draft reminder." });
        return;
      }
      setReminderPanel({
        customerId,
        customerName: data.customerName,
        due: data.due,
        language: data.language,
        text: data.draft,
        copied: false,
      });
    } catch {
      setBanner({ type: "err", text: "Could not draft reminder." });
    } finally {
      setBusyKey(null);
    }
  }

  async function inspectMemory(customer: CustomerLedger) {
    setMemoryLoading(true);
    setMemoryPanel({
      customerId: customer.id,
      customerName: customer.name,
      spaceId: `shop_${customer.shop_id}_cust_${customer.id}`,
      briefing: "Loading memory...",
    });
    try {
      const res = await fetch(`/api/memory?shopId=${customer.shop_id}&customerId=${customer.id}`);
      const data = await res.json();
      setMemoryPanel({
        customerId: customer.id,
        customerName: customer.name,
        spaceId: data.spaceId || `shop_${customer.shop_id}_cust_${customer.id}`,
        briefing: data.briefing || "Nothing is known about this customer yet.",
        context: data.context,
        memories: data.memories,
        error: data.error,
      });
    } catch {
      setMemoryPanel((prev) =>
        prev ? { ...prev, error: "Could not reach memory service." } : null
      );
    } finally {
      setMemoryLoading(false);
    }
  }

  async function handleForget(customerId?: number, customerName?: string) {
    const label = customerId ? `${customerName}'s memory space` : "ALL shop memory spaces";
    if (!window.confirm(`Erase ${label} from Geniffy? This cannot be undone.`)) {
      return;
    }

    setBusyKey(customerId ? `forget-${customerId}` : "forget-shop");
    setBanner(null);
    try {
      const res = await fetch("/api/memory", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(customerId ? { shopId: 1, customerId } : { shopId: 1 }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Failed to forget memory." });
        return;
      }
      if (memoryPanel && (!customerId || memoryPanel.customerId === customerId)) {
        setMemoryPanel(null);
      }
      setBanner({
        type: "ok",
        text: `Erased ${data.erasedSpaces?.join(", ") || label}.`,
      });
    } catch {
      setBanner({ type: "err", text: "Network error calling forget()." });
    } finally {
      setBusyKey(null);
    }
  }

  async function simulateScale() {
    const kg = Number(scaleKg);
    if (!Number.isFinite(kg) || kg <= 0) {
      setBanner({ type: "err", text: "Enter a valid positive weight in kg." });
      return;
    }

    setBusyKey("scale-sim");
    setBanner(null);
    try {
      const res = await fetch("/api/scale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId: 1,
          customer: scaleCustomer,
          item: scaleItem,
          kg,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Scale simulation failed." });
        return;
      }
      setBanner({
        type: "ok",
        text: `Scale reading recorded: ${kg} kg ${scaleItem} for ${data.customer.name} -> Draft #${data.draftOrder.id} (₹${data.draftOrder.total}).`,
      });
      await loadDashboard();
    } catch {
      setBanner({ type: "err", text: "Network error calling /api/scale." });
    } finally {
      setBusyKey(null);
    }
  }

  if (!mounted) {
    return (
      <OwnerShell activeNav="dashboard">
        <div className="p-6 text-sm text-[#6E5F58]">Loading Owner Khata Dashboard...</div>
      </OwnerShell>
    );
  }

  const displayDate = today
    ? new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date(`${today}T12:00:00+05:30`))
    : "Today";

  return (
    <OwnerShell activeNav="dashboard">
      <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
        {/* Top Greeting Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#292321] sm:text-3xl">
              শুভ সকাল, দোকানদার বাবু!
            </h1>
            <p className="mt-1 text-sm text-[#6E5F58]">
              আজকের হিসাব দেখে নিন এক নজরে। · Live SQLite ledger &amp; Geniffy memory.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#EAD9C7] bg-white px-3.5 py-2 text-xs font-semibold text-[#292321] shadow-xs">
              <Calendar className="h-3.5 w-3.5 text-[#8F251F]" />
              <span>{displayDate}</span>
            </div>

            <button
              type="button"
              onClick={loadDashboard}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#EAD9C7] bg-white px-3.5 py-2 text-xs font-semibold text-[#292321] shadow-xs transition hover:bg-[#FCEBDD]/60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>

            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#8F251F] text-xs font-bold text-[#FFF8EF] shadow-xs">
              DB
            </div>
          </div>
        </div>

        {banner && (
          <div
            className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm shadow-xs ${
              banner.type === "ok"
                ? "border-[#47765A]/30 bg-[#E3F1E8] text-[#234732]"
                : "border-rose-300 bg-rose-50 text-rose-900"
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="rounded p-1 hover:bg-black/5"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* 4 KPI Stat Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {/* Today's Sales */}
          <div className="rounded-2xl bg-gradient-to-br from-[#8F251F] to-[#6E1813] p-5 text-[#FFF8EF] shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#FCEBDD]/85">আজকের বিক্রি</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
                <BarChart3 className="h-4 w-4 text-[#FCEBDD]" />
              </span>
            </div>
            <div className="mt-3 text-3xl font-extrabold">₹{stats?.todaySales ?? 0}</div>
            <div className="mt-1 text-xs text-[#FCEBDD]/80">Today&apos;s Sales (SQL verified)</div>
          </div>

          {/* Total Orders */}
          <div className="rounded-2xl border border-[#EAD9C7] bg-[#FCEBDD]/75 p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#6E5F58]">মোট অর্ডার</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#8F251F]">
                <ShoppingCart className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-3 text-3xl font-extrabold text-[#292321]">
              {stats?.totalOrders ?? 0}
            </div>
            <div className="mt-1 text-xs font-medium text-[#47765A]">
              {stats?.pendingCount ?? 0} drafts awaiting approval
            </div>
          </div>

          {/* Pending Dues */}
          <div className="rounded-2xl border border-[#D4E6D9] bg-[#E8F2EB] p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#3C5C49]">পেন্ডিং ডিউস</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#47765A]">
                <Users className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-3 text-3xl font-extrabold text-[#292321]">
              ₹{stats?.pendingDues ?? 0}
            </div>
            <div className="mt-1 text-xs text-[#47765A]">
              Across {stats?.duesCustomerCount ?? 0} customers
            </div>
          </div>

          {/* Pending Deliveries */}
          <div className="rounded-2xl border border-[#D7E2EE] bg-[#EAF1F8] p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#455A70]">আজকের ডেলিভারি</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#356396]">
                <Truck className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-3 text-3xl font-extrabold text-[#292321]">
              {stats?.pendingDeliveries ?? 0}
            </div>
            <div className="mt-1 text-xs text-[#455A70]">Pending deliveries today</div>
          </div>
        </section>

        {/* Middle Row: Sales Overview Chart + Recent Orders */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-[#EAD9C7] bg-white p-5 shadow-xs lg:col-span-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#292321]">Sales Overview</h2>
              <span className="rounded-full border border-[#EAD9C7] bg-[#FFF8EF] px-3 py-1 text-xs font-medium text-[#6E5F58]">
                Last 7 Days
              </span>
            </div>
            <SalesOverviewChart data={stats?.salesOverview || []} />
          </div>

          <div className="rounded-2xl border border-[#EAD9C7] bg-white p-5 shadow-xs lg:col-span-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#292321]">Recent Orders</h2>
              <Link
                href="/owner/orders"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#8F251F] hover:underline"
              >
                <span>View All</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {recentOrders.length === 0 ? (
              <p className="py-6 text-sm text-[#6E5F58]">No orders recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#F4E8DA]">
                {recentOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FCEBDD] text-xs font-bold text-[#8F251F]">
                        {ord.customer_name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[#292321]">
                          <span className="mr-1.5 text-xs font-medium text-[#6E5F58]">
                            #{ord.id}
                          </span>
                          {ord.customer_name}
                        </div>
                        <div className="truncate text-xs text-[#6E5F58]">
                          {ord.items.map((i) => `${i.qty} ${i.unit} ${i.name}`).join(", ")}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="text-sm font-bold text-[#8F251F]">₹{ord.total}</span>
                      {statusPill(ord.status)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Customer Dues Notification Bar */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#EAD9C7] bg-[#FCEBDD]/65 px-5 py-4 shadow-xs">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#8F251F]/10 text-[#8F251F]">
              <Bell className="h-5 w-5" />
            </span>
            <div>
              <div className="text-sm font-bold text-[#292321]">
                {stats?.duesCustomerCount ?? 0} জন গ্রাহকের বাকি আছে
              </div>
              <div className="text-xs text-[#6E5F58]">
                Total ₹{stats?.pendingDues ?? 0} pending across customer khata accounts.
              </div>
            </div>
          </div>
          <a
            href="#collections"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#8F251F] px-4 py-2 text-xs font-semibold text-[#FFF8EF] transition hover:bg-[#741C17]"
          >
            <span>View Dues</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </a>
        </section>

        {/* Drafts Awaiting Owner Approval */}
        <section
          id="drafts"
          className="rounded-2xl border border-[#EAD9C7] bg-white p-5 shadow-xs"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5 text-[#8F251F]" />
              <h2 className="text-lg font-bold text-[#292321]">
                Drafts Awaiting Owner Approval ({drafts.length})
              </h2>
            </div>
            <span className="text-xs text-[#6E5F58]">
              AI drafts · Owner verifies &amp; confirms before saving to Geniffy memory
            </span>
          </div>

          {drafts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#EAD9C7] bg-[#FFF8EF] p-6 text-center text-sm text-[#6E5F58]">
              No pending drafts right now. Simulate a customer message in{" "}
              <Link href="/chat" className="font-semibold text-[#8F251F] underline">
                Chat Order
              </Link>
              .
            </div>
          ) : (
            <div className="space-y-4">
              {drafts.map((draft) => {
                const edit = draftEdits[draft.id] || {
                  total: String(draft.total),
                  deliverOn: draft.deliver_on || today,
                  paidNow: "0",
                  promiseDate: "",
                  promiseNote: "",
                };

                return (
                  <div
                    key={draft.id}
                    className="rounded-2xl border border-[#EAD9C7] bg-[#FFF8EF]/70 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-base font-bold text-[#292321]">
                          Draft #{draft.id} · {draft.customer_name}
                        </span>
                        <span className="ml-2 text-xs text-[#6E5F58]">
                          ({draft.customer_phone} · {draft.customer_language.toUpperCase()})
                        </span>
                      </div>
                      <span
                        className={`rounded-full px-3 py-0.5 text-xs font-bold ${
                          draft.customer_due > 0
                            ? "bg-rose-100 text-rose-800"
                            : "bg-[#E3F1E8] text-[#2E5E42]"
                        }`}
                      >
                        Due ₹{draft.customer_due}
                      </span>
                    </div>

                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {draft.items.map((item, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between rounded-xl border border-[#EAD9C7] bg-white px-3 py-2 text-sm"
                        >
                          <div className="flex items-center gap-2.5">
                            <ProductThumb name={item.name} size="sm" />
                            <div>
                              <div className="font-semibold text-[#292321]">{item.name}</div>
                              <div className="text-xs text-[#6E5F58]">
                                {item.qty} {item.unit}
                              </div>
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-[#8F251F]">
                            {item.lineTotal != null ? `₹${item.lineTotal}` : "Set price"}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-5">
                      <label className="text-xs font-medium text-[#6E5F58]">
                        Order Total (₹)
                        <input
                          type="number"
                          value={edit.total}
                          onChange={(e) =>
                            setDraftEdits((prev) => ({
                              ...prev,
                              [draft.id]: { ...edit, total: e.target.value },
                            }))
                          }
                          className="mt-1 w-full rounded-xl border border-[#EAD9C7] bg-white px-3 py-1.5 text-sm text-[#292321]"
                        />
                      </label>

                      <label className="text-xs font-medium text-[#6E5F58]">
                        Paid Now (₹)
                        <input
                          type="number"
                          value={edit.paidNow}
                          onChange={(e) =>
                            setDraftEdits((prev) => ({
                              ...prev,
                              [draft.id]: { ...edit, paidNow: e.target.value },
                            }))
                          }
                          className="mt-1 w-full rounded-xl border border-[#EAD9C7] bg-white px-3 py-1.5 text-sm text-[#292321]"
                        />
                      </label>

                      <label className="text-xs font-medium text-[#6E5F58]">
                        Deliver On
                        <input
                          type="date"
                          value={edit.deliverOn}
                          onChange={(e) =>
                            setDraftEdits((prev) => ({
                              ...prev,
                              [draft.id]: { ...edit, deliverOn: e.target.value },
                            }))
                          }
                          className="mt-1 w-full rounded-xl border border-[#EAD9C7] bg-white px-3 py-1.5 text-sm text-[#292321]"
                        />
                      </label>

                      <label className="text-xs font-medium text-[#6E5F58]">
                        Promise Date
                        <input
                          type="date"
                          value={edit.promiseDate}
                          onChange={(e) =>
                            setDraftEdits((prev) => ({
                              ...prev,
                              [draft.id]: { ...edit, promiseDate: e.target.value },
                            }))
                          }
                          className="mt-1 w-full rounded-xl border border-[#EAD9C7] bg-white px-3 py-1.5 text-sm text-[#292321]"
                        />
                      </label>

                      <label className="text-xs font-medium text-[#6E5F58]">
                        Promise Note
                        <input
                          type="text"
                          placeholder="e.g. Pay Friday"
                          value={edit.promiseNote}
                          onChange={(e) =>
                            setDraftEdits((prev) => ({
                              ...prev,
                              [draft.id]: { ...edit, promiseNote: e.target.value },
                            }))
                          }
                          className="mt-1 w-full rounded-xl border border-[#EAD9C7] bg-white px-3 py-1.5 text-sm text-[#292321]"
                        />
                      </label>
                    </div>

                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        disabled={busyKey === `confirm-${draft.id}`}
                        onClick={() => confirmDraft(draft)}
                        className="inline-flex items-center gap-2 rounded-full bg-[#8F251F] px-5 py-2 text-xs font-semibold text-[#FFF8EF] transition hover:bg-[#741C17] disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>
                          {busyKey === `confirm-${draft.id}`
                            ? "Confirming & Remembering..."
                            : "Confirm Order"}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Deliveries & Collections */}
        <section id="collections" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#EAD9C7] bg-white p-5 shadow-xs">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-[#292321]">
              <Truck className="h-5 w-5 text-[#47765A]" />
              <span>Today&apos;s Deliveries ({deliveries.length})</span>
            </h2>
            {deliveries.length === 0 ? (
              <p className="text-sm text-[#6E5F58]">No pending deliveries for today.</p>
            ) : (
              <div className="space-y-3">
                {deliveries.map((del) => (
                  <div
                    key={del.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/50 p-3.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#292321]">{del.customer_name}</span>
                        <span className="text-xs text-[#6E5F58]">Order #{del.id}</span>
                        {del.is_overdue && (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                            Overdue ({del.deliver_on})
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-[#6E5F58]">
                        {del.items.map((i) => `${i.qty} ${i.unit} ${i.name}`).join(", ")} · ₹
                        {del.total}
                      </div>
                      {del.customer_due > 0 && (
                        <div className="mt-1 text-xs font-semibold text-[#8F251F]">
                          Collectible Due: ₹{del.customer_due}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={busyKey === `deliver-${del.id}`}
                      onClick={() => markDelivered(del.id)}
                      className="rounded-full bg-[#47765A] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#3A614A] disabled:opacity-50"
                    >
                      {busyKey === `deliver-${del.id}` ? "Saving..." : "Mark Delivered"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#EAD9C7] bg-white p-5 shadow-xs">
            <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-[#292321]">
              <Bell className="h-5 w-5 text-[#D99A3D]" />
              <span>Today&apos;s Collections ({collections.length})</span>
            </h2>
            {collections.length === 0 ? (
              <p className="text-sm text-[#6E5F58]">All customer dues are settled.</p>
            ) : (
              <div className="space-y-3">
                {collections.map((col) => (
                  <div
                    key={col.customer_id}
                    className="rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/50 p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-bold text-[#292321]">{col.customer_name}</span>
                        <span className="ml-2 text-xs text-[#6E5F58]">{col.customer_phone}</span>
                      </div>
                      <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800">
                        Due ₹{col.due}
                      </span>
                    </div>

                    {col.open_promises.length > 0 && (
                      <div className="mt-1.5 space-y-0.5 text-xs font-medium text-[#9C5714]">
                        {col.open_promises.map((p) => (
                          <div key={p.id}>
                            Promise ({p.due_date}): {p.note}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        placeholder="₹ amount"
                        value={payAmounts[col.customer_id] ?? ""}
                        onChange={(e) =>
                          setPayAmounts((prev) => ({
                            ...prev,
                            [col.customer_id]: e.target.value,
                          }))
                        }
                        className="w-28 rounded-xl border border-[#EAD9C7] bg-white px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busyKey === `pay-${col.customer_id}`}
                        onClick={() => recordPayment(col.customer_id, col.customer_name)}
                        className="rounded-full bg-[#292321] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-black disabled:opacity-50"
                      >
                        {busyKey === `pay-${col.customer_id}` ? "Saving..." : "Record Payment"}
                      </button>
                      <button
                        type="button"
                        onClick={() => openReminder(col.customer_id)}
                        className="rounded-full border border-[#D99A3D] bg-[#FFF4DC] px-3.5 py-1.5 text-xs font-semibold text-[#7A4F0B] hover:bg-[#FCEBDD]"
                      >
                        Draft Reminder
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Customer Khata, Geniffy Memory & Reminders (#customers) */}
        <section
          id="customers"
          className="rounded-2xl border border-[#EAD9C7] bg-white p-5 shadow-xs"
        >
          <h2 className="mb-3 text-lg font-bold text-[#292321]">
            Customer Khata, Geniffy Memory &amp; Reminders
          </h2>

          {/* Mobile Responsive Cards */}
          <div className="space-y-3 md:hidden">
            {customers.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border border-[#EAD9C7] bg-[#FFF8EF]/65 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-[#292321]">{c.name}</div>
                    <div className="text-xs text-[#6E5F58]">
                      {c.phone} · {c.language.toUpperCase()}
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      c.due > 0
                        ? "bg-rose-100 text-[#8F251F]"
                        : "bg-[#E3F1E8] text-[#47765A]"
                    }`}
                  >
                    Due ₹{c.due}
                  </span>
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-xl bg-white px-3 py-2 text-xs">
                  <div>
                    <span className="text-[#6E5F58]">Billed: </span>
                    <span className="font-semibold text-[#292321]">₹{c.total_billed}</span>
                  </div>
                  <div>
                    <span className="text-[#6E5F58]">Paid: </span>
                    <span className="font-semibold text-[#292321]">₹{c.total_paid}</span>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => openReminder(c.id)}
                    className="rounded-full border border-[#D99A3D] bg-[#FFF4DC] px-3 py-1 text-xs font-semibold text-[#7A4F0B]"
                  >
                    Draft reminder
                  </button>
                  <button
                    type="button"
                    onClick={() => inspectMemory(c)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#47765A]/40 bg-[#E8F2EB] px-3 py-1 text-xs font-semibold text-[#2E5E42]"
                  >
                    <Brain className="h-3 w-3" />
                    <span>Memory</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyKey === `forget-${c.id}`}
                    onClick={() => handleForget(c.id, c.name)}
                    className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-800 disabled:opacity-50"
                  >
                    Forget
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#EAD9C7] text-xs uppercase text-[#6E5F58]">
                  <th className="py-2.5 pr-4">Customer</th>
                  <th className="py-2.5 pr-4">Lang</th>
                  <th className="py-2.5 pr-4">Billed</th>
                  <th className="py-2.5 pr-4">Paid</th>
                  <th className="py-2.5 pr-4">Due</th>
                  <th className="py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4E8DA]">
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 pr-4">
                      <div className="font-bold text-[#292321]">{c.name}</div>
                      <div className="text-xs text-[#6E5F58]">{c.phone}</div>
                    </td>
                    <td className="py-3 pr-4 text-xs font-semibold uppercase text-[#6E5F58]">
                      {c.language}
                    </td>
                    <td className="py-3 pr-4">₹{c.total_billed}</td>
                    <td className="py-3 pr-4">₹{c.total_paid}</td>
                    <td className="py-3 pr-4">
                      <span
                        className={`font-bold ${
                          c.due > 0 ? "text-[#8F251F]" : "text-[#47765A]"
                        }`}
                      >
                        ₹{c.due}
                      </span>
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => openReminder(c.id)}
                          className="rounded-full border border-[#D99A3D] bg-[#FFF4DC] px-3 py-1 text-xs font-semibold text-[#7A4F0B] hover:bg-[#FCEBDD]"
                        >
                          Draft reminder
                        </button>
                        <button
                          type="button"
                          onClick={() => inspectMemory(c)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#47765A]/40 bg-[#E8F2EB] px-3 py-1 text-xs font-semibold text-[#2E5E42] hover:bg-[#D8EBDD]"
                        >
                          <Brain className="h-3 w-3" />
                          <span>What do you remember?</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `forget-${c.id}`}
                          onClick={() => handleForget(c.id, c.name)}
                          className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                        >
                          Forget
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Editable Reminder Panel */}
        {reminderPanel && (
          <section className="rounded-2xl border border-[#D99A3D] bg-[#FFF4DC] p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#292321]">
                  Editable Payment Reminder · {reminderPanel.customerName} (Due ₹
                  {reminderPanel.due})
                </h3>
                <p className="text-xs text-[#6E5F58]">
                  Never auto-sent. Edit text and copy to WhatsApp.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {(["en", "bn", "hinglish"] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => openReminder(reminderPanel.customerId, lang)}
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      reminderPanel.language === lang
                        ? "bg-[#8F251F] text-white"
                        : "border border-[#EAD9C7] bg-white text-[#292321]"
                    }`}
                  >
                    {lang.toUpperCase()}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setReminderPanel(null)}
                  className="ml-2 text-xs font-medium text-[#6E5F58] hover:text-[#292321]"
                >
                  Close
                </button>
              </div>
            </div>

            <textarea
              rows={3}
              value={reminderPanel.text}
              onChange={(e) =>
                setReminderPanel((prev) =>
                  prev ? { ...prev, text: e.target.value, copied: false } : null
                )
              }
              className="mt-3 w-full rounded-xl border border-[#EAD9C7] bg-white p-3 text-sm text-[#292321] focus:border-[#8F251F] focus:outline-none"
            />

            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(reminderPanel.text);
                  setReminderPanel((prev) => (prev ? { ...prev, copied: true } : null));
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#8F251F] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#741C17]"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{reminderPanel.copied ? "Copied!" : "Copy Reminder"}</span>
              </button>
            </div>
          </section>
        )}

        {/* Geniffy "What do you remember?" Inspector */}
        {memoryPanel && (
          <section className="rounded-2xl border border-[#47765A]/40 bg-[#E8F2EB]/60 p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#292321]">
                  What do you remember? · {memoryPanel.customerName}
                </h3>
                <p className="text-xs text-[#47765A]">
                  Geniffy Space:{" "}
                  <code className="rounded bg-white px-1.5 py-0.5">{memoryPanel.spaceId}</code>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMemoryPanel(null)}
                className="text-xs font-medium text-[#6E5F58] hover:text-[#292321]"
              >
                Close
              </button>
            </div>

            {memoryLoading ? (
              <p className="mt-3 text-sm text-[#6E5F58]">
                Fetching Geniffy briefing &amp; context...
              </p>
            ) : (
              <div className="mt-3 space-y-3 text-sm">
                {memoryPanel.error && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                    {memoryPanel.error}
                  </div>
                )}

                <div className="rounded-xl border border-[#D4E6D9] bg-white p-3.5">
                  <div className="text-xs font-semibold uppercase text-[#47765A]">
                    Briefing Output (briefing)
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[#292321]">{memoryPanel.briefing}</p>
                </div>

                {memoryPanel.context && (
                  <div className="rounded-xl border border-[#D4E6D9] bg-white p-3.5">
                    <div className="text-xs font-semibold uppercase text-[#47765A]">
                      Context Output (context)
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-[#292321]">{memoryPanel.context}</p>
                  </div>
                )}

                {memoryPanel.memories && memoryPanel.memories.length > 0 && (
                  <div className="rounded-xl border border-[#D4E6D9] bg-white p-3.5">
                    <div className="text-xs font-semibold uppercase text-[#47765A]">
                      Learned Memories ({memoryPanel.memories.length})
                    </div>
                    <ul className="mt-1.5 space-y-1 text-xs text-[#6E5F58]">
                      {memoryPanel.memories.map((m) => (
                        <li key={m.id}>
                          <span className="font-mono text-[#8F251F]">#{m.id}</span> [{m.kind}]{" "}
                          {m.text}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Products & Smart Scale Simulator (#products) */}
        <section
          id="products"
          className="grid grid-cols-1 gap-6 lg:grid-cols-12"
        >
          <div className="rounded-2xl border border-[#EAD9C7] bg-white p-5 shadow-xs lg:col-span-6">
            <h2 className="mb-3 text-base font-bold text-[#292321]">
              Shop Catalog Rates ({catalog.length} items)
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {catalog.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/60 px-3 py-2"
                >
                  <div className="flex items-center gap-2.5">
                    <ProductThumb name={item.name} size="sm" />
                    <div>
                      <div className="text-xs font-bold text-[#292321]">{item.name}</div>
                      <div className="text-[11px] text-[#6E5F58]">per {item.unit}</div>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-[#8F251F]">₹{item.price_per_unit}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#EAD9C7] bg-white p-5 shadow-xs lg:col-span-6">
            <div className="mb-3 flex items-center gap-2">
              <Scale className="h-5 w-5 text-[#8F251F]" />
              <div>
                <h2 className="text-base font-bold text-[#292321]">
                  Smart Scale Simulator (ESP32 + HX711)
                </h2>
                <p className="text-xs text-[#6E5F58]">
                  POSTs <code>{`{ customer, item, kg }`}</code> to <code>/api/scale</code> for loose
                  goods.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <select
                value={scaleCustomer}
                onChange={(e) => setScaleCustomer(e.target.value)}
                aria-label="Scale customer"
                className="rounded-xl border border-[#EAD9C7] bg-[#FFF8EF] px-3 py-2 text-sm"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={scaleItem}
                onChange={(e) => setScaleItem(e.target.value)}
                placeholder="Item (e.g. Atta)"
                className="rounded-xl border border-[#EAD9C7] bg-[#FFF8EF] px-3 py-2 text-sm"
              />
              <input
                type="number"
                step="0.1"
                value={scaleKg}
                onChange={(e) => setScaleKg(e.target.value)}
                placeholder="kg"
                className="rounded-xl border border-[#EAD9C7] bg-[#FFF8EF] px-3 py-2 text-sm"
              />
            </div>

            <div className="mt-3 flex justify-end">
              <button
                type="button"
                disabled={busyKey === "scale-sim"}
                onClick={simulateScale}
                className="rounded-full bg-[#292321] px-4 py-2 text-xs font-semibold text-white hover:bg-black disabled:opacity-50"
              >
                {busyKey === "scale-sim" ? "Weighing..." : "Simulate Scale"}
              </button>
            </div>
          </div>
        </section>

        {/* Account, Settings & Help */}
        <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div id="account" className="rounded-2xl border border-[#EAD9C7] bg-white p-5 shadow-xs">
            <h3 className="text-sm font-bold text-[#292321]">Shop Account</h3>
            <p className="mt-1 text-xs text-[#6E5F58]">
              Mudi-Fied Kirana · Shop #1 · Salt Lake, Kolkata. Memory spaces grouped under{" "}
              <code>shop_1_cust_*</code>.
            </p>
          </div>

          <div id="settings" className="rounded-2xl border border-[#EAD9C7] bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#292321]">
              <ShieldAlert className="h-4 w-4 text-[#8F251F]" />
              <span>Privacy &amp; Memory Reset</span>
            </h3>
            <p className="mt-1 text-xs text-[#6E5F58]">
              Erase all Geniffy memory spaces belonging to Shop #1.
            </p>
            <button
              type="button"
              disabled={busyKey === "forget-shop"}
              onClick={() => handleForget()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{busyKey === "forget-shop" ? "Erasing..." : "Forget Shop Data"}</span>
            </button>
          </div>

          <div id="help" className="rounded-2xl border border-[#EAD9C7] bg-white p-5 shadow-xs">
            <h3 className="text-sm font-bold text-[#292321]">Help &amp; Support</h3>
            <p className="mt-1 text-xs text-[#6E5F58]">
              Need help with Digital Khata? Call +91 90000 00000 or manage orders in{" "}
              <Link href="/owner/orders" className="font-semibold text-[#8F251F] underline">
                Orders
              </Link>
              .
            </p>
          </div>
        </section>
      </main>
    </OwnerShell>
  );
}
