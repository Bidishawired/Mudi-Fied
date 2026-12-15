"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { NavBar } from "@/components/NavBar";

type Language = "en" | "bn" | "hinglish";

interface OrderItem {
  name: string;
  qty: number;
  unit: string;
  unitPrice?: number | null;
  lineTotal?: number | null;
}

interface DraftOrder {
  id: number;
  customer_id: number;
  customer_name: string;
  customer_phone: string;
  customer_language: Language;
  customer_due: number;
  total: number;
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

export default function OwnerDashboardPage() {
  const [today, setToday] = useState("");
  const [drafts, setDrafts] = useState<DraftOrder[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryOrder[]>([]);
  const [collections, setCollections] = useState<CollectionItem[]>([]);
  const [customers, setCustomers] = useState<CustomerLedger[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Per-draft editable form values
  const [draftEdits, setDraftEdits] = useState<
    Record<number, { total: string; deliverOn: string; paidNow: string; promiseDate: string; promiseNote: string }>
  >({});

  // Per-customer quick payment amount
  const [payAmounts, setPayAmounts] = useState<Record<number, string>>({});

  // Panels
  const [memoryPanel, setMemoryPanel] = useState<MemoryRecallState | null>(null);
  const [memoryLoading, setMemoryLoading] = useState(false);
  const [reminderPanel, setReminderPanel] = useState<ReminderState | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [scaleCustomer, setScaleCustomer] = useState("Rina");
  const [scaleItem, setScaleItem] = useState("Atta");
  const [scaleKg, setScaleKg] = useState("2.5");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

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

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/owner?shopId=1");
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Failed to load dashboard." });
        return;
      }
      setToday(data.today);
      setDrafts(data.drafts || []);
      setDeliveries(data.deliveries || []);
      setCollections(data.collections || []);
      setCustomers(data.customers || []);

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
    loadDashboard();
  }, [loadDashboard]);

