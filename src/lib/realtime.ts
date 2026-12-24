import type { Response } from 'express';

const userStreams = new Map<string, Set<Response>>();
const orderStreams = new Map<string, Set<Response>>();
const productReviewStreams = new Map<number, Set<Response>>();
const globalReviewStreams = new Set<Response>();
const adminAlertStreams = new Set<Response>();

function writeSse(res: Response, event: string, payload: unknown) {
  try {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  } catch {
    // Client disconnected
  }
}

export function subscribeUserStream(uid: string, res: Response): () => void {
  let set = userStreams.get(uid);
  if (!set) {
    set = new Set();
    userStreams.set(uid, set);
  }
  set.add(res);
  return () => {
    set?.delete(res);
    if (set && set.size === 0) userStreams.delete(uid);
  };
}

export function emitToUser(uid: string, event: string, payload: unknown) {
  const set = userStreams.get(uid);
  if (!set) return;
  for (const res of set) writeSse(res, event, payload);
}

export function subscribeOrderStream(trackingId: string, res: Response): () => void {
  const key = trackingId.toUpperCase();
  let set = orderStreams.get(key);
  if (!set) {
    set = new Set();
    orderStreams.set(key, set);
  }
  set.add(res);
  return () => {
    set?.delete(res);
    if (set && set.size === 0) orderStreams.delete(key);
  };
}

export function emitToOrder(trackingId: string, event: string, payload: unknown) {
  const set = orderStreams.get(trackingId.toUpperCase());
  if (!set) return;
  for (const res of set) writeSse(res, event, payload);
}

// Live product review streams (INSERT / UPDATE / DELETE)
export function subscribeProductReviewStream(productId: number, res: Response): () => void {
  let set = productReviewStreams.get(productId);
  if (!set) {
    set = new Set();
    productReviewStreams.set(productId, set);
  }
  set.add(res);
  return () => {
    set?.delete(res);
    if (set && set.size === 0) productReviewStreams.delete(productId);
  };
}

export function subscribeGlobalReviewStream(res: Response): () => void {
  globalReviewStreams.add(res);
  return () => {
    globalReviewStreams.delete(res);
  };
}

export function emitReviewEvent(
  productId: number,
  event: 'review_insert' | 'review_update' | 'review_delete',
  payload: unknown,
) {
  const set = productReviewStreams.get(productId);
  if (set) {
    for (const res of set) writeSse(res, event, payload);
  }
  for (const res of globalReviewStreams) writeSse(res, event, payload);
}

// Live admin alerts stream (bell + dashboard tables)
export function subscribeAdminAlertStream(res: Response): () => void {
  adminAlertStreams.add(res);
  return () => {
    adminAlertStreams.delete(res);
  };
}

export function emitAdminAlert(
  event: 'admin_alert' | 'admin_review' | 'admin_ticket' | 'admin_call',
  payload: unknown,
) {
  for (const res of adminAlertStreams) writeSse(res, event, payload);
}
