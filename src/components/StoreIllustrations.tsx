"use client";

import React from "react";

export function KiranaShopIllustration({ className = "w-full h-auto" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 560 400"
      className={className}
      role="img"
      aria-label="Illustration of a warm Bengali neighbourhood kirana store"
    >
      <defs>
        <linearGradient id="skyWarm" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FCEBDD" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#FFF8EF" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="shopGlow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF0C2" />
          <stop offset="100%" stopColor="#F8D48B" />
        </linearGradient>
        <linearGradient id="groundGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#F5E1CC" />
          <stop offset="100%" stopColor="#FCEBDD" />
        </linearGradient>
      </defs>

      {/* Soft Warm Skyline Backdrop */}
      <ellipse cx="290" cy="190" rx="245" ry="165" fill="url(#skyWarm)" />
      <rect x="42" y="135" width="46" height="175" rx="6" fill="#F2DEC8" opacity="0.65" />
      <rect x="96" y="160" width="38" height="150" rx="5" fill="#EAD0B6" opacity="0.6" />
      <rect x="470" y="145" width="48" height="165" rx="6" fill="#F2DEC8" opacity="0.65" />

      {/* Ground */}
      <ellipse cx="285" cy="340" rx="250" ry="26" fill="url(#groundGrad)" />

      {/* Main Kirana Building */}
      <rect x="135" y="102" width="305" height="232" rx="12" fill="#FFFDF9" stroke="#C8A98E" strokeWidth="2.5" />
      <rect x="148" y="156" width="279" height="166" rx="8" fill="url(#shopGlow)" stroke="#B58152" strokeWidth="2" />

      {/* Wooden Shelves & Jars Inside Store */}
      {[196, 238, 280].map((y, rowIdx) => (
        <g key={y}>
          <rect x="154" y={y} width="267" height="5" rx="2" fill="#9E5E36" />
          {[168, 200, 232, 264, 296, 328, 360, 392].map((x, idx) => {
            const fills = ["#8F251F", "#D99A3D", "#47765A", "#C46D3B"];
            const jarColor = fills[(rowIdx + idx) % fills.length];
            return (
              <g key={x}>
                <rect x={x} y={y - 26} width="20" height="24" rx="4" fill="#FFF9F0" stroke="#A66D42" strokeWidth="1.3" />
                <rect x={x + 2} y={y - 20} width="16" height="16" rx="2" fill={jarColor} opacity="0.82" />
                <rect x={x + 3} y={y - 29} width="14" height="4" rx="1.5" fill="#741C17" />
              </g>
            );
          })}
        </g>
      ))}

      {/* Store Signboard "মুদি" */}
      <rect x="228" y="64" width="120" height="42" rx="8" fill="#8F251F" stroke="#F8D48B" strokeWidth="2.5" />
      <text
        x="288"
        y="93"
        textAnchor="middle"
        fill="#FFF8EF"
        fontSize="24"
        fontWeight="700"
      >
        মুদি
      </text>

      {/* Striped Awning */}
      <path d="M116 154 L144 106 H432 L460 154 Z" fill="#8F251F" stroke="#6E1813" strokeWidth="2" />
      {[155, 205, 255, 305, 355, 405].map((x, i) => (
        <path
          key={x}
          d={`M${x} 106 L${x - 16 + i * 2} 154 H${x + 12 + i * 2} L${x + 24} 106 Z`}
          fill="#FFF8EF"
          opacity="0.92"
        />
      ))}
      {Array.from({ length: 14 }).map((_, i) => (
        <circle
          key={i}
          cx={128 + i * 24.5}
          cy="155"
          r="9"
          fill={i % 2 === 0 ? "#8F251F" : "#FFF8EF"}
        />
      ))}

      {/* Front Counter & Rice/Dal Sacks */}
      <rect x="172" y="294" width="232" height="38" rx="6" fill="#A66238" stroke="#7A4423" strokeWidth="2" />
      {/* Sack 1 (Rice) */}
      <path d="M126 336 C126 306, 166 306, 166 336 Z" fill="#E8C698" stroke="#B68A55" strokeWidth="1.8" />
      <ellipse cx="146" cy="312" rx="14" ry="7" fill="#FFFDF8" />
      {/* Sack 2 (Dal) */}
      <path d="M168 338 C168 312, 204 312, 204 338 Z" fill="#E2BC8A" stroke="#B68A55" strokeWidth="1.8" />
      <ellipse cx="186" cy="317" rx="12" ry="6" fill="#D99A3D" />

      {/* Potted Plants */}
      <g>
        <path d="M98 314 L104 338 H122 L128 314 Z" fill="#B5553A" />
        <ellipse cx="113" cy="304" rx="15" ry="16" fill="#47765A" />
        <ellipse cx="105" cy="296" rx="9" ry="12" fill="#5B8F70" />
      </g>

      {/* Vintage Delivery Bicycle on Right */}
      <g stroke="#3E3430" strokeWidth="2.4" fill="none">
        <circle cx="445" cy="322" r="20" />
        <circle cx="505" cy="322" r="20" />
        <circle cx="445" cy="322" r="3" fill="#3E3430" />
        <circle cx="505" cy="322" r="3" fill="#3E3430" />
        <path d="M445 322 L470 296 L496 296 L475 322 Z" stroke="#8F251F" strokeWidth="3" />
        <path d="M496 296 L505 322 M494 288 L504 288 M466 292 L476 292" stroke="#3E3430" />
        {/* Basket on Bike */}
        <rect x="492" y="274" width="22" height="14" rx="3" fill="#D99A3D" stroke="#8C5E1A" strokeWidth="1.5" />
      </g>
    </svg>
  );
}

