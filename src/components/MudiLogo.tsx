"use client";

import React from "react";

interface MudiLogoProps {
  variant?: "light" | "sidebar";
  showTagline?: boolean;
  compact?: boolean;
}

export function MudiLogo({
  variant = "light",
  showTagline = true,
  compact = false,
}: MudiLogoProps) {
  const isSidebar = variant === "sidebar";

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      {/* Neighbourhood Kirana Storefront Badge */}
      <svg
        viewBox="0 0 48 48"
        className={compact ? "h-9 w-9 shrink-0" : "h-11 w-11 shrink-0"}
        aria-hidden="true"
      >
        <rect x="4" y="16" width="40" height="27" rx="5" fill="#FFF8EF" stroke="#8F251F" strokeWidth="2" />
        {/* Striped Awning */}
        <path d="M3 16 L8 7 H40 L45 16 Z" fill="#8F251F" />
        <path d="M12 7 L10 16 H16 L18 7 Z" fill="#FCEBDD" />
        <path d="M24 7 L23 16 H29 L30 7 Z" fill="#FCEBDD" />
        <path d="M36 7 L36 16 H42 L40 7 Z" fill="#FCEBDD" />
        {/* Awning Scallops */}
        <circle cx="7" cy="17" r="3" fill="#8F251F" />
        <circle cx="13" cy="17" r="3" fill="#FCEBDD" />
        <circle cx="19" cy="17" r="3" fill="#8F251F" />
        <circle cx="25" cy="17" r="3" fill="#FCEBDD" />
        <circle cx="31" cy="17" r="3" fill="#8F251F" />
        <circle cx="37" cy="17" r="3" fill="#FCEBDD" />
        <circle cx="42" cy="17" r="3" fill="#8F251F" />
        {/* Shop Windows & Door */}
        <rect x="9" y="23" width="12" height="10" rx="2" fill="#D99A3D" opacity="0.85" />
        <rect x="25" y="23" width="14" height="19" rx="2" fill="#47765A" />
        <circle cx="28" cy="33" r="1.3" fill="#FFF8EF" />
        <rect x="9" y="36" width="12" height="4" rx="1" fill="#8F251F" opacity="0.2" />
      </svg>

      <div className="leading-tight">
        <div
          className={`font-bold tracking-tight ${compact ? "text-lg" : "text-xl"} ${
            isSidebar ? "text-[#FFF8EF]" : "text-[#8F251F]"
          }`}
        >
          Mudi-Fied
        </div>
        {showTagline && (
          <div
            className={`text-[11px] font-medium ${
              isSidebar ? "text-[#FCEBDD]/85" : "text-[#6E5F58]"
            }`}
          >
            Your Neighbourhood Store
          </div>
        )}
      </div>
    </div>
  );
}
