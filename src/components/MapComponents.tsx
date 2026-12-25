import { useEffect, useRef } from 'react';
import L from 'leaflet';

// Nominatim geocoding helper (free, no API key)
export async function geocodeAddressNominatim(
  query: string,
): Promise<{ lat: number; lng: number } | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2500);
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      return { lat: Number(data[0].lat), lng: Number(data[0].lon) };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// OSRM public routing API helper (free, no API key) with interpolated fallback
export async function fetchOsrmRoute(
  from: [number, number],
  to: [number, number],
): Promise<{ coords: [number, number][]; durationMin: number; distanceKm: number }> {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      const route = data.routes?.[0];
      if (route?.geometry?.coordinates?.length) {
        const coords: [number, number][] = route.geometry.coordinates.map(
          (pt: [number, number]) => [pt[1], pt[0]],
        );
        return {
          coords,
          durationMin: Math.max(5, Math.round((route.duration ?? 900) / 60)),
          distanceKm: Number(((route.distance ?? 4500) / 1000).toFixed(1)),
        };
      }
    }
  } catch {
    // Graceful fallback if OSRM is unreachable
  }

  // Fallback smoothly interpolated path
  const steps = 18;
  const coords: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const curve = Math.sin(t * Math.PI) * 0.004;
    coords.push([from[0] + (to[0] - from[0]) * t + curve, from[1] + (to[1] - from[1]) * t]);
  }
  const latDiff = (to[0] - from[0]) * 111;
  const lngDiff = (to[1] - from[1]) * 102;
  const dist = Math.max(1.2, Math.hypot(latDiff, lngDiff));
  return {
    coords,
    durationMin: Math.max(8, Math.round(dist * 3.5)),
    distanceKm: Number(dist.toFixed(1)),
  };
}

function makeCircleIcon(color: string, label: string, pulse = false) {
  const inner = `<div style="position:relative;z-index:1;width:28px;height:28px;border-radius:9999px;background:${color};border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:700;">${label}</div>`;
  return L.divIcon({
    className: 'kartx-marker',
    html: pulse ? `<div class="kartx-courier-pulse">${inner}</div>` : inner,
    iconSize: pulse ? [30, 30] : [28, 28],
    iconAnchor: pulse ? [15, 15] : [14, 14],
  });
}

interface LiveCourierMapProps {
  warehouse: [number, number];
  destination: [number, number];
  routeCoords: [number, number][];
  courierPos: [number, number];
  followCourier?: boolean;
}

export function LiveCourierMap({
  warehouse,
  destination,
  routeCoords,
  courierPos,
  followCourier = true,
}: LiveCourierMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const polylineRef = useRef<L.Polyline | null>(null);
  const courierMarkerRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: courierPos,
      zoom: 13,
      scrollWheelZoom: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    L.marker(warehouse, { icon: makeCircleIcon('#1E3A8A', 'W') })
      .addTo(map)
      .bindPopup('Kartx Fulfillment Hub');
    L.marker(destination, { icon: makeCircleIcon('#16A34A', 'D') })
      .addTo(map)
      .bindPopup('Delivery Address');

    polylineRef.current = L.polyline(routeCoords.length ? routeCoords : [warehouse, destination], {
      color: '#1E3A8A',
      weight: 4,
      opacity: 0.82,
    }).addTo(map);

    courierMarkerRef.current = L.marker(courierPos, {
      icon: makeCircleIcon('#F97316', 'K', true),
      zIndexOffset: 1000,
    })
      .addTo(map)
      .bindPopup('Kartx Courier (Live)');

    map.fitBounds(L.latLngBounds([warehouse, destination]), { padding: [48, 48] });
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (polylineRef.current && routeCoords.length > 1) {
      polylineRef.current.setLatLngs(routeCoords);
      mapRef.current?.fitBounds(polylineRef.current.getBounds(), { padding: [44, 44] });
    }
  }, [routeCoords]);

  useEffect(() => {
    if (courierMarkerRef.current) {
      courierMarkerRef.current.setLatLng(courierPos);
    }
    if (mapRef.current && followCourier) {
      mapRef.current.panTo(courierPos, { animate: true, duration: 0.6 });
    }
  }, [courierPos, followCourier]);

  return (
    <div
      ref={containerRef}
      className="w-full h-[380px] sm:h-[440px] rounded-2xl overflow-hidden border border-gray-200 dark:border-slate-700 bg-gray-100"
    />
  );
}

interface AddressPinMapProps {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
}

export function AddressPinMap({ lat, lng, onChange }: AddressPinMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current).setView([lat, lng], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([lat, lng], {
      icon: makeCircleIcon('#F97316', 'P'),
      draggable: true,
    }).addTo(map);

    marker.on('dragend', () => {
      const p = marker.getLatLng();
      onChange(Number(p.lat.toFixed(6)), Number(p.lng.toFixed(6)));
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      onChange(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    });

    mapRef.current = map;
    markerRef.current = marker;
    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (markerRef.current && mapRef.current) {
      markerRef.current.setLatLng([lat, lng]);
      mapRef.current.panTo([lat, lng]);
    }
  }, [lat, lng]);

  return (
    <div
      ref={containerRef}
      className="w-full h-[220px] rounded-xl overflow-hidden border border-gray-200 dark:border-slate-700"
    />
  );
}

export function StoreHubMap() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const map = L.map(containerRef.current).setView([23.0225, 72.5714], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    L.marker([23.0225, 72.5714], { icon: makeCircleIcon('#1E3A8A', 'K') })
      .addTo(map)
      .bindPopup('Kartx HQ & Fulfillment Hub, Ahmedabad')
      .openPopup();
    return () => {
      map.remove();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="w-full h-[300px] rounded-2xl overflow-hidden border border-gray-200 dark:border-slate-700"
    />
  );
}
