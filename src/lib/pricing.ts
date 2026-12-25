export const FREE_DELIVERY_THRESHOLD = 200;
export const DELIVERY_FEE_UNDER_THRESHOLD = 99;
export const PLATFORM_FEE = 9;
export const GST_RATE = 0.18;
export const MIN_GST = 15;
export const MAX_GST = 50;
export const DEFAULT_GIFT_WRAP_FEE = 99;

export function calculateGstAmount(taxablePlusPlatform: number): number {
  const raw = Math.round(Math.max(0, taxablePlusPlatform) * GST_RATE);
  return Math.min(MAX_GST, Math.max(MIN_GST, raw));
}

export interface OrderPricingInput {
  subtotal: number;
  discountAmount?: number;
  loyaltyPointsUsed?: number;
  giftWrapFee?: number;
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
  const gstAmount = calculateGstAmount(taxableSubtotal + platformFee);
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
