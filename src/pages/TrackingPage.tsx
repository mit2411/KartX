import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Clock, Package, Play, Pause, Truck, MapPin, Home } from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { fetchOsrmRoute, LiveCourierMap } from '../components/MapComponents.tsx';
import { useApp } from '../lib/context.tsx';
import { auth, authFetch } from '../lib/firebase.ts';
import { formatDateTime } from '../lib/format.ts';
import { DELIVERY_STEPS, type Order, type TrackingEvent } from '../types.ts';

function stepIcon(status: string) {
  switch (status) {
    case 'Order Placed':
      return Package;
    case 'Packed':
      return CheckCircle2;
    case 'Shipped':
      return Truck;
    case 'Out for Delivery':
      return MapPin;
    default:
      return Home;
  }
}

export function TrackingPage({ trackingId }: { trackingId: string }) {
  const { firebaseUser, navigate, showToast } = useApp();
  const [order, setOrder] = useState<Order | null>(null);
  const [events, setEvents] = useState<TrackingEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [routeCoords, setRouteCoords] = useState<[number, number][]>([]);
  const [etaMin, setEtaMin] = useState<number>(25);
  const [distanceKm, setDistanceKm] = useState<number>(5.2);
  const [courierIdx, setCourierIdx] = useState(0);
  const [simulating, setSimulating] = useState(false);
  const timerRef = useRef<number | null>(null);

  const loadTracking = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`/api/tracking/${trackingId}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Tracking record not found.');
        return;
      }
      setOrder(data.order);
      setEvents(data.events ?? []);
    } catch {
      setError('Unable to load tracking data.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, trackingId]);

  useEffect(() => {
    loadTracking();
  }, [loadTracking]);

  // Fetch accurate OSRM route between warehouse and delivery address
  useEffect(() => {
    if (!order) return;
    const from: [number, number] = [order.warehouseLat, order.warehouseLng];
    const to: [number, number] = [
      order.deliveryLat ?? 23.0396,
      order.deliveryLng ?? 72.566,
    ];
    fetchOsrmRoute(from, to).then((r) => {
      setRouteCoords(r.coords);
      setEtaMin(r.durationMin);
      setDistanceKm(r.distanceKm);
    });
  }, [order]);

  // Real-time SSE tracking subscription (Bearer auth via fetch)
  useEffect(() => {
    if (!firebaseUser || !trackingId) return;
    const abortCtrl = new AbortController();

    (async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) return;
        const res = await fetch(`/api/stream/tracking/${trackingId}`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: abortCtrl.signal,
        });
        if (!res.ok || !res.body) return;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() ?? '';
          for (const block of blocks) {
            if (block.includes('event: tracking_update')) {
              const line = block.split('\n').find((l) => l.startsWith('data: '));
              if (line) {
                const payload = JSON.parse(line.slice(6)) as {
                  status: string;
                  event: TrackingEvent;
                };
                setEvents((prev) =>
                  prev.some((e) => e.id === payload.event.id) ? prev : [...prev, payload.event],
                );
                setOrder((prev) =>
                  prev ? { ...prev, deliveryStatus: payload.status } : prev,
                );
              }
            }
          }
        }
      } catch {
        // Closed on unmount
      }
    })();

    return () => abortCtrl.abort();
  }, [firebaseUser, trackingId]);

  // Simulated courier movement along the OSRM route persisting real order_tracking rows
  useEffect(() => {
    if (!simulating || routeCoords.length < 2) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      return;
    }

    timerRef.current = window.setInterval(async () => {
      setCourierIdx((prev) => {
        const step = Math.max(1, Math.floor(routeCoords.length / 6));
        const next = Math.min(routeCoords.length - 1, prev + step);
        const point = routeCoords[next];
        const ratio = next / (routeCoords.length - 1);
        const nextStatus =
          ratio >= 1
            ? 'Delivered'
            : ratio >= 0.6
              ? 'Out for Delivery'
              : 'Shipped';
        const note =
          nextStatus === 'Delivered'
            ? 'Package handed over at delivery address.'
            : nextStatus === 'Out for Delivery'
              ? 'Courier is approaching your neighborhood.'
              : 'In transit along the delivery route.';

        const etaMinutes =
          nextStatus === 'Delivered' ? 0 : Math.max(2, Math.round(etaMin * (1 - ratio)));

        authFetch(`/api/tracking/${trackingId}/step`, {
          method: 'POST',
          body: JSON.stringify({
            status: nextStatus,
            lat: point[0],
            lng: point[1],
            etaMinutes,
            note,
          }),
        }).catch(() => {});

        if (next >= routeCoords.length - 1) {
          setSimulating(false);
          showToast('Courier arrived — order marked Delivered!', 'success');
        }
        return next;
      });
    }, 5000);

    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [simulating, routeCoords, trackingId, etaMin, showToast]);

  if (!firebaseUser) {
    return (
      <div className="max-w-[720px] mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold">Sign in to track your order</h1>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-[1100px] mx-auto px-4 py-12 animate-pulse space-y-6">
        <div className="h-8 w-56 bg-gray-200 dark:bg-slate-800 rounded" />
        <div className="h-[400px] bg-gray-200 dark:bg-slate-800 rounded-2xl" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-[720px] mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold">{error ?? 'Shipment not found'}</h1>
        <button
          type="button"
          onClick={() => navigate('/orders')}
          className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer"
        >
          Back to Orders
        </button>
      </div>
    );
  }

  const warehouse: [number, number] = [order.warehouseLat, order.warehouseLng];
  const destination: [number, number] = [
    order.deliveryLat ?? 23.0396,
    order.deliveryLng ?? 72.566,
  ];
  const lastEvent = events[events.length - 1];
  const courierPos: [number, number] =
    routeCoords[courierIdx] ??
    (lastEvent ? [lastEvent.locationLat, lastEvent.locationLng] : warehouse);

  const activeStepIdx = Math.max(
    0,
    DELIVERY_STEPS.indexOf(order.deliveryStatus as (typeof DELIVERY_STEPS)[number]),
  );
  const progressRatio = routeCoords.length > 1 ? courierIdx / (routeCoords.length - 1) : 0;
  const remainingEta = order.deliveryStatus === 'Delivered' ? 0 : Math.max(2, Math.round(etaMin * (1 - progressRatio)));

  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div>
        <Breadcrumbs
          items={[{ label: 'My Orders', path: '/orders' }, { label: `Track ${order.trackingId}` }]}
          onNavigate={navigate}
        />
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-[#1F2937] dark:text-white">
              Live Order Tracking
            </h1>
            <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
              Tracking ID <span className="font-mono font-semibold text-[#1E3A8A] dark:text-blue-400">{order.trackingId}</span>
              <span className="mx-2">·</span>
              Order #{order.id}
            </p>
          </div>
          {order.deliveryStatus !== 'Delivered' && (
            <button
              type="button"
              onClick={() => setSimulating((s) => !s)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              {simulating ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{simulating ? 'Pause Courier Demo' : 'Simulate Live Delivery'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Map + ETA Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-4">
          <div className="relative kartx-card p-2 overflow-hidden">
            <div className="rounded-xl overflow-hidden">
              <LiveCourierMap
                warehouse={warehouse}
                destination={destination}
                routeCoords={routeCoords}
                courierPos={courierPos}
              />
            </div>
            {/* Floating top-left status pill */}
            <div className="pointer-events-none absolute top-5 left-5 z-[400] inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-md border border-[#E5E7EB] dark:border-[#334155] shadow-md text-xs font-bold text-[#1E3A8A] dark:text-[#0EA5E9]">
              <span className="w-2 h-2 rounded-full bg-[#16A34A] animate-pulse" />
              <span>{order.deliveryStatus}</span>
            </div>
            {/* Floating top-right ETA badge */}
            <div className="pointer-events-none absolute top-5 right-5 z-[400] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-[#1E3A8A] to-indigo-700 text-white shadow-md text-xs font-bold tabular-nums">
              <Clock className="w-3.5 h-3.5 text-[#F97316]" />
              <span>{remainingEta === 0 ? 'Arrived' : `ETA ${remainingEta} min`}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 kartx-card p-4 text-center">
            <div>
              <p className="text-xs text-[#6B7280] dark:text-[#94A3B8]">Current Status</p>
              <p className="font-display text-sm font-bold text-[#1E3A8A] dark:text-[#0EA5E9] mt-0.5">
                {order.deliveryStatus}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280] dark:text-[#94A3B8]">Estimated Arrival</p>
              <p className="font-mono text-sm font-bold mt-0.5 tabular-nums">
                {remainingEta === 0 ? 'Arrived' : `${remainingEta} min`}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#6B7280] dark:text-[#94A3B8]">Route Distance</p>
              <p className="font-mono text-sm font-bold mt-0.5 tabular-nums">{distanceKm} km</p>
            </div>
          </div>
        </div>

        {/* Visual Animated Step Timeline */}
        <aside className="lg:col-span-4 kartx-card p-6 space-y-6">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold tracking-tight text-[#1F2937] dark:text-[#F1F5F9]">Delivery Progress</h2>
              <span className="text-xs font-mono font-bold text-[#16A34A] tabular-nums">
                {Math.round(((activeStepIdx + 1) / DELIVERY_STEPS.length) * 100)}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-gray-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#1E3A8A] via-[#0EA5E9] to-[#16A34A] transition-all duration-500"
                style={{ width: `${Math.round(((activeStepIdx + 1) / DELIVERY_STEPS.length) * 100)}%` }}
              />
            </div>
            <button
              type="button"
              onClick={() => navigate('/branches')}
              className="text-[11px] font-semibold text-[#1E3A8A] dark:text-[#0EA5E9] hover:underline cursor-pointer"
            >
              Dispatched from Kartx Hub · View all 14 branches →
            </button>
          </div>
          <ol className="space-y-4">
            {DELIVERY_STEPS.map((step, idx) => {
              const done = idx <= activeStepIdx;
              const Icon = stepIcon(step);
              return (
                <motion.li
                  key={step}
                  initial={{ opacity: 0.4, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.3, delay: idx * 0.05 }}
                  className="flex items-start gap-3"
                >
                  <motion.div
                    animate={done ? { scale: [1, 1.15, 1] } : { scale: 1 }}
                    transition={{ duration: 0.35 }}
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      done
                        ? 'bg-[#16A34A] text-white shadow-sm'
                        : 'bg-gray-100 dark:bg-slate-800 text-gray-400'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </motion.div>
                  <div className="pt-1">
                    <p
                      className={`text-sm font-semibold transition-colors ${
                        done ? 'text-[#1F2937] dark:text-white' : 'text-gray-400'
                      }`}
                    >
                      {step}
                    </p>
                  </div>
                </motion.li>
              );
            })}
          </ol>

          <div className="pt-4 border-t border-gray-200 dark:border-slate-800 space-y-2">
            <p className="text-xs font-semibold text-gray-500">Live Activity Log</p>
            <ul className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
              {[...events].reverse().map((ev) => (
                <li key={ev.id} className="text-xs space-y-0.5">
                  <p className="font-medium text-[#1F2937] dark:text-slate-100">
                    {ev.status} — {ev.note}
                  </p>
                  <p className="text-gray-400 inline-flex items-center gap-1 tabular-nums">
                    <Clock className="w-3 h-3" />
                    {formatDateTime(ev.timestamp)}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
