"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Lock,
  Phone,
  ShieldCheck,
  Store,
  UserPlus,
} from "lucide-react";
import { MudiLogo } from "@/components/MudiLogo";
import { ShopLocationPicker, type ShopLocationValue } from "@/components/ShopLocationPicker";

type LoginTab = "owner" | "register" | "customer";

interface AuthMeSummary {
  authenticated: boolean;
  hasAnyOwner?: boolean;
  role?: "owner" | "customer";
  shop?: { id: number; name: string } | null;
  owner?: { name: string; email: string } | null;
  customer?: { name: string; phone: string } | null;
}

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get("tab");
  const nextPath = searchParams.get("next");

  const [tab, setTab] = useState<LoginTab>(
    initialTabParam === "register"
      ? "register"
      : initialTabParam === "customer"
      ? "customer"
      : "owner"
  );
  const [me, setMe] = useState<AuthMeSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Owner Sign In state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  // Owner Register state
  const [regName, setRegName] = useState("");
  const [regShopName, setRegShopName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regAddress, setRegAddress] = useState("");
  const [regClaimCode, setRegClaimCode] = useState("");
  const [regLocation, setRegLocation] = useState<ShopLocationValue>({
    latitude: "",
    longitude: "",
    mapUrl: "",
  });

  // Customer Login state
  const [custShopId, setCustShopId] = useState("1");
  const [custPhone, setCustPhone] = useState("");
  const [custPin, setCustPin] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data: AuthMeSummary) => {
        if (!active) return;
        setMe(data);
        if (data && data.hasAnyOwner === false && !initialTabParam) {
          setTab("register");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialTabParam]);

  async function handleOwnerLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Sign in failed.");
      }
      setNotice(`Signed in as ${data.owner?.name || "Owner"}. Redirecting...`);
      router.push(nextPath || "/owner");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const latNum =
        regLocation.latitude.trim() !== "" ? Number(regLocation.latitude) : null;
      const lngNum =
        regLocation.longitude.trim() !== "" ? Number(regLocation.longitude) : null;

      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: regName,
          shopName: regShopName,
          email: regEmail,
          password: regPassword,
          phone: regPhone,
          address: regAddress,
          latitude: latNum !== null && Number.isFinite(latNum) ? latNum : null,
          longitude: lngNum !== null && Number.isFinite(lngNum) ? lngNum : null,
          mapUrl: regLocation.mapUrl.trim() || null,
          ...(me?.hasAnyOwner === false ? { claimCode: regClaimCode.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Registration failed.");
      }
      setNotice(`Shop "${data.shop?.name}" is ready! Redirecting...`);
      router.push(nextPath || "/owner");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCustomerLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/customer-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopId: Number(custShopId) || 1,
          phone: custPhone,
          pin: custPin,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Customer sign in failed.");
      }
      setNotice(`Welcome back, ${data.customer?.name}! Redirecting...`);
      router.push(nextPath || "/account");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Customer sign in failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setMe({ authenticated: false, hasAnyOwner: me?.hasAnyOwner });
    setNotice("Signed out cleanly.");
  }

  return (
    <div className="min-h-screen bg-[#FFF8EF] text-[#292321]">
      <header className="border-b border-[#EAD9C7] bg-[#FFF8EF]/95">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/">
            <MudiLogo compact />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EAD9C7] bg-white px-4 py-2 text-xs font-semibold text-[#5E4A44] transition hover:border-[#8F251F]/30 hover:text-[#8F251F]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Storefront</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-xl px-4 py-10 sm:px-6">
        {me?.authenticated && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#47765A]/30 bg-[#EDF4EC] px-4 py-3 text-sm text-[#2E593F]">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Signed in as{" "}
                <strong>
                  {me.role === "owner" ? me.owner?.name : me.customer?.name}
                </strong>{" "}
                ({me.shop?.name})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href={me.role === "owner" ? "/owner" : "/account"}
                className="rounded-lg bg-[#47765A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3A634A]"
              >
                Open {me.role === "owner" ? "Dashboard" : "My Khata"}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg border border-[#47765A]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#2E593F] hover:bg-[#FFF8EF]"
              >
                Sign Out
              </button>
            </div>
          </div>
        )}

        <div className="overflow-hidden rounded-3xl border border-[#EAD9C7] bg-white shadow-sm">
          <div className="bg-[#8F251F] px-6 py-6 text-[#FFF8EF]">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold">
              <ShieldCheck className="h-3.5 w-3.5 text-[#D99A3D]" />
              <span>Multi-Shop Protected Khata Access</span>
            </div>
            <h1 className="mt-3 text-2xl font-bold">Mudi-Fied Account &amp; Shop Portal</h1>
            <p className="mt-1 text-xs text-[#FCEBDD]/90">
              Owners manage orders, stock &amp; dues. Customers view balances &amp; order on WhatsApp-style chat.
            </p>
          </div>

          <div className="grid grid-cols-3 border-b border-[#EAD9C7] bg-[#FFF8EF]">
            <button
              type="button"
              onClick={() => {
                setTab("owner");
                setError("");
              }}
              className={`px-3 py-3 text-xs font-semibold transition sm:text-sm ${
                tab === "owner"
                  ? "border-b-2 border-[#8F251F] bg-white text-[#8F251F]"
                  : "text-[#6D5E57] hover:text-[#292321]"
              }`}
            >
              Owner Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("register");
                setError("");
              }}
              className={`px-3 py-3 text-xs font-semibold transition sm:text-sm ${
                tab === "register"
                  ? "border-b-2 border-[#8F251F] bg-white text-[#8F251F]"
                  : "text-[#6D5E57] hover:text-[#292321]"
              }`}
            >
              Register Shop
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("customer");
                setError("");
              }}
              className={`px-3 py-3 text-xs font-semibold transition sm:text-sm ${
                tab === "customer"
                  ? "border-b-2 border-[#8F251F] bg-white text-[#8F251F]"
                  : "text-[#6D5E57] hover:text-[#292321]"
              }`}
            >
              Customer PIN
            </button>
          </div>

          <div className="p-6">
            {error && (
              <div className="mb-4 rounded-xl border border-[#8F251F]/30 bg-[#FBE9E7] px-4 py-3 text-xs font-medium text-[#8F251F]">
                {error}
              </div>
            )}
            {notice && (
              <div className="mb-4 rounded-xl border border-[#47765A]/30 bg-[#EDF4EC] px-4 py-3 text-xs font-medium text-[#2E593F]">
                {notice}
              </div>
            )}

            {me?.hasAnyOwner === false && tab === "register" && (
              <div className="mb-4 rounded-xl border border-[#D99A3D]/40 bg-[#FFF4DC] px-4 py-3 text-xs text-[#6B4A10]">
                <strong>Protected First-Time Setup:</strong> Claiming Starter Shop #1 requires either running{" "}
                <code className="rounded bg-white/80 px-1 py-0.5 font-mono">npm run bootstrap-owner</code>{" "}
                in the server terminal or entering the one-time server{" "}
                <code className="rounded bg-white/80 px-1 py-0.5 font-mono">OWNER_CLAIM_CODE</code> below. Once claimed, bootstrap is permanently locked.
              </div>
            )}

            {tab === "owner" && (
              <form onSubmit={handleOwnerLogin} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5E4A44]">
                    Owner Email
                  </label>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="owner@shop.in"
                    className="w-full rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/50 px-3.5 py-2.5 text-sm outline-none focus:border-[#8F251F]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5E4A44]">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/50 px-3.5 py-2.5 text-sm outline-none focus:border-[#8F251F]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#8F251F] px-4 py-3 text-sm font-semibold text-[#FFF8EF] shadow-sm transition hover:bg-[#7A1E19] disabled:opacity-50"
                >
                  <Lock className="h-4 w-4" />
                  <span>{loading ? "Signing In..." : "Sign In to Owner Khata"}</span>
                </button>
              </form>
            )}

            {tab === "register" && (
              <form onSubmit={handleRegister} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#5E4A44]">
                      Your Name
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="e.g. Subhajit Das"
                      className="w-full rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/50 px-3.5 py-2.5 text-sm outline-none focus:border-[#8F251F]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#5E4A44]">
                      Shop Name
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={regShopName}
                      onChange={(e) => setRegShopName(e.target.value)}
                      placeholder="e.g. Maa Kali Bhandar"
                      className="w-full rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/50 px-3.5 py-2.5 text-sm outline-none focus:border-[#8F251F]"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5E4A44]">
                    Owner Email
                  </label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="owner@shop.in"
                    className="w-full rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/50 px-3.5 py-2.5 text-sm outline-none focus:border-[#8F251F]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5E4A44]">
                    Password (min 8 chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="w-full rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/50 px-3.5 py-2.5 text-sm outline-none focus:border-[#8F251F]"
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#5E4A44]">
                      Shop Phone (optional)
                    </label>
                    <input
                      type="text"
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="+91 98..."
                      className="w-full rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/50 px-3.5 py-2.5 text-sm outline-none focus:border-[#8F251F]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#5E4A44]">
                      Area / Address (optional)
                    </label>
                    <input
                      type="text"
                      value={regAddress}
                      onChange={(e) => setRegAddress(e.target.value)}
                      placeholder="Gariahat, Kolkata"
                      className="w-full rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/50 px-3.5 py-2.5 text-sm outline-none focus:border-[#8F251F]"
                    />
                  </div>
                </div>
                {me?.hasAnyOwner === false && (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#5E4A44]">
                      One-Time Owner Claim Code
                    </label>
                    <input
                      type="password"
                      required
                      value={regClaimCode}
                      onChange={(e) => setRegClaimCode(e.target.value)}
                      placeholder="Server OWNER_CLAIM_CODE (or run npm run bootstrap-owner)"
                      className="w-full rounded-xl border border-[#D99A3D]/60 bg-[#FFF4DC]/50 px-3.5 py-2.5 text-sm outline-none focus:border-[#8F251F]"
                    />
                  </div>
                )}
                <ShopLocationPicker
                  shopName={regShopName}
                  address={regAddress}
                  value={regLocation}
                  onChange={setRegLocation}
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#8F251F] px-4 py-3 text-sm font-semibold text-[#FFF8EF] shadow-sm transition hover:bg-[#7A1E19] disabled:opacity-50"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>{loading ? "Creating Shop..." : "Create Shop & Sign In"}</span>
                </button>
              </form>
            )}

            {tab === "customer" && (
              <form onSubmit={handleCustomerLogin} className="space-y-4">
                <div className="rounded-xl border border-[#EAD9C7] bg-[#FFF8EF] px-3.5 py-2.5 text-xs text-[#6D5E57]">
                  <Store className="mr-1.5 inline h-3.5 w-3.5 text-[#8F251F]" />
                  Ask your shopkeeper to set your 4+ digit Khata PIN in their Customer Ledger.
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5E4A44]">
                    Shop ID
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={custShopId}
                    onChange={(e) => setCustShopId(e.target.value)}
                    className="w-full rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/50 px-3.5 py-2.5 text-sm outline-none focus:border-[#8F251F]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5E4A44]">
                    Registered Phone Number
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#8C7A72]" />
                    <input
                      type="text"
                      required
                      value={custPhone}
                      onChange={(e) => setCustPhone(e.target.value)}
                      placeholder="+91 90000 00001"
                      className="w-full rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/50 py-2.5 pl-9 pr-3.5 text-sm outline-none focus:border-[#8F251F]"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#5E4A44]">
                    Khata PIN
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#8C7A72]" />
                    <input
                      type="password"
                      required
                      minLength={4}
                      value={custPin}
                      onChange={(e) => setCustPin(e.target.value)}
                      placeholder="4+ digits"
                      className="w-full rounded-xl border border-[#EAD9C7] bg-[#FFF8EF]/50 py-2.5 pl-9 pr-3.5 text-sm outline-none focus:border-[#8F251F]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#47765A] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-[#3A634A] disabled:opacity-50"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>{loading ? "Verifying PIN..." : "View My Khata"}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#FFF8EF] text-sm text-[#6D5E57]">
          Loading portal...
        </div>
      }
    >
      <LoginFormInner />
    </Suspense>
  );
}
