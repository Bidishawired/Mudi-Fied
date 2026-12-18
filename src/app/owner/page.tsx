"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  Brain,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  KeyRound,
  MessageSquarePlus,
  PackagePlus,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShoppingCart,
  Sparkles,
  Trash2,
  Truck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { OwnerShell } from "@/components/OwnerShell";
import { SalesOverviewChart, type SalesPoint } from "@/components/SalesOverviewChart";
import { ShopLocationPicker, type ShopLocationValue } from "@/components/ShopLocationPicker";
import { ProductThumb } from "@/components/StoreIllustrations";
import { resolveOrderDisplayStatus } from "@/lib/ui-helpers";
import { useIsMounted } from "@/lib/use-is-mounted";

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
  discount?: number;
  status: "draft" | "confirmed" | "delivered" | "cancelled";
  deliver_on: string | null;
  cancelled_at?: string | null;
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
  stock_qty: number;
  low_stock_threshold: number;
}

interface ShopMeta {
  id: number;
  name: string;
  phone: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
  map_url?: string | null;
}

interface BusinessIntelligence {
  stats: DashboardStats & {
    yesterdaySales?: number;
    totalPaymentsToday?: number;
    ordersToday?: number;
    lowStockCount?: number;
  };
  topSellingProducts: Array<{
    name: string;
    unit: string;
    qtySold: number;
    revenue: number;
    orderCount: number;
  }>;
  frequentCustomers: Array<{
    customerId: number;
    name: string;
    phone: string;
    orderCount: number;
    totalSpent: number;
    due: number;
  }>;
  lowStockItems: CatalogItem[];
  recentTransactions: Array<{
    id: string;
    type: "order" | "payment";
    customerId: number;
    customerName: string;
    amount: number;
    detail: string;
    createdAt: string;
  }>;
  hasEnoughDataForTrend: boolean;
}

