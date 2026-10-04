"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { TrackerIssue } from "@/lib/tracker";
import { fetchWardCentres } from "@/lib/reports";
import { getCategoryEmoji } from "@/lib/categories";

interface TrackerMapProps {
  issues: TrackerIssue[];
  className?: string;
}

// Helpers for marker styling based on priority band and resolution status
function getMarkerColor(issue: TrackerIssue): {
  color: string;
  fillColor: string;
  fillOpacity: number;
  opacity: number;
} {
  if (issue.status === "resolved") {
    return {
      color: "#64748B",      // slate-500
      fillColor: "#94A3B8",  // slate-400
      fillOpacity: 0.4,
      opacity: 0.6,
    };
  }

  switch (issue.priority_band) {
    case "High":
      return {
        color: "#DC2626",      // red-600
        fillColor: "#EF4444",  // red-500
        fillOpacity: 0.85,
        opacity: 0.95,
      };
    case "Medium":
      return {
        color: "#D97706",      // amber-600
        fillColor: "#F59E0B",  // amber-500
        fillOpacity: 0.85,
        opacity: 0.95,
      };
    case "Low":
    default:
      return {
        color: "#059669",      // emerald-600
        fillColor: "#10B981",  // emerald-500
        fillOpacity: 0.85,
        opacity: 0.95,
      };
  }
}

function escapeHtml(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export default function TrackerMap({
  issues,
  className = "h-[450px] w-full rounded-2xl border border-slate-200 shadow-xs",
}: TrackerMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);

  // 1. Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapInstanceRef.current) return;

    // Initial default fallback coordinates 28.6298, 77.3723
    const map = L.map(mapContainerRef.current, {
      center: [28.6298, 77.3723],
      zoom: 14,
      zoomControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    const markersGroup = L.layerGroup().addTo(map);

    mapInstanceRef.current = map;
    markersGroupRef.current = markersGroup;

    // Invalidate size once rendered
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 200);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapInstanceRef.current = null;
      markersGroupRef.current = null;
    };
  }, []);

  // 2. Render markers and fit bounds when issues update
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersGroup = markersGroupRef.current;
    if (!map || !markersGroup) return;

    markersGroup.clearLayers();

    if (issues.length > 0) {
      const bounds: L.LatLngExpression[] = [];

      issues.forEach((issue) => {
        if (typeof issue.lat !== "number" || typeof issue.lng !== "number") return;

        const styling = getMarkerColor(issue);
        const radius = Math.max(
          7,
          Math.min(16, 7 + Math.round((Math.max(0, issue.priority_score) / 100) * 8))
        );

        const circle = L.circleMarker([issue.lat, issue.lng], {
          radius,
          color: styling.color,
          fillColor: styling.fillColor,
          fillOpacity: styling.fillOpacity,
          opacity: styling.opacity,
          weight: 2,
        });

        // Construct popup HTML
        const categoryEmoji = getCategoryEmoji(issue.category);
        const categoryLabel = escapeHtml(issue.category_label || issue.category);
        const reasons = escapeHtml(issue.reasons_text || "");
        const statusLabel = escapeHtml(
          issue.status.replace("_", " ").replace(/\b\w/g, (c) => c.toUpperCase())
        );

        let photoHtml = "";
        if (issue.photo_url) {
          photoHtml = `
            <div style="width: 100%; height: 110px; overflow: hidden; border-radius: 8px; margin-bottom: 8px; background: #e2e8f0;">
              <img src="${escapeHtml(issue.photo_url)}" alt="${categoryLabel}" style="width: 100%; height: 100%; object-fit: cover; display: block;" />
            </div>
          `;
        }

        const bandBadgeColor =
          issue.priority_band === "High"
            ? "#FEE2E2; color: #991B1B"
            : issue.priority_band === "Medium"
            ? "#FEF3C7; color: #92400E"
            : "#D1FAE5; color: #065F46";

        const popupHtml = `
          <div style="font-family: inherit; font-size: 13px; max-width: 240px; color: #1e293b; padding: 2px;">
            ${photoHtml}
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 4px;">
              <span style="font-weight: 700; font-size: 14px;">${categoryEmoji} ${categoryLabel}</span>
              <span style="font-size: 11px; font-weight: 700; padding: 2px 6px; border-radius: 9999px; background: ${bandBadgeColor};">
                ${issue.priority_score} pts
              </span>
            </div>
            <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 6px;">
              <span style="font-size: 11px; padding: 2px 6px; border-radius: 4px; background: #f1f5f9; color: #475569; font-weight: 600;">
                ${statusLabel}
              </span>
              <span style="font-size: 11px; color: #64748b;">
                ${issue.unique_reporters} reporter${issue.unique_reporters === 1 ? "" : "s"}
              </span>
            </div>
            ${
              reasons
                ? `<p style="font-size: 11px; color: #475569; line-height: 1.35; margin: 4px 0 8px 0;">${reasons}</p>`
                : ""
            }
            <a href="/issue/${issue.id}" style="display: block; text-align: center; background: #2563eb; color: #ffffff; padding: 6px 12px; border-radius: 6px; text-decoration: none; font-size: 12px; font-weight: 600; min-height: 32px; line-height: 20px;">
              View issue →
            </a>
          </div>
        `;

        circle.bindPopup(popupHtml, { maxWidth: 260 });
        circle.addTo(markersGroup);
        bounds.push([issue.lat, issue.lng]);
      });

      if (bounds.length > 0) {
        if (bounds.length === 1) {
          map.setView(bounds[0], 15);
        } else {
          map.fitBounds(L.latLngBounds(bounds), {
            padding: [45, 45],
            maxZoom: 16,
          });
        }
      }
    } else {
      // No issues returned: center on average of available ward centres from wards table
      fetchWardCentres().then(({ data }) => {
        if (data && data.length > 0) {
          const avgLat = data.reduce((sum, w) => sum + w.lat, 0) / data.length;
          const avgLng = data.reduce((sum, w) => sum + w.lng, 0) / data.length;
          map.setView([avgLat, avgLng], 14);
        } else {
          // Fallback coordinates 28.6298, 77.3723 at zoom 14
          map.setView([28.6298, 77.3723], 14);
        }
      });
    }
  }, [issues]);

  return (
    <div className="relative w-full h-full min-h-[360px] flex flex-col">
      <div ref={mapContainerRef} className={className} />

      {/* Floating Map Colour Legend */}
      <div className="absolute bottom-3 left-3 z-[1000] bg-white/95 backdrop-blur-xs px-3 py-2 rounded-xl border border-slate-200/80 shadow-md text-xs text-slate-700 pointer-events-auto flex flex-wrap items-center gap-3">
        <span className="font-semibold text-slate-800 text-[11px] uppercase tracking-wide">Priority:</span>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block border border-red-600 shadow-2xs" />
          <span>High</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block border border-amber-600 shadow-2xs" />
          <span>Medium</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block border border-emerald-600 shadow-2xs" />
          <span>Low</span>
        </div>
        <div className="flex items-center gap-1.5 border-l border-slate-200 pl-2">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-400 inline-block border border-slate-500 opacity-60" />
          <span className="text-slate-500">Resolved</span>
        </div>
      </div>
    </div>
  );
}
