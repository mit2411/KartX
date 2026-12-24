export interface SeedCategory {
  name: string;
  slug: string;
  imageUrl: string;
  description: string;
}

export interface SeedProduct {
  slug: string;
  name: string;
  description: string;
  price: number;
  originalPrice?: number;
  imageUrl: string;
  stock: number;
  category: string;
  specs: string;
  rating: number;
  reviewCount: number;
  isFeatured: boolean;
}

export interface SeedCoupon {
  code: string;
  description: string;
  discountPercent: number;
  maxDiscount: number;
  minOrder: number;
  expiresAt: Date;
  active: boolean;
}

export const SAMPLE_CATEGORIES: SeedCategory[] = [
  {
    name: 'Electronics',
    slug: 'electronics',
    imageUrl: '/src/assets/images/product_headphones_1798092099610.jpg',
    description: 'Headphones, smartwatches, power banks, speakers, and everyday tech.',
  },
  {
    name: 'Fashion',
    slug: 'fashion',
    imageUrl: '/src/assets/images/product_casual_shirt_1798094396093.jpg',
    description: 'Men’s casual shirts, analog watches, and running shoes.',
  },
  {
    name: 'Home',
    slug: 'home',
    imageUrl: '/src/assets/images/product_pressure_cooker_1798094398508.jpg',
    description: 'Insulated bottles, orthopedic pillows, and kitchen essentials.',
  },
  {
    name: 'Books',
    slug: 'books',
    imageUrl: '/src/assets/images/product_book_habits_1798094398979.jpg',
    description: 'Bestselling books on habits, finance, and personal growth.',
  },
  {
    name: 'Accessories',
    slug: 'accessories',
    imageUrl: '/src/assets/images/product_sunglasses_1798096303470.jpg',
    description: 'Laptop backpacks, true wireless earbuds, and polarized sunglasses.',
  },
];

