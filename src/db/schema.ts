import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export interface OrderItemSnapshot {
  productId: number;
  name: string;
  price: number;
  quantity: number;
  imageUrl: string;
  category: string;
}

export interface ShippingAddress {
  fullName: string;
  phone: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
  lat?: number | null;
  lng?: number | null;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().default(''),
  phone: text('phone'),
  displayName: text('display_name'),
  avatarUrl: text('avatar_url'),
  address: text('address'),
  role: text('role').notNull().default('customer'),
  loyaltyPoints: integer('loyalty_points').notNull().default(100),
  referralCode: text('referral_code'),
  referredBy: text('referred_by'),
  referralCount: integer('referral_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  imageUrl: text('image_url').notNull(),
  description: text('description').notNull().default(''),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  price: integer('price').notNull(),
  originalPrice: integer('original_price'),
  imageUrl: text('image_url').notNull(),
  stock: integer('stock').notNull().default(0),
  category: text('category').notNull(),
  specs: text('specs').notNull().default(''),
  rating: doublePrecision('rating').notNull().default(4.5),
  reviewCount: integer('review_count').notNull().default(0),
  isFeatured: boolean('is_featured').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const cartItems = pgTable(
  'cart',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    quantity: integer('quantity').notNull().default(1),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('cart_user_product_idx').on(table.userUid, table.productId)],
);

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  items: jsonb('items').$type<OrderItemSnapshot[]>().notNull(),
  subtotalAmount: integer('subtotal_amount').notNull().default(0),
  discountAmount: integer('discount_amount').notNull().default(0),
  giftWrapFee: integer('gift_wrap_fee').notNull().default(0),
  loyaltyPointsUsed: integer('loyalty_points_used').notNull().default(0),
  loyaltyPointsEarned: integer('loyalty_points_earned').notNull().default(0),
  couponCode: text('coupon_code'),
  giftWrap: boolean('gift_wrap').notNull().default(false),
  giftMessage: text('gift_message'),
  deliverySlot: text('delivery_slot'),
  totalAmount: integer('total_amount').notNull(),
  shippingAddress: jsonb('shipping_address').$type<ShippingAddress>().notNull(),
  paymentStatus: text('payment_status').notNull().default('pending'),
  razorpayOrderId: text('razorpay_order_id'),
  razorpayPaymentId: text('razorpay_payment_id'),
  razorpaySignature: text('razorpay_signature'),
  deliveryStatus: text('delivery_status').notNull().default('Order Placed'),
  trackingId: text('tracking_id'),
  warehouseLat: doublePrecision('warehouse_lat').notNull().default(23.0225),
  warehouseLng: doublePrecision('warehouse_lng').notNull().default(72.5714),
  deliveryLat: doublePrecision('delivery_lat'),
  deliveryLng: doublePrecision('delivery_lng'),
  paymentMode: text('payment_mode').notNull().default('razorpay'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const orderTracking = pgTable('order_tracking', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  status: text('status').notNull(),
  locationLat: doublePrecision('location_lat').notNull(),
  locationLng: doublePrecision('location_lng').notNull(),
  note: text('note').notNull().default(''),
  timestamp: timestamp('timestamp').defaultNow().notNull(),
});

export const wishlist = pgTable(
  'wishlist',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    savedPrice: integer('saved_price').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('wishlist_user_product_idx').on(table.userUid, table.productId)],
);

export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  userUid: text('user_uid')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  userName: text('user_name').notNull().default('Kartx Shopper'),
  userAvatar: text('user_avatar'),
  rating: integer('rating').notNull(),
  comment: text('comment').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const productQuestions = pgTable('product_questions', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  userUid: text('user_uid')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  userName: text('user_name').notNull().default('Kartx Shopper'),
  question: text('question').notNull(),
  answer: text('answer'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const addresses = pgTable('addresses', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  label: text('label').notNull().default('Home'),
  fullName: text('full_name').notNull(),
  line1: text('line1').notNull(),
  city: text('city').notNull(),
  state: text('state').notNull(),
  pincode: text('pincode').notNull(),
  phone: text('phone').notNull(),
  lat: doublePrecision('lat'),
  lng: doublePrecision('lng'),
  isDefault: boolean('is_default').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  description: text('description').notNull().default(''),
  discountPercent: integer('discount_percent').notNull(),
  maxDiscount: integer('max_discount').notNull(),
  minOrder: integer('min_order').notNull().default(0),
  expiresAt: timestamp('expires_at').notNull(),
  active: boolean('active').notNull().default(true),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  message: text('message').notNull(),
  type: text('type').notNull().default('info'),
  link: text('link'),
  read: boolean('read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const stockAlerts = pgTable(
  'stock_alerts',
  {
    id: serial('id').primaryKey(),
    userUid: text('user_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    notified: boolean('notified').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('stock_alert_user_product_idx').on(table.userUid, table.productId)],
);

export const contactMessages = pgTable('contact_messages', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// New Kartx Tables
export const helpTickets = pgTable('help_tickets', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  status: text('status').notNull().default('open'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const callRecordings = pgTable('call_recordings', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  ticketId: integer('ticket_id').references(() => helpTickets.id, { onDelete: 'set null' }),
  recordingUrl: text('recording_url').notNull(),
  duration: integer('duration').notNull().default(0),
  mimeType: text('mime_type').notNull().default('audio/webm'),
  transcriptKeywords: text('transcript_keywords').default(''),
  audioData: text('audio_data'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const messageLogs = pgTable('message_logs', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid'),
  channel: text('channel').notNull(), // email | sms | whatsapp
  recipient: text('recipient').notNull(),
  content: text('content').notNull(),
  status: text('status').notNull().default('queued'),
  sentAt: timestamp('sent_at').defaultNow().notNull(),
});

export const trackingSessions = pgTable('tracking_sessions', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  courierLat: doublePrecision('courier_lat').notNull(),
  courierLng: doublePrecision('courier_lng').notNull(),
  etaMinutes: integer('eta_minutes').notNull().default(20),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const pushSubscriptions = pgTable('push_subscriptions', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .notNull()
    .references(() => users.uid, { onDelete: 'cascade' }),
  endpoint: text('endpoint').notNull(),
  keys: jsonb('keys').$type<Record<string, string>>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const adminAlerts = pgTable('admin_alerts', {
  id: serial('id').primaryKey(),
  type: text('type').notNull(), // review | order | ticket
  referenceId: integer('reference_id').notNull(),
  message: text('message').notNull(),
  read: boolean('read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const sitePages = pgTable('site_pages', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  contentHtml: text('content_html').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  cartItems: many(cartItems),
  orders: many(orders),
  wishlist: many(wishlist),
  reviews: many(reviews),
  addresses: many(addresses),
  notifications: many(notifications),
  helpTickets: many(helpTickets),
  callRecordings: many(callRecordings),
}));

export const productsRelations = relations(products, ({ many }) => ({
  cartItems: many(cartItems),
  wishlist: many(wishlist),
  reviews: many(reviews),
  questions: many(productQuestions),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(users, {
    fields: [orders.userUid],
    references: [users.uid],
  }),
  trackingEvents: many(orderTracking),
  trackingSessions: many(trackingSessions),
}));

export const orderTrackingRelations = relations(orderTracking, ({ one }) => ({
  order: one(orders, {
    fields: [orderTracking.orderId],
    references: [orders.id],
  }),
}));
