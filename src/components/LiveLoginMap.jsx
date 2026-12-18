import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, Minus, Plus, RefreshCw } from 'lucide-react';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseValidCoords(ipInfo) {
  if (!ipInfo) return null;
  const lat = Number(ipInfo.lat);
  const lng = Number(ipInfo.lng);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    (lat === 0 && lng === 0) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return { lat, lng };
}

function buildPopupHtml(items) {
  const header =
    items.length === 1
      ? 'Active User'
      : `${items.length} Active Users Here`;

  const rows = items
    .map(({ user, ipInfo }) => {
      const name = escapeHtml(user.userName || 'Anonymous User');
      const email = user.email
        ? `<div style="color:rgba(255,255,255,0.45);font-size:9px;font-family:monospace;word-break:break-all;">${escapeHtml(user.email)}</div>`
        : '';
      const city = escapeHtml(ipInfo.cityCountry || 'Unknown Location');
      const ip = escapeHtml(user.ipAddress || '');
      return `
        <div style="padding:5px 0;border-bottom:1px solid rgba(255,255,255,0.07);">
          <div style="font-weight:600;color:#fff;font-size:11px;line-height:1.25;">${name}</div>
          ${email}
          <div style="color:#22d3ee;font-size:10px;margin-top:2px;font-weight:500;">${city}</div>
          <div style="color:rgba(255,255,255,0.45);font-size:9px;font-family:monospace;">${ip}</div>
        </div>`;
    })
    .join('');

  return `
    <div style="font-family:inherit;">
      <div style="color:#67e8f9;font-size:10px;font-weight:700;padding-bottom:4px;border-bottom:1px solid rgba(255,255,255,0.12);">
        ${escapeHtml(header)}
      </div>
      <div class="admin-scrollbar" style="max-height:185px;overflow-y:auto;">
        ${rows}
      </div>
    </div>`;
}

function clusterEntriesByPixels(map, entries, radiusPx = 30) {
  const zoom = map.getZoom();
  const radiusSq = radiusPx * radiusPx;
  const clusters = [];

  for (const entry of entries) {
    const px = map.project([entry.lat, entry.lng], zoom);
    let targetCluster = null;

    for (const cluster of clusters) {
      const dx = cluster.px.x - px.x;
      const dy = cluster.px.y - px.y;
      if (dx * dx + dy * dy <= radiusSq) {
        targetCluster = cluster;
        break;
      }
    }

    if (targetCluster) {
      targetCluster.items.push(entry);
      const count = targetCluster.items.length;
      targetCluster.lat = targetCluster.items.reduce((s, item) => s + item.lat, 0) / count;
      targetCluster.lng = targetCluster.items.reduce((s, item) => s + item.lng, 0) / count;
      targetCluster.px = map.project([targetCluster.lat, targetCluster.lng], zoom);
    } else {
      clusters.push({
        lat: entry.lat,
        lng: entry.lng,
        px,
        items: [entry]
      });
    }
  }

  return clusters;
}

function fitMapToLocatedUsers(map, entries, animate = true) {
  if (!entries.length) {
    map.setView([20, 40], 2, { animate });
    return;
  }

  const bounds = L.latLngBounds(entries.map((e) => [e.lat, e.lng]));
  const ne = bounds.getNorthEast();
  const sw = bounds.getSouthWest();
  const latSpan = Math.abs(ne.lat - sw.lat);
  const lngSpan = Math.abs(ne.lng - sw.lng);

  if (latSpan < 0.005 && lngSpan < 0.005) {
    map.setView(bounds.getCenter(), 10, { animate });
    return;
  }

  map.fitBounds(bounds, { padding: [70, 70], maxZoom: 11, animate });
}