export function ProductThumb({
  name,
  size = "md",
}: {
  name: string;
  size?: "sm" | "md" | "lg";
}) {
  const lower = name.toLowerCase();
  const dim = size === "sm" ? "h-10 w-10" : size === "lg" ? "h-14 w-14" : "h-12 w-12";

  // Mustard / Oil bottle
  if (lower.includes("oil") || lower.includes("তেল")) {
    return (
      <svg viewBox="0 0 48 48" className={`${dim} shrink-0`} aria-hidden="true">
        <rect width="48" height="48" rx="12" fill="#FFF3D6" />
        <rect x="20" y="7" width="8" height="5" rx="1.5" fill="#8F251F" />
        <path d="M18 12 H30 L33 19 V39 C33 41 31 42 29 42 H19 C17 42 15 41 15 39 V19 Z" fill="#F2B830" stroke="#B67E10" strokeWidth="1.5" />
        <rect x="17" y="23" width="14" height="10" rx="2" fill="#FFF8EF" />
        <circle cx="24" cy="28" r="3" fill="#47765A" />
      </svg>
    );
  }

  // Dal / Lentils bowl
  if (lower.includes("dal") || lower.includes("ডাল")) {
    return (
      <svg viewBox="0 0 48 48" className={`${dim} shrink-0`} aria-hidden="true">
        <rect width="48" height="48" rx="12" fill="#FCEBDD" />
        <ellipse cx="24" cy="24" rx="13" ry="6" fill="#D99A3D" />
        <circle cx="20" cy="23" r="1.5" fill="#FFF8EF" />
        <circle cx="25" cy="22" r="1.5" fill="#FFF8EF" />
        <circle cx="28" cy="24" r="1.4" fill="#FFF8EF" />
        <path d="M10 24 C10 35, 38 35, 38 24 Z" fill="#8F251F" />
      </svg>
    );
  }

  // Tea / Spices jar
  if (lower.includes("tea") || lower.includes("চা") || lower.includes("masala") || lower.includes("মসলা")) {
    return (
      <svg viewBox="0 0 48 48" className={`${dim} shrink-0`} aria-hidden="true">
        <rect width="48" height="48" rx="12" fill="#E8F2EC" />
        <rect x="16" y="10" width="16" height="5" rx="2" fill="#8F251F" />
        <rect x="14" y="15" width="20" height="24" rx="4" fill="#47765A" />
        <rect x="16" y="21" width="16" height="11" rx="2" fill="#FFF8EF" />
        <path d="M21 29 C21 25, 27 23, 27 29 Z" fill="#47765A" />
      </svg>
    );
  }

  // Sugar bowl
  if (lower.includes("sugar") || lower.includes("চিনি")) {
    return (
      <svg viewBox="0 0 48 48" className={`${dim} shrink-0`} aria-hidden="true">
        <rect width="48" height="48" rx="12" fill="#FDECE6" />
        <rect x="13" y="14" width="22" height="25" rx="4" fill="#FFFFFF" stroke="#D7BFA9" strokeWidth="1.6" />
        <rect x="13" y="14" width="22" height="6" rx="2" fill="#8F251F" />
        <rect x="17" y="24" width="14" height="8" rx="2" fill="#FCEBDD" />
      </svg>
    );
  }

  // Snacks / Biscuits
  if (lower.includes("snack") || lower.includes("নাস্তা")) {
    return (
      <svg viewBox="0 0 48 48" className={`${dim} shrink-0`} aria-hidden="true">
        <rect width="48" height="48" rx="12" fill="#FFF3DF" />
        <circle cx="20" cy="26" r="9" fill="#D99A3D" stroke="#A66B18" strokeWidth="1.5" />
        <circle cx="29" cy="23" r="9" fill="#E6AE54" stroke="#A66B18" strokeWidth="1.5" />
        <circle cx="27" cy="21" r="1.2" fill="#741C17" />
        <circle cx="31" cy="24" r="1.2" fill="#741C17" />
        <circle cx="28" cy="26" r="1.2" fill="#741C17" />
      </svg>
    );
  }

  // Default: Rice / Atta sack
  return (
    <svg viewBox="0 0 48 48" className={`${dim} shrink-0`} aria-hidden="true">
      <rect width="48" height="48" rx="12" fill="#FCEBDD" />
      <path d="M13 38 C12 22, 16 17, 19 15 L17 11 H31 L29 15 C32 17, 36 22, 35 38 Z" fill="#E4BA86" stroke="#A6743D" strokeWidth="1.5" />
      <ellipse cx="24" cy="15" rx="6" ry="3.5" fill="#FFFDF8" />
      <rect x="18" y="24" width="12" height="7" rx="2" fill="#8F251F" opacity="0.85" />
    </svg>
  );
}

