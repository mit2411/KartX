export const FREE_DELIVERY_THRESHOLD = 200;
export const DELIVERY_FEE_UNDER_THRESHOLD = 99;
export const PLATFORM_FEE = 9;
export const GST_RATE = 0.18;
export const DEFAULT_GIFT_WRAP_FEE = 99;

export type GstRateSlab = 0 | 5 | 12 | 18 | 28;

export interface ProductGstInfo {
  rate: GstRateSlab;
  hsn: string;
  label: string;
}

export interface GstLineItemInput {
  productId?: number;
  name?: string;
  category?: string;
  price: number;
  quantity: number;
}

export interface ItemGstDetail {
  productId?: number;
  name: string;
  category: string;
  quantity: number;
  unitPrice: number;
  lineSubtotal: number;
  taxableAmount: number;
  gstRate: GstRateSlab;
  hsn: string;
  gstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
}

export interface GstSlabSummary {
  rate: GstRateSlab;
  taxableAmount: number;
  gstAmount: number;
}

export function getProductGstInfo(
  category: string,
  unitPrice: number,
  productName = '',
): ProductGstInfo {
  const cat = String(category || '').trim().toLowerCase();
  const name = String(productName || '').trim().toLowerCase();
  const price = Math.max(0, Number(unitPrice) || 0);

  if (cat.includes('book')) {
    return { rate: 0, hsn: '4901', label: 'Books · 0% GST Exempt' };
  }
  if (cat.includes('grocery') || cat.includes('gourmet')) {
    return { rate: 5, hsn: '0901', label: 'Essential Foods · 5% GST' };
  }
  if (cat.includes('fashion')) {
    if (price <= 1000) {
      return { rate: 5, hsn: '6109', label: 'Apparel ≤ ₹1,000 · 5% GST' };
    }
    return { rate: 12, hsn: '6205', label: 'Apparel & Footwear > ₹1,000 · 12% GST' };
  }
  if (cat.includes('toy') || cat.includes('game')) {
    return { rate: 12, hsn: '9503', label: 'Toys & Games · 12% GST' };
  }
  if (cat.includes('sport') || cat.includes('fitness')) {
    return { rate: 12, hsn: '9506', label: 'Sports & Fitness · 12% GST' };
  }
  if (cat.includes('home') || cat.includes('kitchen') || cat.includes('wellness')) {
    const isAppliance =
      price > 1500 ||
      /(cooker|kettle|coffee|fryer|lamp|diffuser|electric|clock)/.test(name);
    if (isAppliance) {
      return { rate: 18, hsn: '8516', label: 'Home Appliances & Lighting · 18% GST' };
    }
    return { rate: 12, hsn: '7323', label: 'Home Essentials · 12% GST' };
  }
  if (cat.includes('beauty') || cat.includes('personal care')) {
    const isLuxuryFragrance =
      price >= 2000 || /(perfum|parfum|mist|fragrance|eau de)/.test(name);
    if (isLuxuryFragrance) {
      return { rate: 28, hsn: '3303', label: 'Perfumes & Luxury Beauty · 28% GST' };
    }
    return { rate: 18, hsn: '3304', label: 'Skincare & Grooming · 18% GST' };
  }
  if (cat.includes('accessor') || cat.includes('carry')) {
    return { rate: 18, hsn: '4202', label: 'Bags, Eyewear & Carry · 18% GST' };
  }
  if (cat.includes('electronic') || cat.includes('audio')) {
    return { rate: 18, hsn: '8518', label: 'Consumer Electronics · 18% GST' };
  }
  return { rate: 18, hsn: '9999', label: 'Standard Goods · 18% GST' };
}

export function calculateGstAmount(taxablePlusPlatform: number, rate = GST_RATE): number {
  return Math.round(Math.max(0, taxablePlusPlatform) * rate);
}

export interface OrderPricingInput {
  subtotal: number;
  discountAmount?: number;
  loyaltyPointsUsed?: number;
  giftWrapFee?: number;
  items?: GstLineItemInput[];
}

export interface OrderPricingBreakdown {
  subtotal: number;
  discountAmount: number;
  loyaltyPointsUsed: number;
  taxableSubtotal: number;
  giftWrapFee: number;
  deliveryFee: number;
  platformFee: number;
  gstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  effectiveGstRate: number;
  itemGstDetails: ItemGstDetail[];
  slabSummaries: GstSlabSummary[];
  totalAmount: number;
  amountNeededForFreeDelivery: number;
  freeDeliveryUnlocked: boolean;
  totalSavings: number;
}

