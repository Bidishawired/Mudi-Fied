import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-4 py-12">
      <div className="rounded-2xl border border-[#e7decb] bg-white p-8 shadow-sm">
        <span className="inline-flex items-center rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold tracking-wide text-amber-900">
          STUDIO1 BUILDATHON 2026 · PS-02
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-stone-900 sm:text-4xl">
          Mudi-Fied Digital Khata
        </h1>
        <p className="mt-3 max-w-2xl text-base text-stone-600">
          Turn customer WhatsApp messages into structured orders, remember each customer&apos;s usual
          items, dues, and promises with Geniffy, and run your daily deliveries and collections
          from one ledger.
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <Link
            href="/chat"
            className="group rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 transition hover:border-emerald-400 hover:bg-emerald-50"
          >
            <div className="text-sm font-semibold text-emerald-900">Customer Chat Simulator →</div>
            <p className="mt-1 text-sm text-emerald-800/80">
              Send WhatsApp-style orders in English, Bengali, or Hinglish and preview AI-drafted
              orders.
            </p>
          </Link>

          <Link
            href="/owner"
            className="group rounded-xl border border-amber-200 bg-amber-50/70 p-5 transition hover:border-amber-400 hover:bg-amber-50"
          >
            <div className="text-sm font-semibold text-amber-900">Owner Khata Dashboard →</div>
            <p className="mt-1 text-sm text-amber-800/80">
              Approve draft orders, track today&apos;s deliveries and collections, inspect memory,
              and draft payment reminders.
            </p>
          </Link>
        </div>
      </div>
    </main>
  );
}
