"use client";

import React, { useState } from "react";
import { Crosshair, ExternalLink, MapPin, Navigation } from "lucide-react";
import { buildShopMapLinks, parseGoogleMapsCoordinates } from "@/lib/maps";

export interface ShopLocationValue {
  latitude: string;
  longitude: string;
  mapUrl: string;
}

interface ShopLocationPickerProps {
  shopName?: string;
  address?: string;
  value: ShopLocationValue;
  onChange: (next: ShopLocationValue) => void;
  compact?: boolean;
}

export function ShopLocationPicker({
  shopName,
  address,
  value,
  onChange,
  compact = false,
}: ShopLocationPickerProps) {
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoMessage, setGeoMessage] = useState("");
  const [showPreview, setShowPreview] = useState(false);

  const parsedLat = value.latitude.trim() !== "" ? Number(value.latitude) : null;
  const parsedLng = value.longitude.trim() !== "" ? Number(value.longitude) : null;
  const validLat = parsedLat !== null && Number.isFinite(parsedLat) ? parsedLat : null;
  const validLng = parsedLng !== null && Number.isFinite(parsedLng) ? parsedLng : null;

  const mapLinks = buildShopMapLinks({
    shopName,
    address,
    latitude: validLat,
    longitude: validLng,
    mapUrl: value.mapUrl,
  });

  function handleUseCurrentGps() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoMessage("GPS location is not supported in this browser. Paste a Google Maps link instead.");
      return;
    }
    setGeoBusy(true);
    setGeoMessage("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 1_000_000) / 1_000_000;
        const lng = Math.round(pos.coords.longitude * 1_000_000) / 1_000_000;
        onChange({
          latitude: String(lat),
          longitude: String(lng),
          mapUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
        });
        setShowPreview(true);
        setGeoMessage(`Pinned GPS location (${lat}, ${lng}).`);
        setGeoBusy(false);
      },
      (err) => {
        setGeoMessage(
          err.code === err.PERMISSION_DENIED
            ? "Location permission denied. Allow location access or paste a Google Maps link."
            : "Could not read current GPS coordinates. Try pasting a Google Maps link."
        );
        setGeoBusy(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 }
    );
  }

  function handleMapInputChange(raw: string) {
    const coords = parseGoogleMapsCoordinates(raw);
    if (coords) {
      onChange({
        latitude: String(coords.latitude),
        longitude: String(coords.longitude),
        mapUrl: raw,
      });
      setShowPreview(true);
      setGeoMessage(`Extracted coordinates: ${coords.latitude}, ${coords.longitude}`);
    } else {
      onChange({ ...value, mapUrl: raw });
      setGeoMessage("");
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-[#EAD9C7] bg-[#FFF8EF]/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#292321]">
          <MapPin className="h-3.5 w-3.5 text-[#8F251F]" />
          <span>Google Maps Exact Shop Pin (Optional)</span>
        </div>
        <button
          type="button"
          disabled={geoBusy}
          onClick={handleUseCurrentGps}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#47765A] px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-[#3A634A] disabled:opacity-50"
        >
          <Crosshair className="h-3 w-3" />
          <span>{geoBusy ? "Detecting GPS..." : "Use Current GPS Location"}</span>
        </button>
      </div>

      <div>
        <label className="mb-1 block text-[11px] font-medium text-[#6D5E57]">
          Paste Google Maps Link or Coordinates (e.g. 22.5726, 88.3639)
        </label>
        <input
          type="text"
          value={value.mapUrl}
          onChange={(e) => handleMapInputChange(e.target.value)}
          placeholder="https://maps.google.com/?q=22.5726,88.3639 or 22.5726, 88.3639"
          className="w-full rounded-xl border border-[#EAD9C7] bg-white px-3 py-2 text-xs text-[#292321] outline-none focus:border-[#8F251F]"
        />
      </div>

      {!compact && (
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#6D5E57]">
              Latitude
            </label>
            <input
              type="number"
              step="0.000001"
              min="-90"
              max="90"
              value={value.latitude}
              onChange={(e) => onChange({ ...value, latitude: e.target.value })}
              placeholder="22.5726"
              className="w-full rounded-xl border border-[#EAD9C7] bg-white px-3 py-1.5 text-xs text-[#292321] outline-none focus:border-[#8F251F]"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#6D5E57]">
              Longitude
            </label>
            <input
              type="number"
              step="0.000001"
              min="-180"
              max="180"
              value={value.longitude}
              onChange={(e) => onChange({ ...value, longitude: e.target.value })}
              placeholder="88.3639"
              className="w-full rounded-xl border border-[#EAD9C7] bg-white px-3 py-1.5 text-xs text-[#292321] outline-none focus:border-[#8F251F]"
            />
          </div>
        </div>
      )}

      {geoMessage && <p className="text-[11px] font-medium text-[#47765A]">{geoMessage}</p>}

      {mapLinks.hasLocation && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
          <div className="flex items-center gap-2">
            {mapLinks.embedUrl && (
              <button
                type="button"
                onClick={() => setShowPreview((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full border border-[#EAD9C7] bg-white px-2.5 py-1 font-semibold text-[#292321] hover:border-[#8F251F]/40"
              >
                <Navigation className="h-3 w-3 text-[#8F251F]" />
                <span>{showPreview ? "Hide Map Preview" : "Preview on Google Maps"}</span>
              </button>
            )}
            {mapLinks.externalUrl && (
              <a
                href={mapLinks.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#8F251F] hover:underline"
              >
                <span>Open Maps</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
          {mapLinks.hasExactPin && (
            <span className="rounded-full bg-[#E3F1E8] px-2 py-0.5 font-semibold text-[#2E5E42]">
              Exact Pin Ready
            </span>
          )}
        </div>
      )}

      {showPreview && mapLinks.embedUrl && (
        <div className="overflow-hidden rounded-xl border border-[#EAD9C7] bg-white">
          <iframe
            title="Shop Google Maps Preview"
            src={mapLinks.embedUrl}
            className="h-44 w-full border-0"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      )}
    </div>
  );
}
