# Mudi-Fied — Digital Khata for Neighbourhood Retail

Built for **Studio1 Buildathon 2026 (Kolkata) · PS-02: "Digital Khata for Neighbourhood Retail"**.

## What Problem This Solves & Who It Helps

Neighbourhood kirana stores, Burrabazar wholesalers, and home kitchens across Kolkata take daily orders over WhatsApp and phone calls in English, Bengali, and Hinglish. Customer credit (*baki* / khata) is scribbled in a paper notebook that only the shop owner understands, repeat orders like *"same as last week, plus 2 kg atta"* require manual hunting through old chats, and due collections slip through the cracks.

Mudi-Fied turns unstructured customer messages into structured order drafts, keeps **SQLite as the deterministic source of truth for money and dues**, and uses **Geniffy** as the per-customer memory layer for usual items, preferences, language, and payment/delivery promises.

## Before vs. After Geniffy Memory

| Before (Paper Khata + Stateless Chat) | After (Mudi-Fied + Geniffy Memory) |
| --- | --- |
| *"Same as last time"* forces the owner to scroll old WhatsApp threads | Recalls customer memory via Geniffy `briefing()` + copies last confirmed SQLite order |
| Preferences (less sugar, loose tea pack) & verbal promises get forgotten | Dated facts and confirmed outcomes are saved with `[cust:<id>]` tags |
| Stale notes like *"owes ₹950"* mislead later conversations after partial payments | `correct()` retires stale memory facts and updates balances when payments arrive |
| Dues, deliveries, and promises live across scattered notebooks | Owner Khata (`/owner`) lists drafts, today's deliveries, today's collections, and copyable reminders in EN/BN/Hinglish |

## Where Geniffy Is Used

All Geniffy SDK calls live in **one** module (`src/lib/memory.ts`), which exposes only `space_for` / `space`, `recall`, `remember`, `correct`, and `forget`.

- **Space isolation & shop-level grouping:** Each customer gets an isolated space `shop_<shopId>_cust_<customerId>`, and every note saved is also prefixed `[cust:<customerId>]`. Shop-level grouping is done via the `shop_<id>` prefix (combined with SQLite `memory_refs` tracking), so **"Forget shop data"** erases every customer space belonging to that shop.
- [src/lib/memory.ts](src/lib/memory.ts) — Single shared `Geniffy` client per process, `X-Request-ID` logging, `try/catch` error wrapping, `briefing()`, `context()`, `memories.add()`, `memories.correct()`, and `forgetSpace()`.
- [src/app/api/chat/route.ts](src/app/api/chat/route.ts) — Calls `recall(shopId, customerId, cue)` **before** Gemini parses the customer's message into a `zod`-validated draft order.
- [src/app/api/orders/[id]/confirm/route.ts](src/app/api/orders/[id]/confirm/route.ts) — Calls `remember()` **after** the owner confirms an order, recording the dated order, payment, and any payment promise (never saving unconfirmed drafts or LLM guesses).
- [src/app/api/payments/route.ts](src/app/api/payments/route.ts) — Updates SQLite payments, recomputes due in SQL, and calls `correct()` on stale Geniffy balance memories plus `remember()` for the payment event.
- [src/app/api/orders/[id]/route.ts](src/app/api/orders/[id]/route.ts) — Calls `remember()` when a delivery is completed and `correct()` if a confirmed order is edited.
- [src/app/api/memory/route.ts](src/app/api/memory/route.ts) — Powers the owner dashboard's **"What do you remember?"** (`recall(..., { includeContext: true })`) and **"Forget this customer / Forget shop data"** (`forget()`) controls.
- [tests/memory.test.ts](tests/memory.test.ts) — Integration test exercising `remember()`, `space_for(...).sources.wait(sourceId)`, `recall()`, cross-customer isolation, and `forget()`.

## Setup & Run Instructions

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in your server-side keys (never commit `.env.local`):
   ```bash
   GENIFFY_API_KEY=...
   GEMINI_API_KEY=...
   ```
3. **Seed fake test data (1 shop, 4 fake customers including Rina, fake catalog prices):**
   ```bash
   npm run seed
   ```
4. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000/chat](http://localhost:3000/chat) and [http://localhost:3000/owner](http://localhost:3000/owner).
5. **Run the Geniffy memory integration test:**
   ```bash
   npm run test:memory
   ```

## 4-Step Demo Script (`SAVE -> RETURN -> RETRIEVE -> CONTINUE`)

1. **SAVE:** Open `/chat`, select **Rina**, and send: `"5 kg atta and 1 kg sugar please"`. Go to `/owner`, review **Draft #4** (`₹900` from SQLite catalog prices), enter **Paid Now: `450`**, and click **Confirm Order**. SQLite records `₹450` due and Geniffy remembers the dated order & balance.
2. **RETURN:** Restart `npm run dev` (or open a fresh incognito browser session) and return to `/chat`.
3. **RETRIEVE:** Select **Rina** and send `"Same as last time"` (or `"Same as last week, plus 2 kg atta"`). Geniffy recalls Rina's memory via `briefing()` and SQLite supplies her last confirmed order.
4. **CONTINUE:** Check `/owner` — the new draft is pre-filled with the **`Due ₹450`** badge flagged, and clicking **Draft reminder** produces an editable reminder with a **Copy Reminder** button.

## Stretch Features

- **Bengali Voice Notes (`bn-IN`):** On `/chat`, click **🎤 বাংলা** to dictate an order in Bengali via the browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition` with `lang = "bn-IN"`).
- **ESP32 + HX711 Smart Scale (`/api/scale`):** Hardware or the **"Simulate Scale"** card on `/owner` can `POST /api/scale` with `{ customer, item, kg }` to create a priced draft order for loose goods awaiting owner approval.

