"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  LayoutGrid,
  MapPin,
  Menu,
  MessageCircle,
  Navigation,
  Phone,
  Search,
  ShoppingBag,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { MudiLogo } from "@/components/MudiLogo";
import {
  FreshBasketIllustration,
  KiranaShopIllustration,
  ProductThumb,
} from "@/components/StoreIllustrations";
import { buildShopMapLinks } from "@/lib/maps";
import { useIsMounted } from "@/lib/use-is-mounted";

interface CatalogItem {
  id: number;
  shop_id: number;
  name: string;
  aliases_json: string;
  unit: string;
  price_per_unit: number;
}

interface PublicShop {
  id: number;
  name: string;
  phone: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
  map_url?: string | null;
}

const CATEGORIES = [
  { id: "rice", bn: "চাল", en: "Rice & Atta", thumb: "Gobindobhog Rice", match: ["rice", "atta"] },
  { id: "dal", bn: "ডাল", en: "Pulses & Dal", thumb: "Masoor Dal", match: ["dal"] },
  { id: "oil", bn: "তেল", en: "Cooking Oil", thumb: "Mustard Oil", match: ["oil"] },
  { id: "spice", bn: "মসলা", en: "Tea & Spices", thumb: "Darjeeling Tea", match: ["tea", "masala"] },
  { id: "snack", bn: "নাস্তা", en: "Sugar & Snacks", thumb: "Sugar", match: ["sugar", "snack"] },
] as const;

