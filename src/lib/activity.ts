import { auth, authFetch } from './firebase.ts';

const lastEventTime = new Map<string, number>();

/**
 * Lightweight fire-and-forget user activity logger so the store owner sees
 * live customer actions immediately inside the Database Console (/admin).
 */
export function trackStoreEvent(
  eventType: string,
  summary: string,
  referenceId?: string | number,
) {
  const key = `${eventType}:${summary.slice(0, 40)}`;
  const now = Date.now();
  const prev = lastEventTime.get(key) ?? 0;
  // Dedupe rapid duplicate pings within 5 seconds
  if (now - prev < 5000) return;
  lastEventTime.set(key, now);

  const body = JSON.stringify({
    eventType: eventType.slice(0, 40),
    summary: summary.slice(0, 220),
    referenceId: referenceId !== undefined ? String(referenceId).slice(0, 60) : '',
  });

  const sender = auth.currentUser
    ? authFetch('/api/events', { method: 'POST', body })
    : fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });

  sender.catch(() => {
    // non-blocking telemetry
  });
}
