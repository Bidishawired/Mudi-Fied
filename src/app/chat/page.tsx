"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Brain,
  CheckCheck,
  CheckCircle2,
  Clock,
  Mic,
  MoreHorizontal,
  Send,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { OwnerShell } from "@/components/OwnerShell";
import { ProductThumb } from "@/components/StoreIllustrations";
import { formatChatHeaderIdentity } from "@/lib/ui-helpers";
import { useIsMounted } from "@/lib/use-is-mounted";

interface Customer {
  id: number;
  shop_id: number;
  name: string;
  phone: string;
  language: "en" | "bn" | "hinglish";
}

interface OrderItem {
  name: string;
  qty: number;
  unit: string;
  unitPrice?: number | null;
  lineTotal?: number | null;
}

interface DraftOrder {
  id: number;
  total: number;
  status: string;
  deliver_on: string | null;
  items: OrderItem[];
}

interface ChatMessage {
  id: number;
  role: "customer" | "assistant" | "system";
  content: string;
  order_id: number | null;
  created_at: string;
}

const QUICK_REPLIES = [
  "5 kg atta and 1 kg sugar please",
  "Same as last time",
  "Same as last week, plus 2 kg atta",
  "২ কেজি চাল আর ১ লিটার সরষের তেল পাঠিয়ে দিন",
  "আরও কিছু যোগ করি",
];