export default function CustomerStorefrontPage() {
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [shop, setShop] = useState<PublicShop | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mounted = useIsMounted();

  const loadCatalog = useCallback(async () => {
    const params = new URLSearchParams(window.location.search);
    const requestedShopId = Number(params.get("shopId"));
    const targetShopId =
      Number.isInteger(requestedShopId) && requestedShopId > 0 ? requestedShopId : 1;

    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const res = await fetch(`/api/catalog?shopId=${targetShopId}`, { cache: "no-store" });
        const raw = await res.text();
        if (!raw.trim()) {
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 450));
            continue;
          }
          throw new Error("Catalog service returned an empty response. Please click Retry.");
        }

        let data: { error?: string; catalog?: CatalogItem[]; shop?: PublicShop | null };
        try {
          data = JSON.parse(raw);
        } catch {
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 450));
            continue;
          }
          throw new Error("Catalog service is restarting. Please click Retry.");
        }

        if (!res.ok) {
          throw new Error(data.error || "Could not load catalog.");
        }
        setError(null);
        setCatalog(data.catalog || []);
        setShop(data.shop || null);
        return;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load products.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void loadCatalog();
    });
  }, [loadCatalog]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((item) => {
      const lowerName = item.name.toLowerCase();
      const aliases = item.aliases_json.toLowerCase();

      if (activeCategory !== "all") {
        const cat = CATEGORIES.find((c) => c.id === activeCategory);
        if (cat && !cat.match.some((kw) => lowerName.includes(kw))) {
          return false;
        }
      }

      if (!q) return true;
      return lowerName.includes(q) || aliases.includes(q) || item.unit.toLowerCase().includes(q);
    });
  }, [catalog, search, activeCategory]);

  return (
    <div className="min-h-screen bg-[#FFF8EF] text-[#292321]">
      {/* Top Storefront Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#EAD9C7] bg-[#FFF8EF]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="/" className="shrink-0">
            <MudiLogo variant="light" showTagline compact />
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-[#292321] md:flex">
            <a
              href="#home"
              className="border-b-2 border-[#8F251F] pb-0.5 font-semibold text-[#8F251F]"
            >
              Home
            </a>
            <a href="#shop" className="transition hover:text-[#8F251F]">
              Shop
            </a>
            <a href="#about" className="transition hover:text-[#8F251F]">
              About
            </a>
            <a href="#contact" className="transition hover:text-[#8F251F]">
              Contact
            </a>
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <Link
              href="/chat"
              className="inline-flex items-center gap-2 rounded-full bg-[#8F251F] px-4 py-2 text-xs font-semibold text-[#FFF8EF] shadow-sm transition hover:bg-[#741C17]"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#47765A] text-white">
                <MessageCircle className="h-3 w-3" />
              </span>
              <span>Order on WhatsApp</span>
            </Link>

            <Link
              href="/account"
              className="inline-flex items-center gap-2 rounded-full border border-[#EAD9C7] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#292321] shadow-xs transition hover:border-[#8F251F]/40 hover:bg-[#FCEBDD]/50"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FCEBDD] text-[#8F251F]">
                <User className="h-3.5 w-3.5" />
              </span>
              <span>My Account</span>
            </Link>

            <Link
              href="/owner"
              className="inline-flex items-center rounded-full border border-[#EAD9C7] bg-[#FCEBDD]/60 px-3 py-1.5 text-xs font-semibold text-[#8F251F] transition hover:bg-[#FCEBDD]"
            >
              Owner
            </Link>
          </div>

          {mounted && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-lg border border-[#EAD9C7] bg-white p-2 text-[#292321] md:hidden"
              aria-label="Toggle navigation"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          )}
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-[#EAD9C7] bg-[#FFF8EF] px-4 py-4 md:hidden">
            <div className="flex flex-col gap-3 text-sm font-medium">
              <a href="#home" onClick={() => setMobileMenuOpen(false)} className="text-[#8F251F]">
                Home
              </a>
              <a href="#shop" onClick={() => setMobileMenuOpen(false)}>
                Shop
              </a>
              <a href="#about" onClick={() => setMobileMenuOpen(false)}>
                About
              </a>
              <a href="#contact" onClick={() => setMobileMenuOpen(false)}>
                Contact
              </a>
              <div className="mt-2 flex flex-wrap gap-2">
                <Link
                  href="/chat"
                  className="inline-flex items-center gap-2 rounded-full bg-[#8F251F] px-4 py-2 text-xs font-semibold text-white"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Order on WhatsApp
                </Link>
                <Link
                  href="/account"
                  className="inline-flex items-center gap-2 rounded-full border border-[#EAD9C7] bg-white px-4 py-2 text-xs font-semibold text-[#292321]"
                >
                  <User className="h-3.5 w-3.5" />
                  My Khata Account
                </Link>
                <Link
                  href="/owner"
                  className="inline-flex items-center gap-2 rounded-full border border-[#EAD9C7] bg-[#FCEBDD] px-4 py-2 text-xs font-semibold text-[#8F251F]"
                >
                  Owner Portal
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-6xl space-y-12 px-4 py-8 sm:px-6">
        {/* Hero Section */}
        <section
          id="home"
          className="relative overflow-hidden rounded-3xl border border-[#EAD9C7] bg-gradient-to-br from-[#FFF8EF] via-[#FFF4E4] to-[#FCEBDD] p-6 shadow-sm sm:p-10"
        >
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FCEBDD] px-3 py-1 text-xs font-semibold text-[#8F251F] ring-1 ring-[#8F251F]/15">
                <Sparkles className="h-3.5 w-3.5 text-[#D99A3D]" />
                পাড়ার মুদি দোকান · Digital Khata
              </span>

              <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-[#8F251F] sm:text-5xl">
                নমস্কার!
              </h1>
              <p className="mt-2 text-2xl font-bold leading-snug text-[#292321] sm:text-3xl">
                পাড়ার মুদি এখন আরও স্মার্ট!
              </p>
              <p className="mt-2.5 max-w-md text-sm leading-relaxed text-[#6E5F58] sm:text-base">
                Your Neighbourhood Store, Now Digital. Groceries at your fingertips with smart
                WhatsApp ordering and transparent khata tracking.
              </p>

              {/* Storefront Product Search */}
              {mounted && (
                <div className="mt-5 flex max-w-md items-center gap-2 rounded-2xl border border-[#EAD9C7] bg-white px-3.5 py-2 shadow-xs focus-within:border-[#8F251F]">
                  <Search className="h-4 w-4 shrink-0 text-[#6E5F58]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search atta, rice, dal, mustard oil..."
                    aria-label="Search groceries"
                    className="w-full bg-transparent text-sm text-[#292321] placeholder:text-[#6E5F58]/70 focus:outline-none"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      className="text-xs font-medium text-[#8F251F] hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  href="/chat"
                  className="inline-flex items-center gap-2.5 rounded-full bg-[#8F251F] px-6 py-3 text-sm font-semibold text-[#FFF8EF] shadow-sm transition hover:bg-[#741C17]"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#47765A] text-white">
                    <MessageCircle className="h-3.5 w-3.5" />
                  </span>
                  <span>Order on WhatsApp</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>

                <a
                  href="#shop"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#EAD9C7] bg-white px-5 py-3 text-sm font-semibold text-[#292321] transition hover:border-[#8F251F]/40 hover:bg-[#FCEBDD]/40"
                >
                  Browse Groceries
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="mx-auto max-w-lg">
                <KiranaShopIllustration />
              </div>
            </div>
          </div>
        </section>

        {/* Shop by Category */}
        <section aria-labelledby="categories-heading">
          <div className="mb-6 flex items-center justify-center gap-4">
            <span className="h-px w-12 bg-[#EAD9C7] sm:w-20" />
            <h2
              id="categories-heading"
              className="text-center text-lg font-bold tracking-tight text-[#292321] sm:text-xl"
            >
              Shop by Category
            </h2>
            <span className="h-px w-12 bg-[#EAD9C7] sm:w-20" />
          </div>

          {mounted && (
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
              {CATEGORIES.map((cat) => {
                const isSelected = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setActiveCategory(isSelected ? "all" : cat.id);
                      document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className={`group flex flex-col items-center rounded-2xl border p-4 text-center transition ${
                      isSelected
                        ? "border-[#8F251F] bg-[#FCEBDD] shadow-sm"
                        : "border-[#EAD9C7] bg-white shadow-xs hover:-translate-y-0.5 hover:border-[#D99A3D] hover:shadow-md"
                    }`}
                  >
                    <ProductThumb name={cat.thumb} size="lg" />
                    <div className="mt-3 text-sm font-bold text-[#292321]">{cat.bn}</div>
                    <div className="text-[11px] text-[#6E5F58]">{cat.en}</div>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setActiveCategory("all");
                  setSearch("");
                  document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" });
                }}
                className="group flex flex-col items-center justify-center rounded-2xl border border-[#EAD9C7] bg-white p-4 text-center shadow-xs transition hover:-translate-y-0.5 hover:border-[#8F251F] hover:shadow-md"
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FCEBDD] text-[#8F251F]">
                  <LayoutGrid className="h-7 w-7" />
                </div>
                <div className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-[#8F251F]">
                  <span>আরও দেখুন</span>
                  <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                </div>
                <div className="text-[11px] text-[#6E5F58]">View All</div>
              </button>
            </div>
          )}
        </section>

        {/* Live Product Catalog (#shop) */}
        <section id="shop" className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-[#292321]">
                Daily Essentials &amp; Pantry Staples
              </h2>
              <p className="text-sm text-[#6E5F58]">
                Live prices from our neighbourhood khata catalog. Tap any item to draft a WhatsApp
                order.
              </p>
            </div>
            {activeCategory !== "all" && mounted && (
              <button
                type="button"
                onClick={() => setActiveCategory("all")}
                className="rounded-full border border-[#EAD9C7] bg-white px-3 py-1 text-xs font-semibold text-[#8F251F] hover:bg-[#FCEBDD]"
              >
                Show all items
              </button>
            )}
          </div>

          {error && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  setError(null);
                  void loadCatalog();
                }}
                className="rounded-full bg-[#8F251F] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[#741C17]"
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-32 animate-pulse rounded-2xl border border-[#EAD9C7] bg-white/70 p-4"
                />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-[#EAD9C7] bg-white p-8 text-center">
              <p className="text-sm font-medium text-[#292321]">
                No items matched &ldquo;{search}&rdquo;.
              </p>
              <p className="mt-1 text-xs text-[#6E5F58]">
                You can still request any item directly in our WhatsApp Order chat!
              </p>
              <Link
                href="/chat"
                className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#8F251F] px-4 py-2 text-xs font-semibold text-white"
              >
                Request on WhatsApp <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProducts.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#EAD9C7] bg-white p-4 shadow-xs transition hover:border-[#D99A3D] hover:shadow-md"
                >
                  <div className="flex items-start gap-3.5">
                    <ProductThumb name={item.name} size="lg" />
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-base font-bold text-[#292321]">{item.name}</h3>
                      <p className="mt-0.5 text-xs text-[#6E5F58]">Unit: 1 {item.unit}</p>
                      <div className="mt-2 inline-flex items-baseline gap-1">
                        <span className="text-lg font-extrabold text-[#8F251F]">
                          ₹{item.price_per_unit}
                        </span>
                        <span className="text-xs text-[#6E5F58]">/ {item.unit}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#F4E8DA] pt-3">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#47765A]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      In stock · Same-day delivery
                    </span>
                    <Link
                      href={`/chat?prefill=${encodeURIComponent(`1 ${item.unit} ${item.name} please`)}`}
                      className="inline-flex items-center gap-1 rounded-full bg-[#FCEBDD] px-3 py-1.5 text-xs font-semibold text-[#8F251F] transition hover:bg-[#8F251F] hover:text-white"
                    >
                      Order <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Bottom Promotional Banner */}
        <section className="overflow-hidden rounded-3xl bg-gradient-to-r from-[#6F1915] via-[#8F251F] to-[#A6332C] px-6 py-5 text-[#FFF8EF] shadow-md sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15">
                <ShoppingBag className="h-6 w-6 text-[#FCEBDD]" />
              </div>
              <div>
                <h2 className="text-xl font-bold sm:text-2xl">ঘরের কাছেই, সবার জন্য</h2>
                <p className="mt-0.5 text-xs tracking-wide text-[#FCEBDD]/90 sm:text-sm">
                  Fresh • Affordable • Reliable
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <FreshBasketIllustration className="hidden h-16 w-24 sm:block" />
              <Link
                href="/chat"
                className="inline-flex items-center gap-2 rounded-full bg-[#FFF8EF] px-5 py-2.5 text-sm font-bold text-[#8F251F] shadow-sm transition hover:bg-[#FCEBDD]"
              >
                <span>Shop Now</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        {/* About & Contact */}
        <section className="grid gap-6 md:grid-cols-2">
          <div
            id="about"
            className="rounded-2xl border border-[#EAD9C7] bg-white p-6 shadow-xs"
          >
            <h2 className="text-lg font-bold text-[#292321]">About Mudi-Fied</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#6E5F58]">
              Built for neighbourhood kirana shops, Burrabazar wholesalers, and home kitchens. Send
              your grocery list in English, Bengali, or Hinglish—or simply say &ldquo;same as last
              time&rdquo;. Our AI remembers your usual items while keeping every rupee verified in
              the shop&apos;s Digital Khata.
            </p>
          </div>

          <div
            id="contact"
            className="rounded-2xl border border-[#EAD9C7] bg-white p-6 shadow-xs"
          >
            {(() => {
              const displayName = shop?.name || "Mudi-Fied Kirana";
              const displayAddress =
                shop?.address?.trim() || "Sector I, Salt Lake, Kolkata 700064";
              const displayPhone =
                shop?.phone?.trim() || "+91 90000 00000 (WhatsApp & Phone Orders)";
              const mapLinks = buildShopMapLinks({
                shopName: displayName,
                address: displayAddress,
                latitude: shop?.latitude ?? null,
                longitude: shop?.longitude ?? null,
                mapUrl: shop?.map_url ?? null,
              });

              return (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-[#292321]">
                      Visit or Call {displayName}
                    </h2>
                    {mapLinks.directionsUrl && (
                      <a
                        href={mapLinks.directionsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#47765A] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#3A634A]"
                      >
                        <Navigation className="h-3.5 w-3.5" />
                        <span>Get Directions</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  <div className="mt-3 space-y-2 text-sm text-[#6E5F58]">
                    <div className="flex items-start gap-2.5">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#8F251F]" />
                      <span>{displayAddress}</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Phone className="h-4 w-4 shrink-0 text-[#8F251F]" />
                      <span>{displayPhone}</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Clock className="h-4 w-4 shrink-0 text-[#8F251F]" />
                      <span>Open daily · 7:00 AM – 10:00 PM IST</span>
                    </div>
                  </div>

                  {mapLinks.embedUrl && (
                    <div className="mt-4 overflow-hidden rounded-2xl border border-[#EAD9C7] bg-[#FFF8EF]">
                      <iframe
                        title={`${displayName} Google Maps Location`}
                        src={mapLinks.embedUrl}
                        className="h-52 w-full border-0"
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                      />
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </section>
      </main>
    </div>
  );
}