export const SAMPLE_PRODUCTS: SeedProduct[] = [
  // Electronics (4)
  {
    slug: 'boat-rockerz-450-headphones',
    name: 'boAt Rockerz 450 Bluetooth Headphones',
    description:
      'Wireless on-ear headphones with 40mm dynamic drivers, plush padded ear cushions, up to 15 hours of playback, dual connectivity (Bluetooth & AUX), and lightweight foldable design.',
    price: 1499,
    originalPrice: 3990,
    imageUrl: '/src/assets/images/product_headphones_1798092099610.jpg',
    stock: 34,
    category: 'Electronics',
    specs: '40mm drivers · 15 hr playback · Bluetooth 5.0 · AUX · 168 g',
    rating: 4.5,
    reviewCount: 128,
    isFeatured: true,
  },
  {
    slug: 'noise-colorfit-pro-4-smartwatch',
    name: 'Noise ColorFit Pro 4 Smartwatch',
    description:
      '1.72-inch TruView display smartwatch with Bluetooth calling, digital crown navigation, 100 sports modes, 24×7 heart-rate & SpO2 monitoring, and IP68 water resistance.',
    price: 2999,
    originalPrice: 5999,
    imageUrl: '/src/assets/images/product_smartwatch_1798093164947.jpg',
    stock: 22,
    category: 'Electronics',
    specs: '1.72" HD Display · BT Calling · 100 Sports Modes · IP68',
    rating: 4.4,
    reviewCount: 94,
    isFeatured: true,
  },
  {
    slug: 'mi-power-bank-20000mah',
    name: 'Mi Power Bank 20000mAh',
    description:
      'High-capacity 20000mAh lithium-polymer power bank featuring 18W fast charging, triple output ports, low-power charging mode for wearables, and 12-layer circuit protection.',
    price: 1799,
    originalPrice: 2799,
    imageUrl: '/src/assets/images/product_powerbank_1798094395448.jpg',
    stock: 41,
    category: 'Electronics',
    specs: '20000mAh · 18W Fast Charge · USB-C + Dual USB-A · 434 g',
    rating: 4.6,
    reviewCount: 212,
    isFeatured: true,
  },
  {
    slug: 'boat-stone-350-speaker',
    name: 'boAt Stone 350 Speaker',
    description:
      'Portable 10W RMS Bluetooth speaker with rich acoustic bass, IPX7 water resistance, TWS stereo pairing, and up to 12 hours of nonstop playback.',
    price: 1799,
    originalPrice: 3490,
    imageUrl: '/src/assets/images/product_speaker_1798092100088.jpg',
    stock: 28,
    category: 'Electronics',
    specs: '10W RMS · IPX7 Waterproof · 12 hr playback · Type-C Charge',
    rating: 4.6,
    reviewCount: 164,
    isFeatured: true,
  },

  // Fashion (3)
  {
    slug: 'allen-solly-mens-casual-shirt',
    name: "Allen Solly Shirt",
    description:
      'Slim-fit 100% breathable cotton casual button-down shirt in classic navy check. Finished with a clean spread collar, curved hem, and soft enzyme wash for all-day comfort.',
    price: 1299,
    originalPrice: 2299,
    imageUrl: '/src/assets/images/product_casual_shirt_1798094396093.jpg',
    stock: 29,
    category: 'Fashion',
    specs: '100% Cotton · Slim Fit · Full Sleeve · Machine Wash',
    rating: 4.3,
    reviewCount: 76,
    isFeatured: true,
  },
  {
    slug: 'fastrack-analog-watch',
    name: 'Fastrack Watch',
    description:
      'Modern analog wristwatch combining a deep navy sunray dial, orange second hand, brushed stainless steel case, date window, and supple brown leather strap.',
    price: 1995,
    originalPrice: 3295,
    imageUrl: '/src/assets/images/product_analog_watch_1798094398054.jpg',
    stock: 19,
    category: 'Fashion',
    specs: 'Quartz · 5 ATM Water Resistant · Leather Strap · 2 Yr Warranty',
    rating: 4.5,
    reviewCount: 64,
    isFeatured: true,
  },
  {
    slug: 'puma-running-shoes',
    name: 'Puma Running Shoes',
    description:
      'Lightweight everyday road running shoes engineered with a breathable mesh upper, SoftFoam+ cushioned footbed, and responsive rubber outsole for daily comfort.',
    price: 2499,
    originalPrice: 5499,
    imageUrl: '/src/assets/images/product_sneakers_1798093164206.jpg',
    stock: 18,
    category: 'Fashion',
    specs: 'SoftFoam+ insole · Breathable upper · Anti-slip rubber sole',
    rating: 4.6,
    reviewCount: 112,
    isFeatured: true,
  },

  // Home (3)
  {
    slug: 'milton-thermosteel-bottle',
    name: 'Milton Bottle 1L',
    description:
      'Double-wall vacuum-insulated 1000 ml stainless steel flask with inner copper coating to keep beverages hot or cold for up to 24 hours. Rust-proof and leak-proof.',
    price: 899,
    originalPrice: 1395,
    imageUrl: '/src/assets/images/product_steel_bottle_1798094397923.jpg',
    stock: 52,
    category: 'Home',
    specs: '1000 ml · 24 hr Hot/Cold · 304 Stainless Steel · BPA-free',
    rating: 4.7,
    reviewCount: 189,
    isFeatured: true,
  },
  {
    slug: 'wakefit-orthopedic-pillow',
    name: 'Wakefit Pillow',
    description:
      'Contoured ergonomic memory foam pillow designed to support cervical alignment and relieve neck stiffness, wrapped in a removable breathable quilted cover.',
    price: 1499,
    originalPrice: 2499,
    imageUrl: '/src/assets/images/product_ortho_pillow_1798094398676.jpg',
    stock: 25,
    category: 'Home',
    specs: 'Memory Foam · Cervical Support · Washable Cover · 1 Yr Warranty',
    rating: 4.6,
    reviewCount: 87,
    isFeatured: false,
  },
  {
    slug: 'prestige-pressure-cooker',
    name: 'Prestige Cooker 5L',
    description:
      'Induction-compatible polished stainless steel 5-liter pressure cooker with spillage-control lid, metallic safety plug, gasket release system, and stay-cool handles.',
    price: 2199,
    originalPrice: 3695,
    imageUrl: '/src/assets/images/product_pressure_cooker_1798094398508.jpg',
    stock: 16,
    category: 'Home',
    specs: '5 Liters · Induction & Gas · Stainless Steel · 5 Yr Warranty',
    rating: 4.8,
    reviewCount: 143,
    isFeatured: true,
  },

  // Books (2)
  {
    slug: 'atomic-habits-james-clear',
    name: 'Atomic Habits',
    description:
      'James Clear’s #1 global bestseller revealing a proven framework for building good habits, breaking bad ones, and mastering the tiny daily behaviors that lead to remarkable results.',
    price: 399,
    originalPrice: 799,
    imageUrl: '/src/assets/images/product_book_habits_1798094398979.jpg',
    stock: 65,
    category: 'Books',
    specs: 'Hardcover · 320 pages · English · Bestseller Edition',
    rating: 4.9,
    reviewCount: 412,
    isFeatured: true,
  },
  {
    slug: 'psychology-of-money-morgan-housel',
    name: 'The Psychology of Money',
    description:
      'Morgan Housel’s timeless lessons on wealth, greed, and happiness told through 19 engaging short stories exploring how people think about money and long-term decisions.',
    price: 349,
    originalPrice: 599,
    imageUrl: '/src/assets/images/product_book_money_1798094397139.jpg',
    stock: 72,
    category: 'Books',
    specs: 'Hardcover · 256 pages · English · Jaico Publishing',
    rating: 4.8,
    reviewCount: 356,
    isFeatured: true,
  },

  // Accessories (3)
  {
    slug: 'wildhorn-laptop-backpack',
    name: 'Wildhorn Backpack',
    description:
      'Water-resistant structured commuter backpack holding up to 16-inch laptops with padded shoulder straps, luggage pass-through, and anti-theft hidden back pocket.',
    price: 1299,
    originalPrice: 3499,
    imageUrl: '/src/assets/images/product_backpack_1798092099925.jpg',
    stock: 27,
    category: 'Accessories',
    specs: '28 L capacity · Fits 16" laptop · Rain-resistant · USB pass-through',
    rating: 4.6,
    reviewCount: 105,
    isFeatured: true,
  },
  {
    slug: 'boat-airdopes-141',
    name: 'boAt Airdopes 141',
    description:
      'True wireless earbuds delivering up to 42 hours total playback, ENx environmental noise cancellation for clear calls, BEAST low-latency gaming mode, and IPX4 splash resistance.',
    price: 1299,
    originalPrice: 4490,
    imageUrl: '/src/assets/images/product_earbuds_1798093164667.jpg',
    stock: 46,
    category: 'Accessories',
    specs: '42 hr playback · ENx Calls · Low Latency · ASAP Fast Charge',
    rating: 4.4,
    reviewCount: 289,
    isFeatured: true,
  },
  {
    slug: 'wildcraft-sunglasses',
    name: 'Wildcraft Sunglasses',
    description:
      'UV400 polarized wayfarer sunglasses featuring anti-glare deep blue tinted lenses and a lightweight matte black polycarbonate frame engineered for everyday glare protection.',
    price: 799,
    originalPrice: 1799,
    imageUrl: '/src/assets/images/product_sunglasses_1798096303470.jpg',
    stock: 38,
    category: 'Accessories',
    specs: 'UV400 Polarized · Matte Black Frame · Hard Case Included',
    rating: 4.5,
    reviewCount: 91,
    isFeatured: true,
  },
];

export const SAMPLE_COUPONS: SeedCoupon[] = [
  {
    code: 'KARTX10',
    description: '10% off orders above ₹1,000 (up to ₹750 instant savings).',
    discountPercent: 10,
    maxDiscount: 750,
    minOrder: 1000,
    expiresAt: new Date('2027-12-31T23:59:59Z'),
    active: true,
  },
  {
    code: 'WELCOME20',
    description: '20% off your cart above ₹2,000 (max savings ₹1,200).',
    discountPercent: 20,
    maxDiscount: 1200,
    minOrder: 2000,
    expiresAt: new Date('2027-12-31T23:59:59Z'),
    active: true,
  },
];

export const DELIVERY_STEPS = [
  'Order Placed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
] as const;

export const WAREHOUSE_COORDS = {
  lat: 23.0225,
  lng: 72.5714,
  label: 'Kartx Fulfillment Hub, Ahmedabad',
};
