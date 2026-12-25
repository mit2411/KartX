import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Clock,
  ExternalLink,
  MapPin,
  Navigation,
  Phone,
  Search,
  Store,
} from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { STORE_BRANCHES, findNearestBranch, type StoreBranch } from '../lib/branches.ts';
import { useApp } from '../lib/context.tsx';

function makeBranchIcon(active: boolean, isHq: boolean) {
  const bg = active ? '#F97316' : isHq ? '#1E3A8A' : '#0EA5E9';
  const size = active ? 36 : 28;
  const label = isHq ? 'HQ' : 'K';
  return L.divIcon({
    className: 'kartx-branch-marker',
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:3px solid #fff;box-shadow:0 4px 12px rgba(15,23,42,0.3);display:flex;align-items:center;justify-content:center;color:#fff;font-size:${isHq ? '10px' : '12px'};font-weight:800;transition:transform 0.2s;">${label}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function BranchesLeafletMap({
  branches,
  selectedId,
  onSelect,
}: {
  branches: StoreBranch[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [21.7, 78.9],
      zoom: 5,
      scrollWheelZoom: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current.clear();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current.clear();

    branches.forEach((b) => {
      const active = b.id === selectedId;
      const marker = L.marker([b.lat, b.lng], {
        icon: makeBranchIcon(active, b.type === 'HQ & Hub'),
        zIndexOffset: active ? 1000 : b.type === 'HQ & Hub' ? 500 : 100,
      }).addTo(map);

      marker.bindPopup(
        `<div style="min-width:190px;font-family:system-ui,sans-serif;">
          <p style="font-weight:800;color:#1E3A8A;margin:0 0 4px;">${b.name}</p>
          <p style="font-size:12px;margin:0 0 4px;color:#334155;">${b.address}</p>
          <p style="font-size:11px;margin:0;color:#64748B;">${b.hours} · ${b.phone}</p>
        </div>`,
      );
      marker.on('click', () => onSelect(b.id));
      markersRef.current.set(b.id, marker);
    });
  }, [branches, selectedId, onSelect]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedId) return;
    const target = branches.find((b) => b.id === selectedId);
    const marker = markersRef.current.get(selectedId);
    if (target) {
      map.flyTo([target.lat, target.lng], 12, { duration: 0.7 });
      marker?.openPopup();
    }
  }, [selectedId, branches]);

  return (
    <div
      ref={containerRef}
      className="w-full h-[380px] sm:h-[460px] rounded-2xl overflow-hidden border border-gray-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800"
    />
  );
}

