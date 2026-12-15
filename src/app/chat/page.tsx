"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { NavBar } from "@/components/NavBar";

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

const SAMPLE_MESSAGES = [
  "5 kg atta and 1 kg sugar please",
  "Same as last time",
  "Same as last week, plus 2 kg atta",
  "২ কেজি চাল আর ১ লিটার সরষের তেল পাঠিয়ে দিন",
];

export default function ChatSimulatorPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [due, setDue] = useState<number>(0);
  const [lastOrderItems, setLastOrderItems] = useState<OrderItem[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latestDraft, setLatestDraft] = useState<DraftOrder | null>(null);
  const [memoryBriefing, setMemoryBriefing] = useState<string | null>(null);
  const [memoryWarning, setMemoryWarning] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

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

  const loadCustomers = useCallback(async () => {
    try {
      const res = await fetch("/api/customers?shopId=1");
      const data = await res.json();
      if (res.ok && Array.isArray(data.customers)) {
        setCustomers(data.customers);
        if (data.customers.length > 0) {
          setSelectedCustomerId((prev) => prev ?? data.customers[0].id);
        }
      }
    } catch {
      setError("Failed to load customers. Did you run the seed script?");
    }
  }, []);

  const loadThread = useCallback(async (customerId: number) => {
    try {
      const res = await fetch(`/api/chat?customerId=${customerId}`);
      const data = await res.json();
      if (res.ok) {
        setMessages(data.messages || []);
        setDue(Number(data.due ?? 0));
        setLastOrderItems(data.lastConfirmedOrder?.items ?? []);
      }
    } catch {
      setError("Could not load chat history.");
    }
  }, []);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  useEffect(() => {
    if (selectedCustomerId) {
      setLatestDraft(null);
      setMemoryBriefing(null);
      setMemoryWarning(null);
      setError(null);
      loadThread(selectedCustomerId);
    }
  }, [selectedCustomerId, loadThread]);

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
          shopId: 1,
          customerId: selectedCustomerId,
          message,
        }),
      });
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

  if (!mounted) {
    return (
      <div className="min-h-screen bg-[#fbf8f1]">
        <NavBar />
        <main className="mx-auto max-w-4xl px-4 py-6 text-sm text-stone-500">
          Loading WhatsApp Order Simulator...
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fbf8f1]">
      <NavBar />

      <main className="mx-auto max-w-4xl px-4 py-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-stone-900">WhatsApp Order Simulator</h1>
            <p className="text-sm text-stone-600">
              Simulate a customer message. AI recalls Geniffy memory &amp; drafts an order for owner
              approval.
            </p>
          </div>
          <Link
            href="/owner"
            className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-900 hover:bg-amber-100"
          >
            Open Owner Khata →
          </Link>
        </div>

        {/* Customer selector */}
        <section className="mb-4 rounded-xl border border-[#e7decb] bg-white p-4 shadow-xs">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
              Select Customer
            </span>
            {activeCustomer && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  due > 0 ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800"
                }`}
              >
                SQL Due: ₹{due}
              </span>
            )}
          </div>

          {customers.length === 0 ? (
            <p className="text-sm text-amber-800">
              No customers found. Run <code className="rounded bg-stone-100 px-1.5 py-0.5">npm run seed</code>{" "}
              first.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {customers.map((c) => {
                const selected = c.id === selectedCustomerId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCustomerId(c.id)}
                    className={`rounded-lg border px-3 py-2 text-left text-sm transition ${
                      selected
                        ? "border-emerald-600 bg-emerald-50 text-emerald-950 shadow-xs"
                        : "border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-300"
                    }`}
                  >
                    <div className="font-semibold">{c.name}</div>
                    <div className="text-[11px] text-stone-500">
                      {c.phone} · {c.language.toUpperCase()}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {lastOrderItems.length > 0 && (
            <div className="mt-3 rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-600">
              <span className="font-semibold text-stone-700">Last confirmed order (DB): </span>
              {lastOrderItems.map((i) => `${i.qty} ${i.unit} ${i.name}`).join(", ")}
            </div>
          )}
        </section>

        {/* Chat window */}
        <section className="overflow-hidden rounded-2xl border border-[#e7decb] bg-white shadow-sm">
          <div className="flex items-center justify-between bg-[#075e54] px-4 py-3 text-white">
            <div>
              <div className="text-sm font-semibold">
                {activeCustomer ? activeCustomer.name : "Select a customer"}
              </div>
              <div className="text-xs text-emerald-100">
                {activeCustomer
                  ? `${activeCustomer.phone} · Space shop_1_cust_${activeCustomer.id}`
                  : "No active chat"}
              </div>
            </div>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium">
              AI Draft Mode
            </span>
          </div>

          <div className="min-h-[280px] max-h-[420px] space-y-3 overflow-y-auto bg-[#efeae2] p-4">
            {messages.length === 0 ? (
              <div className="mx-auto max-w-sm rounded-xl bg-white/85 px-4 py-3 text-center text-xs text-stone-600">
                Send a WhatsApp-style order below. Example: &ldquo;5 kg atta and 1 kg sugar&rdquo;
                or &ldquo;same as last time&rdquo;.
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === "customer" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[82%] rounded-xl px-3.5 py-2 text-sm shadow-xs ${
                      m.role === "customer"
                        ? "bg-[#d9fdd3] text-stone-900"
                        : "bg-white text-stone-800"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{m.content}</p>
                    {m.order_id && (
                      <Link
                        href="/owner"
                        className="mt-1.5 inline-block text-xs font-semibold text-amber-800 underline"
                      >
                        Review Draft #{m.order_id} on Owner Khata →
                      </Link>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Latest draft preview */}
          {latestDraft && (
            <div className="border-t border-amber-200 bg-amber-50/90 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wide text-amber-900">
                    Draft #{latestDraft.id} · Awaiting Owner Approval
                  </span>
                  <div className="mt-0.5 text-sm text-stone-800">
                    {latestDraft.items.map((i) => `${i.qty} ${i.unit} ${i.name}`).join(" + ")} ·{" "}
                    <span className="font-semibold">₹{latestDraft.total}</span>
                  </div>
                </div>
                <Link
                  href="/owner"
                  className="rounded-lg bg-amber-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-900"
                >
                  Approve on Owner Khata
                </Link>
              </div>
            </div>
          )}

          {/* Memory recall inspector strip */}
          {(memoryBriefing || memoryWarning) && (
            <div className="border-t border-stone-200 bg-stone-50 px-4 py-2.5 text-xs text-stone-700">
              <div className="font-semibold text-stone-800">Geniffy Memory Recalled Before Drafting:</div>
              <p className="mt-0.5 whitespace-pre-wrap text-stone-600">{memoryBriefing}</p>
              {memoryWarning && (
                <p className="mt-1 text-amber-800">Note: {memoryWarning}</p>
              )}
            </div>
          )}

          {error && (
            <div className="border-t border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-800">
              {error}
            </div>
          )}

          {/* Sample quick chips + input bar */}
          <div className="border-t border-stone-200 bg-white p-3">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {SAMPLE_MESSAGES.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setInput(sample)}
                  className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs text-stone-700 hover:border-emerald-400 hover:bg-emerald-50"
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
              className="flex gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Type customer message (English, Bengali, or Hinglish)..."
                disabled={!selectedCustomerId || sending}
                className="flex-1 rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={startBengaliVoice}
                disabled={!selectedCustomerId || sending || listening}
                title="Speak Bengali voice note (bn-IN)"
                className="rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-50"
              >
                {listening ? "Listening (bn-IN)..." : "🎤 বাংলা"}
              </button>
              <button
                type="submit"
                disabled={!selectedCustomerId || sending || !input.trim()}
                className="rounded-xl bg-[#075e54] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#064e46] disabled:opacity-50"
              >
                {sending ? "Drafting..." : "Send"}
              </button>
            </form>
          </div>
        </section>
      </main>
    </div>
  );
}
