"use client";

import React, { useState } from "react";

export interface SalesPoint {
  date: string;
  label: string;
  sales: number;
  orders: number;
}

export function SalesOverviewChart({ data }: { data: SalesPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const safeData =
    data.length > 0
      ? data
      : [
          { date: "Mon", label: "Mon", sales: 0, orders: 0 },
          { date: "Tue", label: "Tue", sales: 0, orders: 0 },
          { date: "Wed", label: "Wed", sales: 0, orders: 0 },
          { date: "Thu", label: "Thu", sales: 0, orders: 0 },
          { date: "Fri", label: "Fri", sales: 0, orders: 0 },
          { date: "Sat", label: "Sat", sales: 0, orders: 0 },
          { date: "Sun", label: "Sun", sales: 0, orders: 0 },
        ];

  const width = 520;
  const height = 210;
  const padLeft = 48;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const rawMax = Math.max(...safeData.map((d) => d.sales), 1000);
  const yMax = Math.ceil(rawMax / 500) * 500;
  const midY = Math.round(yMax / 2);

  const points = safeData.map((d, idx) => {
    const x =
      safeData.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (safeData.length - 1)) * plotW;
    const y = padTop + plotH - (d.sales / yMax) * plotH;
    return { ...d, x, y };
  });

  const linePath = points.map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x} ${padTop + plotH} L ${points[0].x} ${
          padTop + plotH
        } Z`
      : "";

  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : points[points.length - 1];

  return (
    <div className="w-full">
      <div className="mb-2 flex items-center justify-between text-xs text-[#6E5F58]">
        <span>
          {activePoint
            ? `${activePoint.label}: ₹${activePoint.sales} (${activePoint.orders} orders)`
            : "7-day SQLite sales"}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        role="img"
        aria-label="Sales Overview chart"
      >
        <defs>
          <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8F251F" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#8F251F" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Horizontal Gridlines */}
        {[
          { val: yMax, y: padTop },
          { val: midY, y: padTop + plotH / 2 },
          { val: 0, y: padTop + plotH },
        ].map((tick) => (
          <g key={tick.val}>
            <line
              x1={padLeft}
              y1={tick.y}
              x2={width - padRight}
              y2={tick.y}
              stroke="#EAD9C7"
              strokeDasharray={tick.val === 0 ? undefined : "4 4"}
            />
            <text
              x={padLeft - 8}
              y={tick.y + 4}
              textAnchor="end"
              fontSize="11"
              fill="#6E5F58"
            >
              {tick.val >= 1000 ? `₹${(tick.val / 1000).toFixed(tick.val % 1000 === 0 ? 0 : 1)}k` : `₹${tick.val}`}
            </text>
          </g>
        ))}

        {/* Area & Line */}
        {areaPath && <path d={areaPath} fill="url(#salesFill)" />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="#8F251F"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Data Points & X-axis Labels */}
        {points.map((p, idx) => {
          const isHovered = hoveredIdx === idx;
          return (
            <g
              key={p.date}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <circle
                cx={p.x}
                cy={p.y}
                r={isHovered ? 6 : 4.2}
                fill={isHovered ? "#D99A3D" : "#8F251F"}
                stroke="#FFF8EF"
                strokeWidth="2"
              />
              <text
                x={p.x}
                y={height - 8}
                textAnchor="middle"
                fontSize="11"
                fill={isHovered ? "#8F251F" : "#6E5F58"}
                fontWeight={isHovered ? "700" : "500"}
              >
                {p.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