export function BranchesPage() {
  const { navigate } = useApp();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [pincode, setPincode] = useState('');
  const [nearest, setNearest] = useState<StoreBranch | null>(null);
  const [selectedId, setSelectedId] = useState<string>(STORE_BRANCHES[0].id);

  const filteredBranches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return STORE_BRANCHES.filter((b) => {
      if (typeFilter !== 'All' && b.type !== typeFilter) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.city.toLowerCase().includes(q) ||
        b.state.toLowerCase().includes(q) ||
        b.pincode.includes(q) ||
        b.services.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [search, typeFilter]);

  const selectedBranch =
    filteredBranches.find((b) => b.id === selectedId) ??
    STORE_BRANCHES.find((b) => b.id === selectedId) ??
    STORE_BRANCHES[0];

  const handleFindNearest = () => {
    if (!pincode.trim()) return;
    const found = findNearestBranch(pincode.trim());
    setNearest(found);
    setSelectedId(found.id);
    setTypeFilter('All');
    setSearch('');
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <Breadcrumbs items={[{ label: 'Store Branches & Hubs' }]} onNavigate={navigate} />
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-extrabold text-[#1F2937] dark:text-white">
              Kartx Branches &amp; Fulfillment Hubs
            </h1>
            <p className="mt-1 text-sm text-[#6B7280] dark:text-[#94A3B8]">
              {STORE_BRANCHES.length} hubs across India for same-day pickup, easy returns, warranty service, and reseller support.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleFindNearest()}
              placeholder="Enter pincode or city..."
              className="kartx-input px-3.5 py-2 text-xs sm:text-sm w-48"
            />
            <button
              type="button"
              onClick={handleFindNearest}
              className="kartx-btn-accent px-4 py-2 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Find Nearest</span>
            </button>
          </div>
        </div>
      </div>

      {nearest && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-[#16A34A] text-white flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#16A34A]">
                Nearest Branch Found
              </p>
              <p className="text-sm font-bold text-[#1F2937] dark:text-white">
                {nearest.name} — {nearest.city}, {nearest.state} ({nearest.pincode})
              </p>
            </div>
          </div>
          <p className="text-xs text-emerald-800 dark:text-emerald-300 font-medium">
            Same-day pickup cutoff: <strong>{nearest.sameDayCutoff}</strong>
          </p>
        </div>
      )}

      {/* Search + Type filter strip */}
      <div className="kartx-card p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search city, state, pincode, or service..."
            className="kartx-input w-full pl-9 pr-3 py-2 text-xs sm:text-sm"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {['All', 'HQ & Hub', 'Experience Store', 'Fulfillment Hub', 'Pickup Point'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                typeFilter === t
                  ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                  : 'bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 hover:border-[#F97316]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Interactive Map */}
        <div className="lg:col-span-7 space-y-4 lg:sticky lg:top-28">
          <div className="kartx-card p-2">
            <BranchesLeafletMap
              branches={filteredBranches}
              selectedId={selectedId}
              onSelect={setSelectedId}
            />
          </div>

          {selectedBranch && (
            <div className="kartx-card p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#F97316]">
                    {selectedBranch.code} · {selectedBranch.type}
                  </span>
                  <h2 className="font-display text-lg font-extrabold text-[#1F2937] dark:text-white mt-0.5">
                    {selectedBranch.name}
                  </h2>
                </div>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${selectedBranch.lat},${selectedBranch.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#1E3A8A] text-white hover:bg-[#1E40AF]"
                >
                  <span>Google Maps</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <p className="text-sm text-[#6B7280] dark:text-slate-300 flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#1E3A8A] dark:text-[#0EA5E9] shrink-0 mt-0.5" />
                <span>{selectedBranch.address}</span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#6B7280] dark:text-slate-300">
                <p className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-[#F97316]" />
                  <span>{selectedBranch.hours}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-[#16A34A]" />
                  <span>{selectedBranch.phone}</span>
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {selectedBranch.services.map((s) => (
                  <span
                    key={s}
                    className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-[#1F2937] dark:text-slate-200"
                  >
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Branch Directory List */}
        <div className="lg:col-span-5 space-y-3 max-h-[760px] overflow-y-auto pr-1">
          {filteredBranches.map((branch) => {
            const active = branch.id === selectedId;
            return (
              <button
                key={branch.id}
                type="button"
                onClick={() => setSelectedId(branch.id)}
                className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                  active
                    ? 'bg-[#1E3A8A]/5 dark:bg-blue-950/30 border-[#1E3A8A] dark:border-[#0EA5E9] shadow-sm'
                    : 'bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-800 hover:border-[#F97316]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Store className={`w-4 h-4 shrink-0 ${active ? 'text-[#F97316]' : 'text-[#1E3A8A] dark:text-[#0EA5E9]'}`} />
                    <span className="font-display text-sm font-bold text-[#1F2937] dark:text-white">
                      {branch.city}, {branch.state}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono font-semibold text-gray-500">
                    {branch.pincode}
                  </span>
                </div>
                <p className="mt-1 text-xs font-semibold text-[#1E3A8A] dark:text-[#0EA5E9]">
                  {branch.name}
                </p>
                <p className="mt-1 text-xs text-gray-500 dark:text-slate-400 line-clamp-2">
                  {branch.address}
                </p>
                <p className="mt-2 text-[11px] text-gray-500 dark:text-slate-400">
                  {branch.type} · Cutoff {branch.sameDayCutoff}
                </p>
              </button>
            );
          })}
          {filteredBranches.length === 0 && (
            <div className="kartx-card p-8 text-center text-sm text-gray-500">
              No branches match &ldquo;{search}&rdquo;.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