export function calculateOrderPricing(input: OrderPricingInput): OrderPricingBreakdown {
  const subtotal = Math.max(0, Math.round(Number(input.subtotal) || 0));
  if (subtotal <= 0) {
    return {
      subtotal: 0,
      discountAmount: 0,
      loyaltyPointsUsed: 0,
      taxableSubtotal: 0,
      giftWrapFee: 0,
      deliveryFee: 0,
      platformFee: 0,
      gstAmount: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      effectiveGstRate: 0,
      itemGstDetails: [],
      slabSummaries: [],
      totalAmount: 0,
      amountNeededForFreeDelivery: FREE_DELIVERY_THRESHOLD,
      freeDeliveryUnlocked: false,
      totalSavings: 0,
    };
  }

  const discountAmount = Math.max(
    0,
    Math.min(subtotal, Math.round(Number(input.discountAmount) || 0)),
  );
  const loyaltyPointsUsed = Math.max(
    0,
    Math.min(subtotal - discountAmount, Math.round(Number(input.loyaltyPointsUsed) || 0)),
  );
  const taxableSubtotal = Math.max(0, subtotal - discountAmount - loyaltyPointsUsed);
  const giftWrapFee = Math.max(0, Math.round(Number(input.giftWrapFee) || 0));

  const freeDeliveryUnlocked = subtotal >= FREE_DELIVERY_THRESHOLD;
  const deliveryFee = freeDeliveryUnlocked ? 0 : DELIVERY_FEE_UNDER_THRESHOLD;
  const platformFee = PLATFORM_FEE;
  const platformGst = Math.round(platformFee * GST_RATE);

  const items = Array.isArray(input.items) ? input.items.filter((i) => i.price > 0 && i.quantity > 0) : [];
  const itemGstDetails: ItemGstDetail[] = [];
  const slabTotals = new Map<GstRateSlab, { taxableAmount: number; gstAmount: number }>();

  let itemsGstSum = 0;

  if (items.length > 0) {
    const rawItemsTotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
    const ratio = rawItemsTotal > 0 ? taxableSubtotal / rawItemsTotal : 1;

    for (const item of items) {
      const lineSubtotal = Math.round(item.price * item.quantity);
      const taxableAmount = Math.max(0, Math.round(lineSubtotal * ratio));
      const info = getProductGstInfo(item.category ?? 'General', item.price, item.name ?? '');
      const itemGst = Math.round((taxableAmount * info.rate) / 100);
      const cgst = Math.floor(itemGst / 2);
      const sgst = itemGst - cgst;
      itemsGstSum += itemGst;

      itemGstDetails.push({
        productId: item.productId,
        name: item.name ?? 'Item',
        category: item.category ?? 'General',
        quantity: item.quantity,
        unitPrice: item.price,
        lineSubtotal,
        taxableAmount,
        gstRate: info.rate,
        hsn: info.hsn,
        gstAmount: itemGst,
        cgstAmount: cgst,
        sgstAmount: sgst,
      });

      const cur = slabTotals.get(info.rate) ?? { taxableAmount: 0, gstAmount: 0 };
      cur.taxableAmount += taxableAmount;
      cur.gstAmount += itemGst;
      slabTotals.set(info.rate, cur);
    }
  } else {
    itemsGstSum = Math.round(taxableSubtotal * GST_RATE);
    slabTotals.set(18, { taxableAmount: taxableSubtotal, gstAmount: itemsGstSum });
  }

  const gstAmount = itemsGstSum + platformGst;
  const cgstAmount = Math.floor(gstAmount / 2);
  const sgstAmount = gstAmount - cgstAmount;
  const effectiveGstRate =
    taxableSubtotal > 0 ? Number(((gstAmount / (taxableSubtotal + platformFee)) * 100).toFixed(1)) : 0;

  const slabSummaries: GstSlabSummary[] = Array.from(slabTotals.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([rate, val]) => ({
      rate,
      taxableAmount: val.taxableAmount,
      gstAmount: val.gstAmount,
    }));

  const totalAmount = Math.max(
    1,
    taxableSubtotal + giftWrapFee + deliveryFee + platformFee + gstAmount,
  );
  const amountNeededForFreeDelivery = freeDeliveryUnlocked
    ? 0
    : Math.max(0, FREE_DELIVERY_THRESHOLD - subtotal);
  const totalSavings =
    discountAmount + loyaltyPointsUsed + (freeDeliveryUnlocked ? DELIVERY_FEE_UNDER_THRESHOLD : 0);

  return {
    subtotal,
    discountAmount,
    loyaltyPointsUsed,
    taxableSubtotal,
    giftWrapFee,
    deliveryFee,
    platformFee,
    gstAmount,
    cgstAmount,
    sgstAmount,
    effectiveGstRate,
    itemGstDetails,
    slabSummaries,
    totalAmount,
    amountNeededForFreeDelivery,
    freeDeliveryUnlocked,
    totalSavings,
  };
}

export interface CouponRecommendation {
  best: {
    code: 'KARTX10' | 'WELCOME20';
    percent: number;
    estimatedSavings: number;
    description: string;
  } | null;
  nextUnlock: {
    code: 'KARTX10' | 'WELCOME20';
    percent: number;
    amountNeeded: number;
    maxDiscount: number;
  } | null;
}

export function getCouponRecommendation(subtotal: number): CouponRecommendation {
  const safeSubtotal = Math.max(0, Math.round(Number(subtotal) || 0));
  if (safeSubtotal >= 2000) {
    return {
      best: {
        code: 'WELCOME20',
        percent: 20,
        estimatedSavings: Math.min(1200, Math.round(safeSubtotal * 0.2)),
        description: '20% off (max ₹1,200)',
      },
      nextUnlock: null,
    };
  }
  if (safeSubtotal >= 1000) {
    return {
      best: {
        code: 'KARTX10',
        percent: 10,
        estimatedSavings: Math.min(750, Math.round(safeSubtotal * 0.1)),
        description: '10% off (max ₹750)',
      },
      nextUnlock: {
        code: 'WELCOME20',
        percent: 20,
        amountNeeded: 2000 - safeSubtotal,
        maxDiscount: 1200,
      },
    };
  }
  return {
    best: null,
    nextUnlock: {
      code: 'KARTX10',
      percent: 10,
      amountNeeded: 1000 - safeSubtotal,
      maxDiscount: 750,
    },
  };
}

export const GIFT_NOTE_TEMPLATES = [
  { label: 'Birthday', text: 'Happy Birthday! Wishing you joy, laughter, and wonderful surprises.' },
  { label: 'Anniversary', text: 'Happy Anniversary! Here is to many more cherished memories together.' },
  { label: 'Thank You', text: 'Thank you so much for everything! Sending warm wishes your way.' },
  { label: 'Congrats', text: 'Congratulations on your milestone! Enjoy this little celebration gift.' },
] as const;