export function FreshBasketIllustration({ className = "h-20 w-28" }: { className?: string }) {
  return (
    <svg viewBox="0 0 140 95" className={className} aria-hidden="true">
      {/* Greens & Veggies */}
      <ellipse cx="48" cy="36" rx="18" ry="15" fill="#47765A" />
      <ellipse cx="74" cy="32" rx="16" ry="14" fill="#5D9272" />
      <circle cx="94" cy="40" r="12" fill="#D99A3D" />
      <circle cx="40" cy="44" r="10" fill="#D64933" />
      <circle cx="64" cy="44" r="10" fill="#E6A13C" />
      {/* Woven Basket */}
      <path d="M22 48 H118 L106 86 H34 Z" fill="#C98A4B" stroke="#7E4E22" strokeWidth="2.5" />
      <rect x="18" y="42" width="104" height="10" rx="4" fill="#DFAA6D" stroke="#7E4E22" strokeWidth="2" />
      <line x1="42" y1="52" x2="46" y2="85" stroke="#8C5626" strokeWidth="2" />
      <line x1="70" y1="52" x2="70" y2="85" stroke="#8C5626" strokeWidth="2" />
      <line x1="98" y1="52" x2="94" y2="85" stroke="#8C5626" strokeWidth="2" />
    </svg>
  );
}
