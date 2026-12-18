"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Filter,
  Package,
  Search,
  Truck,
  X,
} from "lucide-react";
import { OwnerShell } from "@/components/OwnerShell";
import { ProductThumb } from "@/components/StoreIllustrations";
import { useIsMounted } from "@/lib/use-is-mounted";

type OrderStatus = "draft" | "confirmed" | "delivered";
type StatusTab = "all" | OrderStatus | "cancelled";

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
  customer_language: "en" | "bn" | "hinglish";
  customer_due: number;
  total: number;
  discount?: number;
  status: OrderStatus;
  deliver_on: string | null;
  cancelled_at?: string | null;
  created_at: string;
  items: OrderItem[];
}

function formatOrderTimestamp(createdAt: string): string {
  const iso = createdAt.includes("T") ? createdAt : `${createdAt.replace(" ", "T")}Z`;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return createdAt;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

function StatusBadge({ status, cancelledAt }: { status: OrderStatus; cancelledAt?: string | null }) {
  if (cancelledAt) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-stone-200 px-3 py-1 text-xs font-semibold text-stone-700">
        Cancelled
      </span>
    );
  }
  if (status === "delivered") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#E3F1E8] px-3 py-1 text-xs font-semibold text-[#2E5E42]">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Delivered
      </span>
    );
  }
  if (status === "confirmed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#FDEBD3] px-3 py-1 text-xs font-semibold text-[#9C5714]">
        <Truck className="h-3.5 w-3.5" />
        Out for Delivery
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE9F6] px-3 py-1 text-xs font-semibold text-[#5B4578]">
      <Clock className="h-3.5 w-3.5" />
      Pending
    </span>
  );
}