interface WhatsAppPreviewState {
  matchedCustomer: { id: number; name: string; phone: string; language: Language } | null;
  customerHint: string;
  deliverOn: string;
  items: OrderItem[];
  total: number;
  hasUnpricedItems: boolean;
  needsClarification: boolean;
  question: string;
  confirmationText: string;
  draftOrder?: { id: number; total: number } | null;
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

function statusPill(order: Pick<OrderRecord, "status" | "cancelled_at">) {
  const displayStatus = resolveOrderDisplayStatus(order);
  if (displayStatus === "cancelled") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-stone-200 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700">
        Cancelled
      </span>
    );
  }
  if (displayStatus === "delivered") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#E3F1E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#2E5E42]">
        <CheckCircle2 className="h-3 w-3" />
        Delivered
      </span>
    );
  }
  if (displayStatus === "confirmed") {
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
  const mounted = useIsMounted();
  const [needsAuth, setNeedsAuth] = useState(false);
  const [shopMeta, setShopMeta] = useState<ShopMeta | null>(null);
  const [ownerName, setOwnerName] = useState<string>("");
  const [today, setToday] = useState("");
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [bi, setBi] = useState<BusinessIntelligence | null>(null);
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
      { discount: string; deliverOn: string; paidNow: string; promiseDate: string; promiseNote: string }
    >
  >({});
  const [payAmounts, setPayAmounts] = useState<Record<number, string>>({});
  const [memoryPanel, setMemoryPanel] = useState<MemoryRecallState | null>(null);
  const [memoryLoading, setMemoryLoading] = useState(false);
  const [reminderPanel, setReminderPanel] = useState<ReminderState | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [scaleCustomer, setScaleCustomer] = useState("");
  const [scaleItem, setScaleItem] = useState("Atta");
  const [scaleKg, setScaleKg] = useState("2.5");

  // WhatsApp Assistant state
  const [waMessage, setWaMessage] = useState("");
  const [waCustomerId, setWaCustomerId] = useState<string>("");
  const [waPreview, setWaPreview] = useState<WhatsAppPreviewState | null>(null);
  const [waCopied, setWaCopied] = useState(false);

  // Daily AI Summary state
  const [dailySummary, setDailySummary] = useState<{ text: string; usedAi: boolean } | null>(null);

  // Inventory stock edits + add product
  const [stockEdits, setStockEdits] = useState<Record<number, string>>({});
  const [newProdName, setNewProdName] = useState("");
  const [newProdUnit, setNewProdUnit] = useState("kg");
  const [newProdPrice, setNewProdPrice] = useState("");
  const [newProdStock, setNewProdStock] = useState("50");

  // Add customer / Set PIN
  const [newCustName, setNewCustName] = useState("");
  const [newCustPhone, setNewCustPhone] = useState("");
  const [newCustLang, setNewCustLang] = useState<Language>("en");
  const [newCustPin, setNewCustPin] = useState("");
  const [pinCustomerId, setPinCustomerId] = useState<number | null>(null);
  const [pinValue, setPinValue] = useState("");

  // Shop Google Maps location editor
  const [shopPhoneEdit, setShopPhoneEdit] = useState("");
  const [shopAddressEdit, setShopAddressEdit] = useState("");
  const [shopLocEdit, setShopLocEdit] = useState<ShopLocationValue>({
    latitude: "",
    longitude: "",
    mapUrl: "",
  });

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/owner");
      if (res.status === 401 || res.status === 403) {
        setNeedsAuth(true);
        setLoading(false);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Failed to load dashboard." });
        return;
      }
      setNeedsAuth(false);
      setShopMeta(data.shop || null);
      if (data.shop) {
        setShopPhoneEdit(data.shop.phone || "");
        setShopAddressEdit(data.shop.address || "");
        setShopLocEdit({
          latitude:
            data.shop.latitude !== null && data.shop.latitude !== undefined
              ? String(data.shop.latitude)
              : "",
          longitude:
            data.shop.longitude !== null && data.shop.longitude !== undefined
              ? String(data.shop.longitude)
              : "",
          mapUrl: data.shop.map_url || "",
        });
      }
      setOwnerName(data.owner?.name || "");
      setToday(data.today || "");
      setStats(data.stats || null);
      setBi(data.businessIntelligence || null);
      setRecentOrders((data.allOrders || []).slice(0, 4));
      setDrafts(data.drafts || []);
      setDeliveries(data.deliveries || []);
      setCollections(data.collections || []);
      setCustomers(data.customers || []);
      setCatalog(data.catalog || []);

      if (data.customers?.length) {
        setScaleCustomer((prev) => prev || data.customers[0].name);
      }
      setStockEdits((prev) => {
        const next = { ...prev };
        for (const item of data.catalog || []) {
          next[item.id] = String(item.stock_qty ?? 0);
        }
        return next;
      });

      setDraftEdits((prev) => {
        const next = { ...prev };
        for (const d of data.drafts || []) {
          if (!next[d.id]) {
            next[d.id] = {
              discount: String(d.discount ?? 0),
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
    queueMicrotask(() => {
      void loadDashboard();
    });
  }, [loadDashboard]);

  async function confirmDraft(draft: OrderRecord) {
    const edit = draftEdits[draft.id];
    const discount = Number(edit?.discount ?? 0);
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
          discount: Number.isFinite(discount) && discount >= 0 ? discount : 0,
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
        text: `Confirmed Order #${draft.id} for ${draft.customer_name}. Server Total: ₹${data.order?.total ?? draft.total}. Remaining due: ₹${data.dueAfter}.${warn}`,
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
        body: JSON.stringify({
          customerId,
          amount,
          idempotencyKey: `pay_${crypto.randomUUID()}`,
        }),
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
      const res = await fetch(`/api/memory?customerId=${customer.id}`);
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
        body: JSON.stringify(customerId ? { customerId } : {}),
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

  async function handleDeleteSingleMemory(customerId: number, memoryId: number) {
    setBusyKey(`forget-mem-${memoryId}`);
    setBanner(null);
    try {
      const res = await fetch("/api/memory", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId, memoryId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Could not remove memory entry." });
        return;
      }
      setMemoryPanel((prev) =>
        prev && prev.customerId === customerId
          ? { ...prev, memories: (prev.memories || []).filter((m) => m.id !== memoryId) }
          : prev
      );
      setBanner({ type: "ok", text: `Deleted memory #${memoryId}.` });
    } catch {
      setBanner({ type: "err", text: "Network error deleting memory." });
    } finally {
      setBusyKey(null);
    }
  }

  async function runWhatsAppAssistant(createDraft: boolean) {
    if (!waMessage.trim()) return;
    setBusyKey(createDraft ? "wa-draft" : "wa-parse");
    setBanner(null);
    setWaCopied(false);
    try {
      const chosenCustomerId = waCustomerId
        ? Number(waCustomerId)
        : waPreview?.matchedCustomer?.id ?? null;
      const res = await fetch("/api/assistant/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: waMessage,
          customerId: chosenCustomerId,
          createDraft,
          idempotencyKey: createDraft ? `wa_${crypto.randomUUID()}` : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "WhatsApp parser failed." });
        return;
      }
      setWaPreview(data);
      if (data.matchedCustomer?.id && !waCustomerId) {
        setWaCustomerId(String(data.matchedCustomer.id));
      }
      if (createDraft && data.draftOrder) {
        setBanner({
          type: "ok",
          text: `Created Draft #${data.draftOrder.id} (₹${data.draftOrder.total}) from WhatsApp paste. Review below to approve.`,
        });
        await loadDashboard();
      }
    } catch {
      setBanner({ type: "err", text: "Network error calling WhatsApp Assistant." });
    } finally {
      setBusyKey(null);
    }
  }

  async function generateDailySummary() {
    setBusyKey("ai-summary");
    setBanner(null);
    try {
      const res = await fetch("/api/assistant/daily-summary", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Could not generate summary." });
        return;
      }
      setDailySummary({ text: data.summary, usedAi: Boolean(data.usedAi) });
    } catch {
      setBanner({ type: "err", text: "Failed to generate daily summary." });
    } finally {
      setBusyKey(null);
    }
  }

  async function saveStock(item: CatalogItem) {
    const qty = Number(stockEdits[item.id]);
    if (!Number.isFinite(qty) || qty < 0) {
      setBanner({ type: "err", text: `Enter a valid non-negative stock for ${item.name}.` });
      return;
    }
    setBusyKey(`stock-${item.id}`);
    setBanner(null);
    try {
      const res = await fetch("/api/inventory", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: item.id, stockQty: qty }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Failed to update stock." });
        return;
      }
      setBanner({ type: "ok", text: `Updated ${item.name} stock to ${qty} ${item.unit}.` });
      await loadDashboard();
    } catch {
      setBanner({ type: "err", text: "Network error updating stock." });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    const pricePerUnit = Number(newProdPrice);
    const stockQty = Number(newProdStock);
    if (!newProdName.trim() || !Number.isFinite(pricePerUnit) || pricePerUnit < 0) {
      setBanner({ type: "err", text: "Enter valid product name and price." });
      return;
    }
    setBusyKey("add-prod");
    setBanner(null);
    try {
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newProdName.trim(),
          unit: newProdUnit.trim() || "kg",
          pricePerUnit,
          stockQty: Number.isFinite(stockQty) && stockQty >= 0 ? stockQty : 50,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Could not add product." });
        return;
      }
      setNewProdName("");
      setNewProdPrice("");
      setBanner({ type: "ok", text: `Added ${data.item.name} (₹${data.item.price_per_unit}/${data.item.unit}).` });
      await loadDashboard();
    } catch {
      setBanner({ type: "err", text: "Network error adding product." });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleAddCustomer(e: React.FormEvent) {
    e.preventDefault();
    setBusyKey("add-cust");
    setBanner(null);
    try {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newCustName.trim(),
          phone: newCustPhone.trim(),
          language: newCustLang,
          ...(newCustPin.trim().length >= 4 ? { pin: newCustPin.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Failed to add customer." });
        return;
      }
      setNewCustName("");
      setNewCustPhone("");
      setNewCustPin("");
      setBanner({ type: "ok", text: `Customer ${data.customer.name} added.` });
      await loadDashboard();
    } catch {
      setBanner({ type: "err", text: "Network error creating customer." });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSavePin(customerId: number) {
    if (pinValue.trim().length < 4) {
      setBanner({ type: "err", text: "PIN must be at least 4 characters." });
      return;
    }
    setBusyKey(`pin-${customerId}`);
    setBanner(null);
    try {
      const res = await fetch("/api/customers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId, pin: pinValue.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Could not update Khata PIN." });
        return;
      }
      setPinCustomerId(null);
      setPinValue("");
      setBanner({ type: "ok", text: `Khata PIN updated cleanly.` });
    } catch {
      setBanner({ type: "err", text: "Network error updating PIN." });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSaveShopLocation(e: React.FormEvent) {
    e.preventDefault();
    setBusyKey("shop-loc");
    setBanner(null);
    try {
      const latNum = shopLocEdit.latitude.trim() !== "" ? Number(shopLocEdit.latitude) : null;
      const lngNum = shopLocEdit.longitude.trim() !== "" ? Number(shopLocEdit.longitude) : null;
      const res = await fetch("/api/shop", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: shopPhoneEdit,
          address: shopAddressEdit,
          latitude: latNum !== null && Number.isFinite(latNum) ? latNum : null,
          longitude: lngNum !== null && Number.isFinite(lngNum) ? lngNum : null,
          mapUrl: shopLocEdit.mapUrl.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: data.error || "Could not save shop location." });
        return;
      }
      setShopMeta(data.shop);
      setBanner({
        type: "ok",
        text: "Saved exact Google Maps shop location! Customers can now navigate straight to your store.",
      });
    } catch {
      setBanner({ type: "err", text: "Network error saving shop location." });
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
            {shopMeta && (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#EAD9C7] bg-[#FCEBDD]/70 px-3.5 py-2 text-xs font-semibold text-[#8F251F]">
                <span>{shopMeta.name}</span>
                <span className="text-[#6E5F58]">· #{shopMeta.id}</span>
              </div>
            )}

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
              {ownerName ? ownerName.slice(0, 2).toUpperCase() : "DB"}
            </div>
          </div>
        </div>

        {needsAuth ? (
          <section className="rounded-3xl border border-[#EAD9C7] bg-white p-8 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FCEBDD] text-[#8F251F]">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-xl font-bold text-[#292321]">
              Owner Authentication Required
            </h2>
            <p className="mt-2 text-sm text-[#6E5F58]">
              Sign in with your shop owner account (or register your shop) to access your multi-shop isolated Khata ledger, orders, and inventory.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                href="/login?next=/owner"
                className="rounded-full bg-[#8F251F] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#741C17]"
              >
                Owner Sign In / Register
              </Link>
              <Link
                href="/"
                className="rounded-full border border-[#EAD9C7] bg-white px-5 py-2.5 text-sm font-semibold text-[#292321]"
              >
                Back to Storefront
              </Link>
            </div>
          </section>
        ) : (
        <>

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
                      {statusPill(ord)}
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

        {/* Daily Business Intelligence + Smart WhatsApp Order Assistant */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Daily Business Intelligence & AI Summary */}
          <div className="rounded-2xl border border-[#EAD9C7] bg-white p-5 shadow-xs lg:col-span-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#D99A3D]" />
                <h2 className="text-base font-bold text-[#292321]">
                  Daily Business Intelligence
                </h2>
              </div>
              <button
                type="button"
                disabled={busyKey === "ai-summary"}
                onClick={generateDailySummary}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#8F251F] px-3.5 py-1.5 text-xs font-semibold text-[#FFF8EF] transition hover:bg-[#741C17] disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{busyKey === "ai-summary" ? "Summarizing..." : "AI Daily Summary"}</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <div className="rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/70 p-3">
                <div className="text-[11px] font-medium text-[#6E5F58]">Payments Today</div>
                <div className="mt-1 text-lg font-extrabold text-[#47765A]">
                  ₹{bi?.stats.totalPaymentsToday ?? 0}
                </div>
              </div>
              <div className="rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/70 p-3">
                <div className="text-[11px] font-medium text-[#6E5F58]">Orders Today</div>
                <div className="mt-1 text-lg font-extrabold text-[#292321]">
                  {bi?.stats.ordersToday ?? 0}
                </div>
              </div>
              <div className="col-span-2 rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/70 p-3 sm:col-span-1">
                <div className="text-[11px] font-medium text-[#6E5F58]">Low Stock Alerts</div>
                <div className="mt-1 text-lg font-extrabold text-[#8F251F]">
                  {bi?.lowStockItems.length ?? 0}
                </div>
              </div>
            </div>

            {dailySummary && (
              <div className="mt-3 rounded-xl border border-[#D4E6D9] bg-[#E8F2EB]/70 p-3.5 text-xs text-[#234732]">
                <div className="mb-1 flex items-center justify-between font-bold">
                  <span>
                    {dailySummary.usedAi ? "Gemini Grounded Summary" : "Offline DB Summary"}
                  </span>
                  <span className="text-[10px] font-normal text-[#47765A]">
                    Verified SQL figures only
                  </span>
                </div>
                <p className="whitespace-pre-wrap leading-relaxed">{dailySummary.text}</p>
              </div>
            )}

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/50 p-3">
                <div className="text-xs font-bold text-[#292321]">Top Selling Items</div>
                {bi && bi.topSellingProducts.length > 0 ? (
                  <ul className="mt-1.5 space-y-1 text-xs text-[#5E4A44]">
                    {bi.topSellingProducts.slice(0, 4).map((p) => (
                      <li key={p.name} className="flex justify-between">
                        <span className="truncate">{p.name}</span>
                        <span className="font-semibold text-[#8F251F]">
                          {p.qtySold} {p.unit}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-xs text-[#8C7A72]">No confirmed sales yet.</p>
                )}
              </div>

              <div className="rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/50 p-3">
                <div className="text-xs font-bold text-[#292321]">Frequent Customers</div>
                {bi && bi.frequentCustomers.length > 0 ? (
                  <ul className="mt-1.5 space-y-1 text-xs text-[#5E4A44]">
                    {bi.frequentCustomers.slice(0, 4).map((fc) => (
                      <li key={fc.customerId} className="flex justify-between">
                        <span className="truncate">{fc.name}</span>
                        <span className="font-semibold text-[#47765A]">
                          {fc.orderCount} orders (₹{fc.totalSpent})
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-xs text-[#8C7A72]">No repeat buyers yet.</p>
                )}
              </div>
            </div>
          </div>

          {/* Smart WhatsApp Order Assistant */}
          <div className="rounded-2xl border border-[#EAD9C7] bg-white p-5 shadow-xs lg:col-span-6">
            <div className="mb-3 flex items-center gap-2">
              <MessageSquarePlus className="h-5 w-5 text-[#47765A]" />
              <div>
                <h2 className="text-base font-bold text-[#292321]">
                  Smart WhatsApp Order Assistant
                </h2>
                <p className="text-xs text-[#6E5F58]">
                  Paste a WhatsApp message in EN/BN/Banglish. Prices always come from catalog SQL.
                </p>
              </div>
            </div>

            <textarea
              rows={2}
              value={waMessage}
              onChange={(e) => setWaMessage(e.target.value)}
              placeholder='e.g. "2kg gobindobhog rice, 1 litre mustard oil. Send tomorrow. - Rina"'
              className="w-full rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/60 p-3 text-sm text-[#292321] placeholder:text-[#8C7A72] focus:border-[#8F251F] focus:outline-none"
            />

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <select
                value={waCustomerId}
                onChange={(e) => setWaCustomerId(e.target.value)}
                aria-label="WhatsApp customer override"
                className="flex-1 rounded-xl border border-[#EAD9C7] bg-[#FFF8EF] px-3 py-2 text-xs font-medium text-[#292321]"
              >
                <option value="">Auto-detect customer from message</option>
                {customers.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={!waMessage.trim() || busyKey === "wa-parse"}
                onClick={() => runWhatsAppAssistant(false)}
                className="rounded-full bg-[#292321] px-4 py-2 text-xs font-semibold text-white hover:bg-black disabled:opacity-50"
              >
                {busyKey === "wa-parse" ? "Parsing..." : "Parse Message"}
              </button>
            </div>

            {waPreview && (
              <div className="mt-3 space-y-2.5 rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/80 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-[#292321]">
                      Customer: {waPreview.matchedCustomer?.name || waPreview.customerHint || "Select customer above"}
                    </span>
                    <span className="ml-2 text-[#6E5F58]">Delivery: {waPreview.deliverOn}</span>
                  </div>
                  <span className="font-bold text-[#8F251F]">Catalog Total: ₹{waPreview.total}</span>
                </div>

                {waPreview.items.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {waPreview.items.map((item, i) => (
                      <span
                        key={i}
                        className="rounded-full border border-[#EAD9C7] bg-white px-2.5 py-1 text-[11px] font-medium"
                      >
                        {item.qty} {item.unit} {item.name}{" "}
                        {item.lineTotal != null ? `(₹${item.lineTotal})` : "(Unpriced)"}
                      </span>
                    ))}
                  </div>
                )}

                {waPreview.confirmationText && (
                  <div className="rounded-lg border border-[#D4E6D9] bg-white p-2.5">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="font-semibold text-[#47765A]">
                        Copyable WhatsApp Confirmation
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(waPreview.confirmationText);
                          setWaCopied(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-[#47765A] px-2.5 py-0.5 text-[10px] font-semibold text-white"
                      >
                        <Copy className="h-3 w-3" />
                        <span>{waCopied ? "Copied!" : "Copy"}</span>
                      </button>
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-[11px] text-[#292321]">
                      {waPreview.confirmationText}
                    </pre>
                  </div>
                )}

                {!waPreview.draftOrder && waPreview.items.length > 0 && (
                  <button
                    type="button"
                    disabled={busyKey === "wa-draft"}
                    onClick={() => runWhatsAppAssistant(true)}
                    className="w-full rounded-full bg-[#8F251F] py-2 text-xs font-semibold text-white hover:bg-[#741C17] disabled:opacity-50"
                  >
                    {busyKey === "wa-draft" ? "Creating Draft..." : "Create Draft Order (For Owner Approval)"}
                  </button>
                )}
              </div>
            )}
          </div>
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
                  discount: String(draft.discount ?? 0),
                  deliverOn: draft.deliver_on || today,
                  paidNow: "0",
                  promiseDate: "",
                  promiseNote: "",
                };
                const previewFinalTotal = Math.max(
                  0,
                  Math.round((draft.total - (Number(edit.discount) || 0)) * 100) / 100
                );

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
                        Discount ₹ (Total: ₹{previewFinalTotal})
                        <input
                          type="number"
                          min="0"
                          value={edit.discount}
                          onChange={(e) =>
                            setDraftEdits((prev) => ({
                              ...prev,
                              [draft.id]: { ...edit, discount: e.target.value },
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
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[#292321]">
              Customer Khata, Geniffy Memory &amp; Reminders
            </h2>
            <span className="text-xs text-[#6E5F58]">
              Shop-isolated ledger &amp; customer PIN access
            </span>
          </div>

          {/* Add Customer Form */}
          <form
            onSubmit={handleAddCustomer}
            className="mb-4 grid grid-cols-1 gap-2 rounded-2xl border border-[#EAD9C7] bg-[#FFF8EF]/70 p-3 sm:grid-cols-5"
          >
            <input
              type="text"
              required
              value={newCustName}
              onChange={(e) => setNewCustName(e.target.value)}
              placeholder="New customer name"
              className="rounded-xl border border-[#EAD9C7] bg-white px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              required
              value={newCustPhone}
              onChange={(e) => setNewCustPhone(e.target.value)}
              placeholder="Phone (+91 ...)"
              className="rounded-xl border border-[#EAD9C7] bg-white px-3 py-1.5 text-xs"
            />
            <select
              value={newCustLang}
              onChange={(e) => setNewCustLang(e.target.value as Language)}
              aria-label="Customer preferred language"
              className="rounded-xl border border-[#EAD9C7] bg-white px-3 py-1.5 text-xs"
            >
              <option value="en">EN</option>
              <option value="bn">BN</option>
              <option value="hinglish">Hinglish</option>
            </select>
            <input
              type="text"
              value={newCustPin}
              onChange={(e) => setNewCustPin(e.target.value)}
              placeholder="Khata PIN (optional, 4+)"
              className="rounded-xl border border-[#EAD9C7] bg-white px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={busyKey === "add-cust"}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#47765A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3A634A] disabled:opacity-50"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>{busyKey === "add-cust" ? "Adding..." : "Add Customer"}</span>
            </button>
          </form>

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
                          onClick={() => {
                            setPinCustomerId(pinCustomerId === c.id ? null : c.id);
                            setPinValue("");
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[#EAD9C7] bg-white px-2.5 py-1 text-xs font-semibold text-[#5E4A44] hover:border-[#8F251F]/40"
                        >
                          <KeyRound className="h-3 w-3" />
                          <span>PIN</span>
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
                      {pinCustomerId === c.id && (
                        <div className="mt-2 flex items-center gap-1.5">
                          <input
                            type="text"
                            value={pinValue}
                            onChange={(e) => setPinValue(e.target.value)}
                            placeholder="4+ digit PIN"
                            className="w-28 rounded-lg border border-[#EAD9C7] bg-[#FFF8EF] px-2 py-1 text-xs"
                          />
                          <button
                            type="button"
                            disabled={busyKey === `pin-${c.id}`}
                            onClick={() => handleSavePin(c.id)}
                            className="rounded-lg bg-[#47765A] px-2.5 py-1 text-xs font-semibold text-white"
                          >
                            Save
                          </button>
                        </div>
                      )}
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
                    <ul className="mt-1.5 space-y-1.5 text-xs text-[#6E5F58]">
                      {memoryPanel.memories.map((m) => (
                        <li
                          key={m.id}
                          className="flex items-start justify-between gap-2 rounded-lg bg-[#FFF8EF]/60 px-2.5 py-1.5"
                        >
                          <div>
                            <span className="font-mono text-[#8F251F]">#{m.id}</span> [{m.kind}]{" "}
                            {m.text}
                          </div>
                          <button
                            type="button"
                            disabled={busyKey === `forget-mem-${m.id}`}
                            onClick={() => handleDeleteSingleMemory(memoryPanel.customerId, m.id)}
                            title="Delete this memory"
                            className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            ×
                          </button>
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
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#292321]">
                Inventory &amp; Catalog Rates ({catalog.length} items)
              </h2>
              {bi && bi.lowStockItems.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                  <AlertTriangle className="h-3 w-3" />
                  <span>{bi.lowStockItems.length} low stock</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {catalog.map((item) => {
                const isLow = item.stock_qty <= item.low_stock_threshold;
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border px-3 py-2.5 ${
                      isLow
                        ? "border-amber-300 bg-amber-50/70"
                        : "border-[#EAD9C7] bg-[#FFF8EF]/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <ProductThumb name={item.name} size="sm" />
                        <div>
                          <div className="text-xs font-bold text-[#292321]">{item.name}</div>
                          <div className="text-[11px] text-[#6E5F58]">
                            ₹{item.price_per_unit}/{item.unit} ·{" "}
                            <span className={isLow ? "font-bold text-amber-900" : ""}>
                              Stock: {item.stock_qty} {item.unit}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={stockEdits[item.id] ?? String(item.stock_qty)}
                        onChange={(e) =>
                          setStockEdits((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        aria-label={`Stock for ${item.name}`}
                        className="w-20 rounded-lg border border-[#EAD9C7] bg-white px-2 py-1 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busyKey === `stock-${item.id}`}
                        onClick={() => saveStock(item)}
                        className="rounded-lg bg-[#292321] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-black disabled:opacity-50"
                      >
                        {busyKey === `stock-${item.id}` ? "..." : "Update"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleAddProduct}
              className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-dashed border-[#EAD9C7] bg-[#FFF8EF]/60 p-3 sm:grid-cols-5"
            >
              <input
                type="text"
                required
                value={newProdName}
                onChange={(e) => setNewProdName(e.target.value)}
                placeholder="Item name"
                className="col-span-2 rounded-lg border border-[#EAD9C7] bg-white px-2.5 py-1.5 text-xs sm:col-span-1"
              />
              <input
                type="text"
                required
                value={newProdUnit}
                onChange={(e) => setNewProdUnit(e.target.value)}
                placeholder="Unit (kg)"
                className="rounded-lg border border-[#EAD9C7] bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                required
                min="0"
                step="0.5"
                value={newProdPrice}
                onChange={(e) => setNewProdPrice(e.target.value)}
                placeholder="Price ₹"
                className="rounded-lg border border-[#EAD9C7] bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                min="0"
                value={newProdStock}
                onChange={(e) => setNewProdStock(e.target.value)}
                placeholder="Stock"
                className="rounded-lg border border-[#EAD9C7] bg-white px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                disabled={busyKey === "add-prod"}
                className="col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-[#8F251F] px-3 py-1.5 text-xs font-semibold text-white sm:col-span-1"
              >
                <PackagePlus className="h-3.5 w-3.5" />
                <span>Add</span>
              </button>
            </form>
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
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div id="account" className="rounded-2xl border border-[#EAD9C7] bg-white p-5 shadow-xs lg:col-span-6">
            <h3 className="text-sm font-bold text-[#292321]">
              Shop Account &amp; Exact Google Maps Location
            </h3>
            <p className="mt-1 text-xs text-[#6E5F58]">
              {shopMeta?.name || "Mudi-Fied Kirana"} · Shop #{shopMeta?.id ?? 1}. Memory spaces
              grouped under <code>shop_{shopMeta?.id ?? 1}_cust_*</code>.
            </p>
            <form onSubmit={handleSaveShopLocation} className="mt-3 space-y-2.5">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={shopPhoneEdit}
                  onChange={(e) => setShopPhoneEdit(e.target.value)}
                  placeholder="Shop Phone"
                  className="rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/50 px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={shopAddressEdit}
                  onChange={(e) => setShopAddressEdit(e.target.value)}
                  placeholder="Full Street / Area Address"
                  className="rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/50 px-3 py-1.5 text-xs"
                />
              </div>
              <ShopLocationPicker
                shopName={shopMeta?.name}
                address={shopAddressEdit}
                value={shopLocEdit}
                onChange={setShopLocEdit}
              />
              <button
                type="submit"
                disabled={busyKey === "shop-loc"}
                className="rounded-full bg-[#8F251F] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#741C17] disabled:opacity-50"
              >
                {busyKey === "shop-loc" ? "Saving Location..." : "Save Shop Map Location"}
              </button>
            </form>
          </div>

          <div id="settings" className="rounded-2xl border border-[#EAD9C7] bg-white p-5 shadow-xs lg:col-span-3">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#292321]">
              <ShieldAlert className="h-4 w-4 text-[#8F251F]" />
              <span>Privacy &amp; Memory Reset</span>
            </h3>
            <p className="mt-1 text-xs text-[#6E5F58]">
              Erase all Geniffy memory spaces belonging to Shop #{shopMeta?.id ?? 1}.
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

          <div id="help" className="rounded-2xl border border-[#EAD9C7] bg-white p-5 shadow-xs lg:col-span-3">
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
        </>
        )}
      </main>
    </OwnerShell>
  );
}