const LiveLoginMap = ({ activeUsers = [], getIpInfo, onRefresh, isRefreshing = false }) => {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersLayerRef = useRef(null);
  const markersByUserIdRef = useRef(new Map());
  const locatedEntriesRef = useRef([]);
  const lastFitSignatureRef = useRef('');

  const { locatedEntries, unlocatedEntries } = useMemo(() => {
    const located = [];
    const unlocated = [];

    for (const user of activeUsers) {
      const ipInfo = user.ipAddress ? getIpInfo(user.ipAddress) : null;
      const coords = parseValidCoords(ipInfo);

      if (coords) {
        located.push({ user, ipInfo, lat: coords.lat, lng: coords.lng });
      } else {
        unlocated.push({
          user,
          reason: !user.ipAddress
            ? 'No IP recorded'
            : ipInfo?.cityCountry && typeof ipInfo.cityCountry === 'string'
              ? `${ipInfo.cityCountry} (no coords)`
              : 'Resolving IP...'
        });
      }
    }

    return { locatedEntries: located, unlocatedEntries: unlocated };
  }, [activeUsers, getIpInfo]);

  const renderMarkers = useCallback(() => {
    const map = mapInstanceRef.current;
    const layerGroup = markersLayerRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();
    markersByUserIdRef.current.clear();

    const clusters = clusterEntriesByPixels(map, locatedEntriesRef.current);

    for (const cluster of clusters) {
      const count = cluster.items.length;
      const size = count > 1 ? 26 : 16;
      const iconHtml =
        count > 1
          ? `<div class="live-login-pin-wrapper"><span class="live-login-pin-ring"></span><span class="live-login-pin-cluster">${count}</span></div>`
          : `<div class="live-login-pin-wrapper"><span class="live-login-pin-ring"></span><span class="live-login-pin-dot"></span></div>`;

      const icon = L.divIcon({
        className: '',
        html: iconHtml,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        popupAnchor: [0, -(size / 2 + 4)]
      });

      const marker = L.marker([cluster.lat, cluster.lng], { icon })
        .bindPopup(buildPopupHtml(cluster.items), {
          className: 'live-login-popup',
          maxWidth: 260,
          autoPanPadding: [24, 24]
        })
        .addTo(layerGroup);

      marker.on('mouseover', () => {
        marker.openPopup();
      });

      for (const item of cluster.items) {
        markersByUserIdRef.current.set(item.user.id, marker);
      }
    }
  }, []);

  // Initialize Leaflet map once on mount
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) return;

    const map = L.map(container, {
      zoomControl: false,
      attributionControl: true,
      minZoom: 2,
      maxZoom: 18,
      worldCopyJump: true
    });

    const cartoApiKey = (import.meta.env.VITE_CARTO_API_KEY || '').trim();
    if (cartoApiKey) {
      L.tileLayer(
        `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(cartoApiKey)}`,
        {
          subdomains: 'abcd',
          maxZoom: 20,
          attribution: '&copy; OpenStreetMap contributors &copy; CARTO'
        }
      ).addTo(map);
    } else {
      // Fallback to zero-key Esri Dark Gray Canvas until VITE_CARTO_API_KEY is configured
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 16,
          attribution: '&copy; Esri, HERE, Garmin, OpenStreetMap'
        }
      ).addTo(map);
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 16,
          pane: 'overlayPane'
        }
      ).addTo(map);
    }

    const markersLayer = L.layerGroup().addTo(map);
    const markersByUser = markersByUserIdRef.current;
    mapInstanceRef.current = map;
    markersLayerRef.current = markersLayer;

    fitMapToLocatedUsers(map, locatedEntriesRef.current, false);
    renderMarkers();

    const handleZoomEnd = () => renderMarkers();
    map.on('zoomend', handleZoomEnd);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => map.invalidateSize())
        : null;
    if (resizeObserver) {
      resizeObserver.observe(container);
    }

    return () => {
      if (resizeObserver) resizeObserver.disconnect();
      map.off('zoomend', handleZoomEnd);
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
      markersByUser.clear();
    };
  }, [renderMarkers]);

  // Auto-fit map bounds whenever active users' coordinates change
  useEffect(() => {
    locatedEntriesRef.current = locatedEntries;
    const map = mapInstanceRef.current;
    if (!map) return;

    const signature = locatedEntries
      .map((e) => `${e.user.id}:${e.lat.toFixed(4)},${e.lng.toFixed(4)}`)
      .sort()
      .join('|');

    if (signature !== lastFitSignatureRef.current) {
      const hasFittedBefore = lastFitSignatureRef.current !== '';
      lastFitSignatureRef.current = signature;
      fitMapToLocatedUsers(map, locatedEntries, hasFittedBefore);
    }

    renderMarkers();
  }, [locatedEntries, renderMarkers]);

  const handleZoomIn = () => mapInstanceRef.current?.zoomIn();
  const handleZoomOut = () => mapInstanceRef.current?.zoomOut();
  const handleFitAll = () => {
    if (!mapInstanceRef.current) return;
    fitMapToLocatedUsers(mapInstanceRef.current, locatedEntriesRef.current, true);
  };

  const handleFocusUser = (entry) => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const targetZoom = Math.max(map.getZoom(), 12);
    map.once('moveend', () => {
      const marker = markersByUserIdRef.current.get(entry.user.id);
      marker?.openPopup();
    });
    map.flyTo([entry.lat, entry.lng], targetZoom, { duration: 0.6 });
  };

  return (
    <div className="bg-white/4 border border-white/8 rounded-3xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
            Live Logins Today
          </h3>
          <p className="text-[11px] text-white/40 mt-0.5">
            Real-time geographical distribution of active users ({locatedEntries.length}/{activeUsers.length} located)
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              title="Refresh active users and IP locations"
              className="p-1.5 rounded-full bg-black/40 hover:bg-white/10 border border-white/10 text-white/60 hover:text-white transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>
          )}

          <span className="text-[10px] font-bold bg-cyan-500/20 text-cyan-300 px-2.5 py-1 rounded-full border border-cyan-500/30">
            {activeUsers.length} Active Today
          </span>
        </div>
      </div>

      {/* Full-frame interactive Leaflet map */}
      <div className="relative w-full h-[360px] sm:h-[420px] md:h-[460px] bg-[#07070a] border border-white/5 rounded-2xl overflow-hidden">
        <div ref={mapContainerRef} className="live-login-leaflet-map w-full h-full z-10" />

        {/* Zoom in / out and auto-fit controls */}
        <div className="absolute top-3 right-3 z-[450] flex flex-col bg-[#09090b]/85 backdrop-blur-xl border border-white/10 rounded-xl overflow-hidden shadow-xl">
          <button
            type="button"
            onClick={handleZoomIn}
            title="Zoom in"
            aria-label="Zoom in"
            className="p-2 text-white/70 hover:text-white hover:bg-white/10 transition cursor-pointer border-b border-white/10 bg-transparent"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            title="Zoom out"
            aria-label="Zoom out"
            className="p-2 text-white/70 hover:text-white hover:bg-white/10 transition cursor-pointer border-b border-white/10 bg-transparent"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleFitAll}
            title="Fit all active users"
            aria-label="Fit all active users"
            className="p-2 text-cyan-300 hover:text-cyan-200 hover:bg-white/10 transition cursor-pointer bg-transparent"
          >
            <LocateFixed className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Per-user location status strip */}
      {activeUsers.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {locatedEntries.map((entry) => (
            <button
              key={entry.user.id}
              type="button"
              onClick={() => handleFocusUser(entry)}
              title={`Focus on ${entry.user.userName || 'Anonymous'} (${entry.user.email || entry.user.id})`}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/20 text-[10px] text-white/80 transition cursor-pointer"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" />
              <span className="font-medium text-white truncate max-w-[110px]">
                {entry.user.userName || 'Anonymous'}
              </span>
              <span className="text-cyan-300/80 truncate max-w-[150px]">
                · {entry.ipInfo.cityCountry || 'Located'}
              </span>
            </button>
          ))}
          {unlocatedEntries.map(({ user, reason }) => (
            <span
              key={user.id}
              title={`${user.userName || 'Anonymous'} (${user.email || user.id})`}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-[10px] text-amber-200/80"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
              <span className="font-medium text-white truncate max-w-[110px]">
                {user.userName || 'Anonymous'}
              </span>
              <span className="text-amber-300/80">· {reason}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

export default LiveLoginMap;