export default function OrderManagementPage() {
  const mounted = useIsMounted();
  const [today, setToday] = useState("");
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [tab, setTab] = useState<StatusTab>("all");
  const [search, setSearch] = useState("");
  const [extraFilter, setExtraFilter] = useState<"all" | "today" | "with_due">("all");
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);

  // Confirm draft form inside Details drawer (server always computes total from catalog - discount)
  const [confirmDiscount, setConfirmDiscount] = useState("0");
  const [confirmPaid, setConfirmPaid] = useState("0");
  const [confirmDeliverOn, setConfirmDeliverOn] = useState("");
  const [confirmPromiseDate, setConfirmPromiseDate] = useState("");
  const [confirmPromiseNote, setConfirmPromiseNote] = useState("");
  const [busy, setBusy] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/owner");
      if (res.status === 401 || res.status === 403) {
        setNeedsAuth(true);
        setLoading(false);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to load orders.");
        return;
      }
      setNeedsAuth(false);
      setToday(data.today || "");
      setOrders(data.allOrders || []);
      setSelectedOrder((prev) => {
        if (!prev) return null;
        return (data.allOrders || []).find((o: OrderRecord) => o.id === prev.id) || null;
      });
    } catch {
      setError("Network error loading orders.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void loadOrders();
    });
  }, [loadOrders]);

  function openDetails(order: OrderRecord) {
    setSelectedOrder(order);
    setConfirmDiscount(String(order.discount ?? 0));
    setConfirmPaid("0");
    setConfirmDeliverOn(order.deliver_on || today);
    setConfirmPromiseDate("");
    setConfirmPromiseNote("");
  }

  async function handleConfirmOrder(order: OrderRecord) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const discount = Number(confirmDiscount);
      const paidAmount = Number(confirmPaid);
      const res = await fetch(`/api/orders/${order.id}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          discount: Number.isFinite(discount) && discount >= 0 ? discount : 0,
          deliverOn: confirmDeliverOn || today,
          paidAmount: Number.isFinite(paidAmount) && paidAmount > 0 ? paidAmount : 0,
          paymentPromise:
            confirmPromiseDate && confirmPromiseNote
              ? { dueDate: confirmPromiseDate, note: confirmPromiseNote }
              : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not confirm order.");
        return;
      }
      setNotice(`Confirmed Order #${order.id} for ${order.customer_name}. Server Total: ₹${data.order?.total ?? order.total}. Due: ₹${data.dueAfter}.`);
      await loadOrders();
    } catch {
      setError("Network error confirming order.");
    } finally {
      setBusy(false);
    }
  }

  async function handleMarkDelivered(order: OrderRecord) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "deliver" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not update order.");
        return;
      }
      setNotice(`Order #${order.id} marked Delivered.`);
      await loadOrders();
    } catch {
      setError("Network error marking order delivered.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelOrder(order: OrderRecord) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", reason: "Cancelled by shop owner" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not cancel order.");
        return;
      }
      setNotice(`Order #${order.id} cancelled cleanly.`);
      await loadOrders();
    } catch {
      setError("Network error cancelling order.");
    } finally {
      setBusy(false);
    }
  }

  const counts = useMemo(() => {
    return {
      all: orders.length,
      draft: orders.filter((o) => !o.cancelled_at && o.status === "draft").length,
      confirmed: orders.filter((o) => !o.cancelled_at && o.status === "confirmed").length,
      delivered: orders.filter((o) => !o.cancelled_at && o.status === "delivered").length,
      cancelled: orders.filter((o) => Boolean(o.cancelled_at)).length,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (tab === "cancelled") {
        if (!o.cancelled_at) return false;
      } else if (tab !== "all") {
        if (o.cancelled_at || o.status !== tab) return false;
      }
      if (extraFilter === "today" && today && o.deliver_on !== today) return false;
      if (extraFilter === "with_due" && o.customer_due <= 0) return false;
      if (!q) return true;
      const itemsMatch = o.items.some((i) => i.name.toLowerCase().includes(q));
      return (
        String(o.id).includes(q) ||
        o.customer_name.toLowerCase().includes(q) ||
        o.customer_phone.toLowerCase().includes(q) ||
        itemsMatch
      );
    });
  }, [orders, tab, extraFilter, today, search]);

  if (!mounted) {
    return (
      <OwnerShell activeNav="orders">
        <div className="p-6 text-sm text-[#6E5F58]">Loading Orders...</div>
      </OwnerShell>
    );
  }

  return (
    <OwnerShell activeNav="orders">
      <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FCEBDD] text-[#8F251F]">
              <Package className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-[#292321]">Orders</h1>
              <p className="text-sm text-[#6E5F58]">Track and manage all orders</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-full border border-[#EAD9C7] bg-white px-3.5 py-2 shadow-xs focus-within:border-[#8F251F]">
              <Search className="h-4 w-4 text-[#6E5F58]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search orders..."
                aria-label="Search orders"
                className="w-44 bg-transparent text-sm text-[#292321] placeholder:text-[#6E5F58]/70 focus:outline-none sm:w-56"
              />
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#EAD9C7] bg-white px-3.5 py-2 text-xs font-semibold text-[#292321] shadow-xs">
              <Filter className="h-3.5 w-3.5 text-[#8F251F]" />
              <select
                value={extraFilter}
                onChange={(e) => setExtraFilter(e.target.value as "all" | "today" | "with_due")}
                aria-label="Filter orders"
                className="bg-transparent text-xs font-semibold focus:outline-none"
              >
                <option value="all">Filter: All</option>
                <option value="today">Delivery: Today</option>
                <option value="with_due">Customer Due &gt; ₹0</option>
              </select>
            </div>
          </div>
        </div>

        {/* Status Tabs */}
        {needsAuth ? (
          <div className="rounded-2xl border border-[#EAD9C7] bg-white p-8 text-center shadow-xs">
            <h2 className="text-lg font-bold text-[#292321]">Owner Sign In Required</h2>
            <p className="mt-1 text-sm text-[#6E5F58]">
              Sign in with your shop owner account to view and confirm orders.
            </p>
            <Link
              href="/login?next=/owner/orders"
              className="mt-4 inline-flex rounded-full bg-[#8F251F] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#741C17]"
            >
              Sign In as Owner
            </Link>
          </div>
        ) : (
        <>
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "all", label: `All (${counts.all})` },
              { id: "draft", label: `Pending (${counts.draft})` },
              { id: "confirmed", label: `Out for Delivery (${counts.confirmed})` },
              { id: "delivered", label: `Delivered (${counts.delivered})` },
              ...(counts.cancelled > 0
                ? [{ id: "cancelled" as const, label: `Cancelled (${counts.cancelled})` }]
                : []),
            ] as const
          ).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-[#8F251F] text-[#FFF8EF] shadow-xs"
                    : "border border-[#EAD9C7] bg-white text-[#292321] hover:bg-[#FCEBDD]/60"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {notice && (
          <div className="rounded-2xl border border-[#47765A]/30 bg-[#E3F1E8] px-4 py-3 text-sm text-[#234732]">
            {notice}
          </div>
        )}
        {error && (
          <div className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900">
            {error}
          </div>
        )}

        {/* Orders Table */}
        <section className="overflow-hidden rounded-2xl border border-[#EAD9C7] bg-white shadow-xs">
          {loading ? (
            <div className="p-8 text-center text-sm text-[#6E5F58]">Loading orders...</div>
          ) : filteredOrders.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#6E5F58]">
              No orders found for the current filter.
            </div>
          ) : (
            <>
              {/* Mobile Responsive Cards */}
              <div className="divide-y divide-[#F4E8DA] md:hidden">
                {filteredOrders.map((order) => (
                  <div key={order.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FCEBDD] text-xs font-bold text-[#8F251F]">
                          {order.customer_name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="text-sm font-bold text-[#292321]">
                            #{order.id} · {order.customer_name}
                          </div>
                          <div className="text-xs text-[#6E5F58]">
                            {order.customer_phone} · {formatOrderTimestamp(order.created_at)}
                          </div>
                        </div>
                      </div>
                      <StatusBadge status={order.status} cancelledAt={order.cancelled_at} />
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div>
                        <span className="text-base font-extrabold text-[#292321]">
                          ₹{order.total}
                        </span>
                        {order.customer_due > 0 && (
                          <span className="ml-2 text-xs font-semibold text-[#8F251F]">
                            (Due ₹{order.customer_due})
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => openDetails(order)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#EAD9C7] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#292321]"
                      >
                        <span>View</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                <thead className="border-b border-[#EAD9C7] bg-[#FFF8EF] text-xs font-semibold uppercase tracking-wide text-[#6E5F58]">
                  <tr>
                    <th className="px-5 py-3.5">Order ID</th>
                    <th className="px-5 py-3.5">Customer</th>
                    <th className="px-5 py-3.5">Amount</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F4E8DA]">
                  {filteredOrders.map((order) => (
                    <tr key={order.id} className="transition hover:bg-[#FFF8EF]/60">
                      <td className="px-5 py-4 align-middle">
                        <div className="font-bold text-[#292321]">#{order.id}</div>
                        <div className="text-xs text-[#6E5F58]">
                          {formatOrderTimestamp(order.created_at)}
                        </div>
                      </td>

                      <td className="px-5 py-4 align-middle">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FCEBDD] text-xs font-bold text-[#8F251F]">
                            {order.customer_name.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-semibold text-[#292321]">
                              {order.customer_name}
                            </div>
                            <div className="text-xs text-[#6E5F58]">{order.customer_phone}</div>
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4 align-middle">
                        <div className="font-bold text-[#292321]">₹{order.total}</div>
                        {order.customer_due > 0 && (
                          <div className="text-[11px] font-semibold text-[#8F251F]">
                            Due ₹{order.customer_due}
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4 align-middle">
                        <StatusBadge status={order.status} cancelledAt={order.cancelled_at} />
                      </td>

                      <td className="px-5 py-4 text-right align-middle">
                        <button
                          type="button"
                          onClick={() => openDetails(order)}
                          className="inline-flex items-center gap-1 rounded-full border border-[#EAD9C7] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#292321] transition hover:border-[#8F251F] hover:bg-[#FCEBDD]/50 hover:text-[#8F251F]"
                        >
                          <span>View</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </section>

        {/* Order Details Modal */}
        {selectedOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
            <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#EAD9C7] bg-[#FFF8EF] p-6 shadow-xl">
              <div className="flex items-start justify-between gap-3 border-b border-[#EAD9C7] pb-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-xl font-bold text-[#292321]">
                      Order #{selectedOrder.id}
                    </h2>
                      <StatusBadge status={selectedOrder.status} cancelledAt={selectedOrder.cancelled_at} />
                  </div>
                  <p className="mt-1 text-xs text-[#6E5F58]">
                    {selectedOrder.customer_name} · {selectedOrder.customer_phone} ·{" "}
                    {formatOrderTimestamp(selectedOrder.created_at)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="rounded-full p-1.5 text-[#6E5F58] hover:bg-[#FCEBDD]"
                  aria-label="Close order details"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 space-y-2.5">
                {selectedOrder.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded-2xl border border-[#EAD9C7] bg-white px-3.5 py-2.5 text-sm"
                  >
                    <div className="flex items-center gap-3">
                      <ProductThumb name={item.name} size="sm" />
                      <div>
                        <div className="font-semibold text-[#292321]">{item.name}</div>
                        <div className="text-xs text-[#6E5F58]">
                          {item.qty} {item.unit}
                          {item.unitPrice != null ? ` @ ₹${item.unitPrice}/${item.unit}` : ""}
                        </div>
                      </div>
                    </div>
                    <span className="font-bold text-[#8F251F]">
                      {item.lineTotal != null ? `₹${item.lineTotal}` : "—"}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between rounded-2xl bg-[#FCEBDD]/75 px-4 py-3 text-sm">
                <span className="font-semibold text-[#292321]">Order Total</span>
                <span className="text-lg font-extrabold text-[#8F251F]">
                  ₹{selectedOrder.total}
                </span>
              </div>

              {selectedOrder.status === "draft" && !selectedOrder.cancelled_at && (
                <div className="mt-4 space-y-3 rounded-2xl border border-[#EAD9C7] bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold uppercase tracking-wide text-[#8F251F]">
                      Owner Approval (Server-computed catalog pricing)
                    </div>
                    <div className="text-xs font-semibold text-[#47765A]">
                      Final Total: ₹{Math.max(0, Math.round((selectedOrder.total - (Number(confirmDiscount) || 0)) * 100) / 100)}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <label className="text-xs text-[#6E5F58]">
                      Discount (₹)
                      <input
                        type="number"
                        min="0"
                        value={confirmDiscount}
                        onChange={(e) => setConfirmDiscount(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#EAD9C7] px-3 py-1.5 text-sm text-[#292321]"
                      />
                    </label>
                    <label className="text-xs text-[#6E5F58]">
                      Paid Now (₹)
                      <input
                        type="number"
                        min="0"
                        value={confirmPaid}
                        onChange={(e) => setConfirmPaid(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#EAD9C7] px-3 py-1.5 text-sm text-[#292321]"
                      />
                    </label>
                    <label className="text-xs text-[#6E5F58]">
                      Deliver On
                      <input
                        type="date"
                        value={confirmDeliverOn}
                        onChange={(e) => setConfirmDeliverOn(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#EAD9C7] px-3 py-1.5 text-sm text-[#292321]"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <label className="text-xs text-[#6E5F58]">
                      Promise Date (optional)
                      <input
                        type="date"
                        value={confirmPromiseDate}
                        onChange={(e) => setConfirmPromiseDate(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#EAD9C7] px-3 py-1.5 text-sm text-[#292321]"
                      />
                    </label>
                    <label className="text-xs text-[#6E5F58]">
                      Promise Note (optional)
                      <input
                        type="text"
                        placeholder="e.g. Pay by Friday"
                        value={confirmPromiseNote}
                        onChange={(e) => setConfirmPromiseNote(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#EAD9C7] px-3 py-1.5 text-sm text-[#292321]"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleConfirmOrder(selectedOrder)}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#8F251F] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#741C17] disabled:opacity-50"
                    >
                      <Check className="h-4 w-4" />
                      <span>{busy ? "Confirming..." : "Confirm Order"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleCancelOrder(selectedOrder)}
                      className="inline-flex items-center justify-center rounded-full border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                    >
                      Cancel Draft
                    </button>
                  </div>
                </div>
              )}

              {selectedOrder.status === "confirmed" && !selectedOrder.cancelled_at && (
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCancelOrder(selectedOrder)}
                    className="inline-flex items-center gap-2 rounded-full border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                  >
                    Cancel Order
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleMarkDelivered(selectedOrder)}
                    className="inline-flex items-center gap-2 rounded-full bg-[#47765A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#3A614A] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{busy ? "Saving..." : "Mark Delivered"}</span>
                  </button>
                </div>
              )}

              <div className="mt-4 flex items-center justify-between border-t border-[#EAD9C7] pt-3 text-xs">
                <Link
                  href={`/chat?customerId=${selectedOrder.customer_id}`}
                  className="font-semibold text-[#8F251F] hover:underline"
                >
                  Open {selectedOrder.customer_name}&apos;s Chat →
                </Link>
                <span className="text-[#6E5F58]">Customer SQL Due: ₹{selectedOrder.customer_due}</span>
              </div>
            </div>
          </div>
        )}
        </>
        )}
      </main>
    </OwnerShell>
  );
}