function formatBubbleTime(createdAt: string): string {
  const iso = createdAt.includes("T") ? createdAt : `${createdAt.replace(" ", "T")}Z`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export default function ChatSimulatorPage() {
  const mounted = useIsMounted();
  const [shopInfo, setShopInfo] = useState<{ id: number; name: string } | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [due, setDue] = useState<number>(0);
  const [lastOrderItems, setLastOrderItems] = useState<OrderItem[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [latestDraft, setLatestDraft] = useState<DraftOrder | null>(null);
  const [memoryBriefing, setMemoryBriefing] = useState<string | null>(null);
  const [memoryWarning, setMemoryWarning] = useState<string | null>(null);
  const [listening, setListening] = useState(false);

  const loadCustomers = useCallback(async (preferredId?: number | null) => {
    try {
      const res = await fetch("/api/customers");
      if (res.status === 401) {
        setNeedsAuth(true);
        setShopInfo(null);
        return;
      }
      const data = await res.json();
      if (res.ok && Array.isArray(data.customers)) {
        setNeedsAuth(false);
        setShopInfo(data.shop ?? null);
        setCustomers(data.customers);
        if (data.customers.length > 0) {
          setSelectedCustomerId((prev) => {
            if (
              preferredId &&
              data.customers.some((c: Customer) => c.id === preferredId)
            ) {
              return preferredId;
            }
            return prev ?? data.customers[0].id;
          });
        }
      }
    } catch {
      setError("Failed to load customers. Ensure you are signed in and the database is seeded.");
    }
  }, []);

  const loadThread = useCallback(async (customerId: number) => {
    try {
      const res = await fetch(`/api/chat?customerId=${customerId}`);
      if (res.status === 401) {
        setNeedsAuth(true);
        return;
      }
      const data = await res.json();
      if (res.ok) {
        setMessages(data.messages || []);
        setDue(Number(data.due ?? 0));
        setLastOrderItems(data.lastConfirmedOrder?.items ?? []);
        setLatestDraft(data.latestDraft ?? null);
      }
    } catch {
      setError("Could not load chat history.");
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const custParam = Number(params.get("customerId"));
    const prefill = params.get("prefill");
    queueMicrotask(() => {
      if (prefill) setInput(prefill);
      void loadCustomers(Number.isInteger(custParam) && custParam > 0 ? custParam : null);
    });
  }, [loadCustomers]);

  useEffect(() => {
    if (selectedCustomerId) {
      queueMicrotask(() => {
        void loadThread(selectedCustomerId);
      });
    }
  }, [selectedCustomerId, loadThread]);

  function handleSelectCustomer(customerId: number) {
    setLatestDraft(null);
    setMemoryBriefing(null);
    setMemoryWarning(null);
    setError(null);
    setSelectedCustomerId(customerId);
  }

  function startBengaliVoice() {
    type SpeechWindow = Window & {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: ((e: { error: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: ((e: { error: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
    };

    const w = window as SpeechWindow;
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError("Voice input (Web Speech API) is not supported in this browser. Try Chrome or Edge.");
      return;
    }

    setError(null);
    setListening(true);
    const rec = new SpeechRec();
    rec.lang = "bn-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = (event) => {
      setError(`Voice note error: ${event.error}`);
      setListening(false);
    };
    rec.onend = () => setListening(false);
    rec.start();
  }

  async function handleSend(textToSend?: string) {
    const message = (textToSend ?? input).trim();
    if (!message || !selectedCustomerId || sending) return;

    setSending(true);
    setError(null);
    setMemoryWarning(null);
    if (!textToSend) setInput("");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: selectedCustomerId,
          message,
          idempotencyKey: `chat_${crypto.randomUUID()}`,
        }),
      });
      if (res.status === 401) {
        setNeedsAuth(true);
        return;
      }
      const data = await res.json();
      if (data.memoryBriefing) setMemoryBriefing(data.memoryBriefing);
      if (data.memoryError) setMemoryWarning(data.memoryError);

      if (!res.ok) {
        setError(data.error || "Could not process message.");
      } else if (!data.needsClarification && data.draftOrder) {
        setLatestDraft(data.draftOrder);
      }
      await loadThread(selectedCustomerId);
    } catch {
      setError("Network error while sending message.");
    } finally {
      setSending(false);
    }
  }

  const activeCustomer = customers.find((c) => c.id === selectedCustomerId);
  const headerIdentity = formatChatHeaderIdentity({
    shop: shopInfo,
    customer: activeCustomer,
  });
  const summaryItems = latestDraft?.items ?? [];
  const summarySubtotal = summaryItems.reduce((sum, i) => sum + Number(i.lineTotal ?? 0), 0);
  const summaryTotal = latestDraft ? latestDraft.total : summarySubtotal;

  if (!mounted) {
    return (
      <OwnerShell activeNav="chat">
        <div className="p-6 text-sm text-[#6E5F58]">Loading Mudi-Fied Chat Order...</div>
      </OwnerShell>
    );
  }

  return (
    <OwnerShell activeNav="chat">
      <div className="flex min-h-[calc(100vh-3.5rem)] flex-col bg-[#FFF8EF] lg:h-screen">
        {/* Top Chat Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAD9C7] bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="rounded-full p-2 text-[#292321] transition hover:bg-[#FCEBDD]"
              aria-label="Back to Storefront"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>

            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#8F251F] text-sm font-bold text-[#FFF8EF] shadow-xs">
              মু
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold text-[#292321]">{headerIdentity.title}</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E3F1E8] px-2 py-0.5 text-[11px] font-semibold text-[#2E5E42]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#47765A]" />
                  Online
                </span>
              </div>
              <div className="text-xs text-[#6E5F58]">{headerIdentity.subtitle}</div>
            </div>
          </div>

          {/* Customer Selector & Due Badge */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1.5">
              {customers.map((c) => {
                const selected = c.id === selectedCustomerId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectCustomer(c.id)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      selected
                        ? "bg-[#8F251F] text-[#FFF8EF] shadow-xs"
                        : "border border-[#EAD9C7] bg-[#FFF8EF] text-[#292321] hover:bg-[#FCEBDD]"
                    }`}
                  >
                    {c.name} · {c.language.toUpperCase()}
                  </button>
                );
              })}
            </div>

            {activeCustomer && (
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  due > 0
                    ? "bg-rose-100 text-rose-800"
                    : "bg-[#E3F1E8] text-[#2E5E42]"
                }`}
              >
                SQL Due: ₹{due}
              </span>
            )}

            <Link
              href="/owner"
              className="rounded-full border border-[#EAD9C7] p-1.5 text-[#6E5F58] hover:bg-[#FCEBDD]"
              title="Open Owner Khata"
            >
              <MoreHorizontal className="h-4 w-4" />
            </Link>
          </div>
        </header>

        {/* Main Chat + Order Summary Split */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
          {/* Left: WhatsApp-style Conversation Pane */}
          <div className="flex min-h-[460px] flex-col lg:col-span-8 lg:min-h-0">
            {/* Last Confirmed Order Hint */}
            {lastOrderItems.length > 0 && (
              <div className="flex items-center justify-between border-b border-[#EAD9C7] bg-[#FCEBDD]/55 px-4 py-2 text-xs text-[#292321]">
                <span>
                  <strong className="text-[#8F251F]">Last confirmed order (DB): </strong>
                  {lastOrderItems.map((i) => `${i.qty} ${i.unit} ${i.name}`).join(", ")}
                </span>
                <span className="hidden text-[11px] text-[#6E5F58] sm:inline">
                  Try &ldquo;Same as last time&rdquo;
                </span>
              </div>
            )}

            {/* Message Bubbles */}
            <div className="mudi-chat-bg flex-1 space-y-3.5 overflow-y-auto p-4 sm:p-6">
              {needsAuth ? (
                <div className="mx-auto mt-8 max-w-md rounded-3xl border border-[#EAD9C7] bg-white p-6 text-center shadow-sm">
                  <p className="text-base font-bold text-[#292321]">Sign In Required for Chat Order</p>
                  <p className="mt-1.5 text-xs text-[#6E5F58]">
                    Sign in as the shop owner (to simulate any customer) or with your Customer Khata PIN.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                    <Link
                      href="/login?next=/chat"
                      className="rounded-full bg-[#8F251F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#741C17]"
                    >
                      Owner Sign In
                    </Link>
                    <Link
                      href="/login?tab=customer&next=/chat"
                      className="rounded-full bg-[#47765A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#3A634A]"
                    >
                      Customer PIN Login
                    </Link>
                  </div>
                </div>
              ) : null}

              {/* Greeting bubble when empty */}
              {messages.length === 0 && (
                <div className="flex items-start gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#8F251F] text-xs font-bold text-[#FFF8EF]">
                    মু
                  </div>
                  <div className="max-w-md rounded-2xl rounded-tl-xs border border-[#EAD9C7] bg-white px-4 py-3 text-sm text-[#292321] shadow-xs">
                    <p className="font-medium">নমস্কার! 👋</p>
                    <p className="mt-0.5">আপনি কী কী নিতে চান? (What would you like to order today?)</p>
                  </div>
                </div>
              )}

              {messages.map((m) => {
                const isCustomer = m.role === "customer";
                return (
                  <div
                    key={m.id}
                    className={`flex items-end gap-2 ${
                      isCustomer ? "justify-end" : "justify-start"
                    }`}
                  >
                    {!isCustomer && (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#8F251F] text-[11px] font-bold text-[#FFF8EF]">
                        মু
                      </div>
                    )}

                    <div
                      className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm shadow-xs ${
                        isCustomer
                          ? "rounded-br-xs bg-[#DDF2D1] text-[#292321]"
                          : "rounded-bl-xs border border-[#EAD9C7] bg-white text-[#292321]"
                      }`}
                    >
                      <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                      <div className="mt-1 flex items-center justify-end gap-1.5 text-[10px] text-[#6E5F58]">
                        {m.order_id && (
                          <Link
                            href="/owner/orders"
                            className="mr-auto font-semibold text-[#8F251F] underline"
                          >
                            Draft #{m.order_id} · Review
                          </Link>
                        )}
                        <span>{formatBubbleTime(m.created_at)}</span>
                        {isCustomer && <CheckCheck className="h-3 w-3 text-[#47765A]" />}
                      </div>
                    </div>
                  </div>
                );
              })}

              {sending && (
                <div className="flex items-end gap-2 justify-start">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#8F251F] text-[11px] font-bold text-[#FFF8EF]">
                    মু
                  </div>
                  <div className="rounded-2xl rounded-bl-xs border border-[#EAD9C7] bg-white px-4 py-2.5 text-xs text-[#6E5F58] shadow-xs">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#8F251F]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#8F251F] [animation-delay:120ms]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#8F251F] [animation-delay:240ms]" />
                      <span className="ml-1">Checking memory &amp; catalog prices...</span>
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Geniffy Recall Strip */}
            {(memoryBriefing || memoryWarning) && (
              <div className="border-t border-[#D4E6D9] bg-[#E8F2EB]/70 px-4 py-2.5 text-xs text-[#234732]">
                <div className="flex items-center gap-1.5 font-bold">
                  <Brain className="h-3.5 w-3.5 text-[#47765A]" />
                  <span>Geniffy Memory Recalled Before Drafting:</span>
                </div>
                <p className="mt-0.5 whitespace-pre-wrap">{memoryBriefing}</p>
                {memoryWarning && (
                  <p className="mt-1 font-medium text-[#8F251F]">Notice: {memoryWarning}</p>
                )}
              </div>
            )}

            {error && (
              <div className="border-t border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-800">
                {error}
              </div>
            )}

            {/* Quick Replies + Composer */}
            <div className="border-t border-[#EAD9C7] bg-white p-3.5 sm:px-5">
              <div className="mb-2.5 flex flex-wrap gap-1.5">
                {QUICK_REPLIES.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setInput(sample)}
                    className="rounded-full border border-[#EAD9C7] bg-[#FFF8EF] px-3 py-1 text-xs font-medium text-[#292321] transition hover:border-[#8F251F] hover:bg-[#FCEBDD]"
                  >
                    {sample}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Type a message (English, Bengali, or Hinglish)..."
                  disabled={!selectedCustomerId || sending}
                  className="flex-1 rounded-full border border-[#EAD9C7] bg-[#FFF8EF] px-4 py-2.5 text-sm text-[#292321] placeholder:text-[#6E5F58]/75 focus:border-[#8F251F] focus:outline-none"
                />

                <button
                  type="button"
                  onClick={startBengaliVoice}
                  disabled={!selectedCustomerId || sending || listening}
                  title="Speak Bengali voice note (bn-IN)"
                  className="inline-flex items-center gap-1 rounded-full border border-[#EAD9C7] bg-[#FCEBDD] px-3.5 py-2.5 text-xs font-semibold text-[#8F251F] transition hover:bg-[#F7DEC8] disabled:opacity-50"
                >
                  <Mic className="h-3.5 w-3.5" />
                  <span>{listening ? "Listening..." : "বাংলা"}</span>
                </button>

                <button
                  type="submit"
                  disabled={!selectedCustomerId || sending || !input.trim()}
                  aria-label="Send message"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#8F251F] text-white shadow-xs transition hover:bg-[#741C17] disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>

          {/* Right: Live "Your Order" Summary Panel */}
          <aside className="border-t border-[#EAD9C7] bg-[#FFF8EF] p-4 sm:p-5 lg:col-span-4 lg:border-t-0 lg:border-l">
            <div className="rounded-3xl border border-[#EAD9C7] bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between border-b border-[#F4E8DA] pb-3.5">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="h-4 w-4 text-[#8F251F]" />
                  <h2 className="text-base font-bold text-[#292321]">Your Order</h2>
                </div>
                {latestDraft ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#EFE9F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#5B4578]">
                    <Clock className="h-3 w-3" />
                    Draft #{latestDraft.id}
                  </span>
                ) : (
                  <span className="text-xs text-[#6E5F58]">AI Draft</span>
                )}
              </div>

              {latestDraft && summaryItems.length > 0 ? (
                <>
                  <div className="mt-4 space-y-3">
                    {summaryItems.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <ProductThumb name={item.name} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-[#292321]">
                              {item.name}
                            </div>
                            <div className="text-xs text-[#6E5F58]">
                              {item.qty} {item.unit}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 text-sm font-bold text-[#292321]">
                          {item.lineTotal != null ? `₹${item.lineTotal}` : "TBD"}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 space-y-2 border-t border-[#F4E8DA] pt-4 text-sm">
                    <div className="flex justify-between text-xs text-[#6E5F58]">
                      <span>Catalog Subtotal (SQL)</span>
                      <span>₹{summarySubtotal}</span>
                    </div>
                    {due > 0 && (
                      <div className="flex justify-between text-xs font-semibold text-[#8F251F]">
                        <span>Existing Khata Due</span>
                        <span>₹{due}</span>
                      </div>
                    )}
                    <div className="flex justify-between pt-1 text-base font-extrabold text-[#292321]">
                      <span>Draft Total</span>
                      <span className="text-[#8F251F]">₹{summaryTotal}</span>
                    </div>
                  </div>

                  <div className="mt-4 rounded-xl bg-[#FCEBDD]/75 px-3 py-2 text-xs text-[#6E5F58]">
                    Owner approval required before this draft becomes a confirmed order in the
                    ledger.
                  </div>

                  <Link
                    href="/owner"
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#8F251F] px-4 py-2.5 text-sm font-semibold text-[#FFF8EF] shadow-xs transition hover:bg-[#741C17]"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Review &amp; Confirm Order</span>
                  </Link>
                </>
              ) : (
                <div className="py-8 text-center">
                  <Sparkles className="mx-auto h-8 w-8 text-[#D99A3D]" />
                  <p className="mt-2 text-sm font-semibold text-[#292321]">No active draft yet</p>
                  <p className="mt-1 text-xs leading-relaxed text-[#6E5F58]">
                    Send an order message in the chat (e.g. &ldquo;5 kg atta and 1 kg sugar
                    please&rdquo;) to auto-build a SQL-priced draft here.
                  </p>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </OwnerShell>
  );
}
