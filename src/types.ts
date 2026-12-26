export type CurrencyCode = 'INR' | 'USD';

export interface Category {
  id: number;
  name: string;
  slug: string;
  imageUrl: string;
  description: string;
}

export interface Product {
  id: number;
  slug: string;
  name: string;
  description: string;
  price: number;
  originalPrice: number | null;
  imageUrl: string;
  stock: number;
  category: string;
  specs: string;
  rating: number;
  reviewCount: number;
  isFeatured: boolean;
  createdAt: string;
}

export interface CartItem {
  id: number;
  productId: number;
  quantity: number;
  name: string;
  slug: string;
  price: number;
  originalPrice: number | null;
  imageUrl: string;
  stock: number;
  category: string;
}

export interface WishlistItem {
  id: number;
  productId: number;
  savedPrice: number;
  createdAt: string;
  name: string;
  price: number;
  originalPrice: number | null;
  imageUrl: string;
  stock: number;
  category: string;
  rating: number;
}

export interface ShippingAddress {
  fullName: string;
  phone: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
  gstin?: string | null;
  lat?: number | null;
  lng?: number | null;
}

export interface SavedAddress {
  id: number;
  userUid: string;
  label: string;
  fullName: string;
  line1: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  lat: number | null;
  lng: number | null;
  isDefault: boolean;
  createdAt: string;
}

export interface OrderItemSnapshot {
  productId: number;
  name: string;
  price: number;
  quantity: number;
  imageUrl: string;
  category: string;
}

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'cancelled';

export interface Order {
  id: number;
  userUid: string;
  items: OrderItemSnapshot[];
  subtotalAmount: number;
  discountAmount: number;
  giftWrapFee: number;
  deliveryFee?: number;
  platformFee?: number;
  gstAmount?: number;
  loyaltyPointsUsed: number;
  loyaltyPointsEarned: number;
  couponCode: string | null;
  giftWrap: boolean;
  giftMessage: string | null;
  deliverySlot: string | null;
  totalAmount: number;
  shippingAddress: ShippingAddress;
  paymentStatus: PaymentStatus;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  razorpaySignature: string | null;
  deliveryStatus: string;
  trackingId: string | null;
  warehouseLat: number;
  warehouseLng: number;
  deliveryLat: number | null;
  deliveryLng: number | null;
  paymentMode: 'razorpay' | 'demo' | 'upi';
  createdAt: string;
}

export interface TrackingEvent {
  id: number;
  orderId: number;
  status: string;
  locationLat: number;
  locationLng: number;
  note: string;
  timestamp: string;
}

export interface Review {
  id: number;
  productId: number;
  userUid?: string;
  userName: string;
  userAvatar?: string | null;
  productName?: string;
  rating: number;
  comment: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ProductQuestion {
  id: number;
  productId: number;
  userUid: string;
  userName: string;
  question: string;
  answer: string | null;
  createdAt: string;
}

export interface Coupon {
  id: number;
  code: string;
  description: string;
  discountPercent: number;
  maxDiscount: number;
  minOrder: number;
  expiresAt: string;
  active: boolean;
}

export interface AppNotification {
  id: number;
  userUid: string;
  title: string;
  message: string;
  type: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  phone: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  address: string | null;
  role: 'customer' | 'admin' | string;
  loyaltyPoints: number;
  referralCode: string | null;
  referredBy: string | null;
  referralCount: number;
  createdAt: string;
}

export interface HelpTicket {
  id: number;
  userUid: string;
  subject: string;
  message: string;
  status: string;
  createdAt: string;
}

export interface CallRecording {
  id: number;
  userUid: string;
  ticketId: number | null;
  recordingUrl: string;
  duration: number;
  mimeType: string;
  transcriptKeywords?: string | null;
  createdAt: string;
}

export interface MessageLog {
  id: number;
  userUid: string | null;
  channel: string;
  recipient: string;
  content: string;
  status: string;
  sentAt: string;
}

export interface TrackingSession {
  id: number;
  orderId: number;
  courierLat: number;
  courierLng: number;
  etaMinutes: number;
  updatedAt: string;
}

export interface AdminAlert {
  id: number;
  type: string;
  referenceId: number;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface SitePage {
  id: number;
  slug: string;
  title: string;
  contentHtml: string;
  updatedAt: string;
}

export const DELIVERY_STEPS = [
  'Order Placed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
] as const;