  async function confirmDraft(draft: DraftOrder) {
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
    const raw = payAmounts[customerId] ?? "";
    const amount = Number(raw);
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

  const totalShopDues = customers.reduce((sum, c) => sum + Math.max(0, c.due), 0);

  if (!mounted) {
    return (
      <div className="min-h-screen bg-[#fbf8f1]">
        <NavBar />
        <main className="mx-auto max-w-6xl px-4 py-6 text-sm text-stone-500">
          Loading Owner Khata Dashboard...
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fbf8f1]">
      <NavBar />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {/* Header & summary */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-stone-900">Owner Khata Dashboard</h1>
            <p className="text-sm text-stone-600">
              Today (IST): <span className="font-medium text-stone-800">{today || "—"}</span> ·
              SQLite is the source of truth for money &amp; dues.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/chat"
              className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-900 hover:bg-emerald-100"
            >
              + Simulate Customer Message
            </Link>
            <button
              type="button"
              onClick={loadDashboard}
              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              Refresh
            </button>
            <button
              type="button"
              disabled={busyKey === "forget-shop"}
              onClick={() => handleForget()}
              className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-sm font-medium text-rose-800 hover:bg-rose-100 disabled:opacity-50"
            >
              {busyKey === "forget-shop" ? "Erasing..." : "Forget Shop Data"}
            </button>
          </div>
        </div>

        {/* KPI strip */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[#e7decb] bg-white p-4">
            <div className="text-xs font-semibold uppercase text-stone-500">Drafts to Approve</div>
            <div className="mt-1 text-2xl font-bold text-amber-800">{drafts.length}</div>
          </div>
          <div className="rounded-xl border border-[#e7decb] bg-white p-4">
            <div className="text-xs font-semibold uppercase text-stone-500">
              Deliveries Due Today
            </div>
            <div className="mt-1 text-2xl font-bold text-stone-900">{deliveries.length}</div>
          </div>
          <div className="rounded-xl border border-[#e7decb] bg-white p-4">
            <div className="text-xs font-semibold uppercase text-stone-500">
              Total Outstanding Dues
            </div>
            <div className="mt-1 text-2xl font-bold text-rose-700">₹{totalShopDues}</div>
          </div>
        </div>

        {banner && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              banner.type === "ok"
                ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                : "border-rose-300 bg-rose-50 text-rose-900"
            }`}
          >
            {banner.text}
          </div>
        )}

        {/* (a) Drafts awaiting approval */}
        <section className="rounded-2xl border border-[#e7decb] bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold text-stone-900">
              1. Drafts Awaiting Approval ({drafts.length})
            </h2>
            <span className="text-xs text-stone-500">AI drafts · Owner confirms</span>
          </div>

          {loading ? (
            <p className="text-sm text-stone-500">Loading drafts...</p>
          ) : drafts.length === 0 ? (
            <p className="text-sm text-stone-500">
              No pending drafts. Send an order from{" "}
              <Link href="/chat" className="font-medium text-amber-800 underline">
                /chat
              </Link>
              .
            </p>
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
                    className="rounded-xl border border-amber-200 bg-amber-50/40 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-stone-900">
                          Draft #{draft.id} · {draft.customer_name}
                        </span>
                        <span className="ml-2 text-xs text-stone-500">
                          ({draft.customer_phone} · {draft.customer_language.toUpperCase()})
                        </span>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          draft.customer_due > 0
                            ? "bg-rose-100 text-rose-800"
                            : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        Due ₹{draft.customer_due}
                      </span>
                    </div>

                    <ul className="mt-2 space-y-1 text-sm text-stone-800">
                      {draft.items.map((item, idx) => (
                        <li key={idx} className="flex items-center justify-between">
                          <span>
                            • {item.qty} {item.unit} {item.name}
                          </span>
                          <span className="text-xs text-stone-600">
                            {item.lineTotal != null
                              ? `₹${item.lineTotal} (@ ₹${item.unitPrice}/${item.unit})`
                              : "Price not in catalog — set total below"}
                          </span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-5">
                      <label className="text-xs text-stone-600">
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
                          className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-stone-900"
                        />
                      </label>

                      <label className="text-xs text-stone-600">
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
                          className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-stone-900"
                        />
                      </label>

                      <label className="text-xs text-stone-600">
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
                          className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-stone-900"
                        />
                      </label>

                      <label className="text-xs text-stone-600">
                        Promise Date (optional)
                        <input
                          type="date"
                          value={edit.promiseDate}
                          onChange={(e) =>
                            setDraftEdits((prev) => ({
                              ...prev,
                              [draft.id]: { ...edit, promiseDate: e.target.value },
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-stone-900"
                        />
                      </label>

                      <label className="text-xs text-stone-600">
                        Promise Note (optional)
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
                          className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-sm text-stone-900"
                        />
                      </label>
                    </div>

                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        disabled={busyKey === `confirm-${draft.id}`}
                        onClick={() => confirmDraft(draft)}
                        className="rounded-lg bg-amber-800 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-900 disabled:opacity-50"
                      >
                        {busyKey === `confirm-${draft.id}`
                          ? "Confirming & Remembering..."
                          : "Confirm Order"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* (b) Today's Deliveries & (c) Today's Collections */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-[#e7decb] bg-white p-5 shadow-xs">
            <h2 className="mb-3 text-lg font-bold text-stone-900">
              2. Today&apos;s Deliveries ({deliveries.length})
            </h2>
            {deliveries.length === 0 ? (
              <p className="text-sm text-stone-500">No pending deliveries for today.</p>
            ) : (
              <div className="space-y-3">
                {deliveries.map((del) => (
                  <div
                    key={del.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 p-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-stone-900">{del.customer_name}</span>
                        <span className="text-xs text-stone-500">Order #{del.id}</span>
                        {del.is_overdue && (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[11px] font-semibold text-rose-800">
                            Overdue ({del.deliver_on})
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-stone-700">
                        {del.items.map((i) => `${i.qty} ${i.unit} ${i.name}`).join(", ")} · ₹
                        {del.total}
                      </div>
                      {del.customer_due > 0 && (
                        <div className="mt-1 text-xs font-semibold text-rose-700">
                          Collectible Due: ₹{del.customer_due}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={busyKey === `deliver-${del.id}`}
                      onClick={() => markDelivered(del.id)}
                      className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      {busyKey === `deliver-${del.id}` ? "Saving..." : "Mark Delivered"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-[#e7decb] bg-white p-5 shadow-xs">
            <h2 className="mb-3 text-lg font-bold text-stone-900">
              3. Today&apos;s Collections ({collections.length})
            </h2>
            {collections.length === 0 ? (
              <p className="text-sm text-stone-500">All customer dues are settled.</p>
            ) : (
              <div className="space-y-3">
                {collections.map((col) => (
                  <div
                    key={col.customer_id}
                    className="rounded-xl border border-stone-200 p-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-stone-900">{col.customer_name}</span>
                        <span className="ml-2 text-xs text-stone-500">{col.customer_phone}</span>
                      </div>
                      <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800">
                        Due ₹{col.due}
                      </span>
                    </div>

                    {col.open_promises.length > 0 && (
                      <div className="mt-1.5 space-y-0.5 text-xs text-amber-800">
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
                        className="w-28 rounded-lg border border-stone-300 px-2.5 py-1 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busyKey === `pay-${col.customer_id}`}
                        onClick={() => recordPayment(col.customer_id, col.customer_name)}
                        className="rounded-lg bg-stone-900 px-3 py-1 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                      >
                        {busyKey === `pay-${col.customer_id}` ? "Saving..." : "Record Payment"}
                      </button>
                      <button
                        type="button"
                        onClick={() => openReminder(col.customer_id)}
                        className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        Draft Reminder
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* (d) Dues per customer, (e) What do you remember?, (f) Forget this customer */}
        <section className="rounded-2xl border border-[#e7decb] bg-white p-5 shadow-xs">
          <h2 className="mb-3 text-lg font-bold text-stone-900">
            4. Customer Khata, Memory &amp; Reminders
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-stone-200 text-xs uppercase text-stone-500">
                  <th className="py-2 pr-4">Customer</th>
                  <th className="py-2 pr-4">Language</th>
                  <th className="py-2 pr-4">Billed</th>
                  <th className="py-2 pr-4">Paid</th>
                  <th className="py-2 pr-4">Due</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-stone-900">{c.name}</div>
                      <div className="text-xs text-stone-500">{c.phone}</div>
                    </td>
                    <td className="py-3 pr-4 text-xs font-medium uppercase text-stone-600">
                      {c.language}
                    </td>
                    <td className="py-3 pr-4">₹{c.total_billed}</td>
                    <td className="py-3 pr-4">₹{c.total_paid}</td>
                    <td className="py-3 pr-4">
                      <span
                        className={`font-bold ${
                          c.due > 0 ? "text-rose-700" : "text-emerald-700"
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
                          className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                        >
                          Draft reminder
                        </button>
                        <button
                          type="button"
                          onClick={() => inspectMemory(c)}
                          className="rounded-md border border-sky-300 bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-900 hover:bg-sky-100"
                        >
                          What do you remember?
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `forget-${c.id}`}
                          onClick={() => handleForget(c.id, c.name)}
                          className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                        >
                          Forget this customer
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Editable Reminder Draft Panel */}
        {reminderPanel && (
          <section className="rounded-2xl border border-amber-300 bg-amber-50/80 p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-stone-900">
                  Editable Payment Reminder · {reminderPanel.customerName} (Due ₹
                  {reminderPanel.due})
                </h3>
                <p className="text-xs text-stone-600">
                  Never auto-sent. Edit as needed and copy to WhatsApp.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {(["en", "bn", "hinglish"] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => openReminder(reminderPanel.customerId, lang)}
                    className={`rounded-md px-2 py-1 text-xs font-semibold ${
                      reminderPanel.language === lang
                        ? "bg-amber-800 text-white"
                        : "bg-white text-stone-700 border border-stone-300"
                    }`}
                  >
                    {lang.toUpperCase()}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setReminderPanel(null)}
                  className="ml-2 text-xs text-stone-500 hover:text-stone-800"
                >
                  Close
                </button>
              </div>
            </div>

            <textarea
              rows={3}
              value={reminderPanel.text}
              onChange={(e) =>
                setReminderPanel((prev) => (prev ? { ...prev, text: e.target.value, copied: false } : null))
              }
              className="mt-3 w-full rounded-xl border border-amber-300 bg-white p-3 text-sm text-stone-900 focus:outline-none"
            />

            <div className="mt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(reminderPanel.text);
                  setReminderPanel((prev) => (prev ? { ...prev, copied: true } : null));
                }}
                className="rounded-lg bg-amber-800 px-4 py-1.5 text-xs font-semibold text-white hover:bg-amber-900"
              >
                {reminderPanel.copied ? "Copied!" : "Copy Reminder"}
              </button>
            </div>
          </section>
        )}

        {/* Smart Scale Simulator (ESP32 + HX711 stretch) */}
        <section className="rounded-2xl border border-[#e7decb] bg-white p-5 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-stone-900">
                Smart Scale Simulator (ESP32 + HX711)
              </h2>
              <p className="text-xs text-stone-500">
                POSTs <code>{`{ customer, item, kg }`}</code> to <code>/api/scale</code> to draft
                loose goods without hardware.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <select
              value={scaleCustomer}
              onChange={(e) => setScaleCustomer(e.target.value)}
              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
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
              placeholder="Loose item (e.g. Atta)"
              className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
            />
            <input
              type="number"
              step="0.1"
              value={scaleKg}
              onChange={(e) => setScaleKg(e.target.value)}
              placeholder="Weight (kg)"
              className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
            />
            <button
              type="button"
              disabled={busyKey === "scale-sim"}
              onClick={simulateScale}
              className="rounded-lg bg-stone-900 px-4 py-1.5 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
            >
              {busyKey === "scale-sim" ? "Weighing..." : "Simulate Scale"}
            </button>
          </div>
        </section>

        {/* (e) What do you remember? Panel */}
        {memoryPanel && (
          <section className="rounded-2xl border border-sky-300 bg-sky-50/60 p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-stone-900">
                  What do you remember? · {memoryPanel.customerName}
                </h3>
                <p className="text-xs text-stone-600">
                  Geniffy Space: <code className="rounded bg-white px-1.5 py-0.5">{memoryPanel.spaceId}</code>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMemoryPanel(null)}
                className="text-xs text-stone-500 hover:text-stone-800"
              >
                Close
              </button>
            </div>

            {memoryLoading ? (
              <p className="mt-3 text-sm text-stone-600">Fetching Geniffy briefing &amp; context...</p>
            ) : (
              <div className="mt-3 space-y-3 text-sm">
                {memoryPanel.error && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                    {memoryPanel.error}
                  </div>
                )}

                <div className="rounded-xl border border-sky-200 bg-white p-3">
                  <div className="text-xs font-semibold uppercase text-sky-900">
                    Briefing Output (briefing)
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-stone-800">{memoryPanel.briefing}</p>
                </div>

                {memoryPanel.context && (
                  <div className="rounded-xl border border-sky-200 bg-white p-3">
                    <div className="text-xs font-semibold uppercase text-sky-900">
                      Context Output (context)
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-stone-800">{memoryPanel.context}</p>
                  </div>
                )}

                {memoryPanel.memories && memoryPanel.memories.length > 0 && (
                  <div className="rounded-xl border border-sky-200 bg-white p-3">
                    <div className="text-xs font-semibold uppercase text-sky-900">
                      Learned Memories ({memoryPanel.memories.length})
                    </div>
                    <ul className="mt-1.5 space-y-1 text-xs text-stone-700">
                      {memoryPanel.memories.map((m) => (
                        <li key={m.id}>
                          <span className="font-mono text-stone-400">#{m.id}</span> [{m.kind}]{" "}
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
      </main>
    </div>
  );
}
