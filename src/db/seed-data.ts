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
    description: 'Headphones, smartwatches, power banks, speakers, and mechanical keyboards.',
  },
  {
    name: 'Fashion',
    slug: 'fashion',
    imageUrl: '/src/assets/images/product_casual_shirt_1798094396093.jpg',
    description: 'Shirts, watches, sneakers, jackets, and everyday Indian wardrobe staples.',
  },
  {
    name: 'Home',
    slug: 'home',
    imageUrl: '/src/assets/images/product_pressure_cooker_1798094398508.jpg',
    description: 'Bottles, pillows, cookware, coffee makers, and smart desk lamps.',
  },
  {
    name: 'Books',
    slug: 'books',
    imageUrl: '/src/assets/images/product_book_habits_1798094398979.jpg',
    description: 'Bestsellers on habits, finance, strategy, and personal growth.',
  },
  {
    name: 'Accessories',
    slug: 'accessories',
    imageUrl: '/src/assets/images/product_sunglasses_1798096303470.jpg',
    description: 'Backpacks, TWS earbuds, polarized sunglasses, wallets, and sleeves.',
  },
  {
    name: 'Beauty',
    slug: 'beauty',
    imageUrl: '/src/assets/images/product_skincare_set_1798093165144.jpg',
    description: 'Daily skincare sets, serums, sunscreen, perfumes, and grooming kits.',
  },
  {
    name: 'Sports',
    slug: 'sports',
    imageUrl: '/src/assets/images/product_sneakers_1798093164206.jpg',
    description: 'Running shoes, yoga mats, dumbbells, cricket gear, and hydration.',
  },
  {
    name: 'Toys',
    slug: 'toys',
    imageUrl: '/src/assets/images/product_keyboard_1798092098248.jpg',
    description: 'Building blocks, RC cars, board games, puzzles, and desk collectibles.',
  },
  {
    name: 'Grocery',
    slug: 'grocery',
    imageUrl: '/src/assets/images/product_coffee_maker_1798093163834.jpg',
    description: 'Artisan coffee, raw honey, almonds, olive oil, and organic pantry staples.',
  },
];

export const SAMPLE_PRODUCTS: SeedProduct[] = [
  // Electronics (5)
  {
    slug: 'boat-rockerz-450-headphones',
    name: 'boAt Rockerz 450 Bluetooth Headphones',
    description:
      'Wireless on-ear headphones with 40mm dynamic drivers, plush padded ear cushions, up to 15 hours playback, dual connectivity (Bluetooth & AUX), and lightweight foldable build.',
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
      '1.72-inch TruView display smartwatch with Bluetooth calling, digital crown navigation, 100 sports modes, 24x7 heart-rate & SpO2 monitoring, and IP68 water resistance.',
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
  {
    slug: 'keychron-k2-mechanical-keyboard',
    name: 'Keychron K2 Wireless Mechanical Keyboard',
    description:
      'Compact 75% hot-swappable mechanical keyboard with tactile brown switches, warm white backlight, dual Bluetooth/wired USB-C connectivity, and Mac/Windows keycaps.',
    price: 6999,
    originalPrice: 9999,
    imageUrl: '/src/assets/images/product_keyboard_1798092098248.jpg',
    stock: 15,
    category: 'Electronics',
    specs: '75% Layout · Hot-Swap Switches · Bluetooth 5.1 · 4000mAh Battery',
    rating: 4.8,
    reviewCount: 248,
    isFeatured: true,
  },

  // Fashion (5)
  {
    slug: 'allen-solly-mens-casual-shirt',
    name: 'Allen Solly Casual Shirt',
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
    name: 'Fastrack Analog Watch',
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
  {
    slug: 'levis-denim-trucker-jacket',
    name: "Levi's Classic Denim Jacket",
    description:
      'Iconic indigo mid-wash cotton denim trucker jacket with copper shank buttons, dual chest flap pockets, adjustable waist tabs, and reinforced double stitching.',
    price: 3299,
    originalPrice: 5499,
    imageUrl: 'https://images.unsplash.com/photo-1576995853123-5a10305d93c0?w=800',
    stock: 14,
    category: 'Fashion',
    specs: '100% Heavy Cotton Denim · Regular Fit · Machine Wash Cold',
    rating: 4.7,
    reviewCount: 142,
    isFeatured: false,
  },
  {
    slug: 'us-polo-cotton-hoodie',
    name: 'U.S. Polo Assn. Fleece Hoodie',
    description:
      'Ultra-soft brushed fleece pullover hoodie crafted in rich cotton blend with kangaroo pocket, ribbed cuffs, and subtle embroidered chest crest for cozy layering.',
    price: 1899,
    originalPrice: 3499,
    imageUrl: 'https://images.unsplash.com/photo-1556821840-3a63f95609a7?w=800',
    stock: 31,
    category: 'Fashion',
    specs: 'Cotton Fleece · Drawstring Hood · Regular Fit · Winter Ready',
    rating: 4.5,
    reviewCount: 98,
    isFeatured: false,
  },

  // Home (5)
  {
    slug: 'milton-thermosteel-bottle',
    name: 'Milton Thermosteel Bottle 1L',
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
    name: 'Wakefit Orthopedic Memory Foam Pillow',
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
    name: 'Prestige Svachh Pressure Cooker 5L',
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
  {
    slug: 'philips-architect-desk-lamp',
    name: 'Philips LED EyeCare Desk Lamp',
    description:
      'Flicker-free minimalist LED study lamp featuring 3 color temperature modes, stepless touch dimming, flexible gooseneck arm, and USB-A charging base.',
    price: 1599,
    originalPrice: 2899,
    imageUrl: '/src/assets/images/product_desk_lamp_1798092099269.jpg',
    stock: 33,
    category: 'Home',
    specs: '9W LED · 3 Color Modes · Touch Dimmer · EyeComfort Certified',
    rating: 4.6,
    reviewCount: 174,
    isFeatured: false,
  },
  {
    slug: 'morphy-richards-coffee-maker',
    name: 'Morphy Richards Drip Coffee Maker',
    description:
      '6-cup programmable drip coffee maker with reusable mesh filter, anti-drip carafe valve, keep-warm hot plate, and matte stainless trim for smooth morning brews.',
    price: 2499,
    originalPrice: 4195,
    imageUrl: '/src/assets/images/product_coffee_maker_1798093163834.jpg',
    stock: 19,
    category: 'Home',
    specs: '600W · 6-Cup Carafe · Anti-Drip · 2 Yr Warranty',
    rating: 4.4,
    reviewCount: 121,
    isFeatured: true,
  },

  // Books (5)
  {
    slug: 'atomic-habits-james-clear',
    name: 'Atomic Habits',
    description:
      'James Clear’s #1 global bestseller revealing a proven framework for building good habits, breaking bad ones, and mastering tiny daily behaviors that compound into remarkable results.',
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
  {
    slug: 'deep-work-cal-newport',
    name: 'Deep Work: Rules for Focused Success',
    description:
      'Cal Newport presents actionable strategies for eliminating distraction, mastering cognitively demanding skills, and doing genuinely meaningful work in a noisy digital world.',
    price: 379,
    originalPrice: 699,
    imageUrl: 'https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=800',
    stock: 48,
    category: 'Books',
    specs: 'Paperback · 304 pages · English · Productivity Classic',
    rating: 4.7,
    reviewCount: 289,
    isFeatured: false,
  },
  {
    slug: 'ikigai-japanese-secret',
    name: 'Ikigai: The Japanese Secret',
    description:
      'Explore the inspiring philosophy of Okinawa’s longest-living residents and learn practical daily habits to uncover purpose, joy, and calm balance in everyday life.',
    price: 299,
    originalPrice: 550,
    imageUrl: 'https://images.unsplash.com/photo-1512820790803-83ca734da794?w=800',
    stock: 80,
    category: 'Books',
    specs: 'Hardcover · 208 pages · English · Penguin Edition',
    rating: 4.6,
    reviewCount: 514,
    isFeatured: false,
  },
  {
    slug: 'rich-dad-poor-dad',
    name: 'Rich Dad Poor Dad',
    description:
      'Robert Kiyosaki’s iconic personal finance guide explaining assets vs. liabilities, financial literacy, cash flow, and building long-term independence from scratch.',
    price: 329,
    originalPrice: 599,
    imageUrl: 'https://images.unsplash.com/photo-1532012197267-da84d127e765?w=800',
    stock: 59,
    category: 'Books',
    specs: 'Paperback · 336 pages · English · 25th Anniversary Edition',
    rating: 4.7,
    reviewCount: 620,
    isFeatured: false,
  },

  // Accessories (5)
  {
    slug: 'wildhorn-laptop-backpack',
    name: 'Wildhorn Laptop Backpack 28L',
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
    name: 'boAt Airdopes 141 TWS Earbuds',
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
    name: 'Wildcraft Polarized Sunglasses',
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
  {
    slug: 'urban-leather-rfid-wallet',
    name: 'Urban Forest RFID Leather Wallet',
    description:
      'Handcrafted full-grain tan leather bifold wallet equipped with RFID blocking lining, 8 card slots, transparent ID sleeve, dual currency compartments, and coin pocket.',
    price: 699,
    originalPrice: 1999,
    imageUrl: 'https://images.unsplash.com/photo-1627123424574-724758594e93?w=800',
    stock: 44,
    category: 'Accessories',
    specs: 'Full-Grain Leather · RFID Blocking · Gift Box Included',
    rating: 4.5,
    reviewCount: 168,
    isFeatured: false,
  },
  {
    slug: 'anker-100w-gan-charger',
    name: 'Anker 100W GaN USB-C Charger',
    description:
      'Compact Gallium Nitride 3-port fast charger powering laptops, tablets, and smartphones simultaneously with ActiveShield 2.0 temperature protection and foldable plug.',
    price: 3499,
    originalPrice: 5999,
    imageUrl: 'svg:charger',
    stock: 20,
    category: 'Accessories',
    specs: '100W Output · 2x USB-C + 1x USB-A · GaN II Compact Design',
    rating: 4.8,
    reviewCount: 154,
    isFeatured: true,
  },

  // Beauty (5)
  {
    slug: 'minimalist-glow-skincare-set',
    name: 'Minimalist Daily Glow Skincare Set',
    description:
      'Dermatologist-formulated 3-step skincare bundle with gentle oat cleanser, 10% niacinamide brightening serum, and barrier-repair ceramide moisturizer.',
    price: 1199,
    originalPrice: 1899,
    imageUrl: '/src/assets/images/product_skincare_set_1798093165144.jpg',
    stock: 36,
    category: 'Beauty',
    specs: 'Fragrance-Free · All Skin Types · Clinically Tested · 3-Piece Set',
    rating: 4.7,
    reviewCount: 274,
    isFeatured: true,
  },
  {
    slug: 'plum-vitamin-c-serum-30ml',
    name: 'Plum 15% Vitamin C Face Serum',
    description:
      'Lightweight quick-absorbing brightening serum enriched with ethyl ascorbic acid, mandarin extract, and kakadu plum to fade dark spots and boost radiance.',
    price: 549,
    originalPrice: 790,
    imageUrl: 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=800',
    stock: 54,
    category: 'Beauty',
    specs: '30 ml · Vegan & Cruelty-Free · pH Balanced · Glass Dropper',
    rating: 4.5,
    reviewCount: 318,
    isFeatured: false,
  },
  {
    slug: 'dot-and-key-sunscreen-spf50',
    name: 'Dot & Key Watermelon Sunscreen SPF 50',
    description:
      'Ultra-light gel sunscreen with hyaluronic acid and vitamin C delivering broad-spectrum UVA/UVB & blue-light protection with zero white cast and cooling finish.',
    price: 449,
    originalPrice: 695,
    imageUrl: 'https://images.unsplash.com/photo-1556228578-0d85b1a4d571?w=800',
    stock: 62,
    category: 'Beauty',
    specs: 'SPF 50+ PA++++ · 50 g · Zero White Cast · Non-Sticky',
    rating: 4.6,
    reviewCount: 245,
    isFeatured: false,
  },
  {
    slug: 'bella-vita-luxury-perfume-set',
    name: 'Bella Vita Luxury Perfume Gift Set',
    description:
      'Signature eau de parfum discovery set featuring four long-lasting citrus, woody, and fresh aquatic scents crafted with imported European fragrance oils.',
    price: 799,
    originalPrice: 1499,
    imageUrl: 'https://images.unsplash.com/photo-1541643600914-78b084683601?w=800',
    stock: 41,
    category: 'Beauty',
    specs: '4 x 20 ml · Long-Lasting EDP · Travel Friendly Gift Box',
    rating: 4.4,
    reviewCount: 412,
    isFeatured: true,
  },
  {
    slug: 'philips-grooming-trimmer-pro',
    name: 'Philips Beard & Hair Trimmer Series 5000',
    description:
      'Precision stainless-steel self-sharpening trimmer offering 40 lock-in length settings, DualCut blades, 90-minute cordless runtime, and quick wash head.',
    price: 2199,
    originalPrice: 3495,
    imageUrl: 'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?w=800',
    stock: 23,
    category: 'Beauty',
    specs: '90 min Runtime · 40 Length Settings · USB Fast Charge · 2 Yr Warranty',
    rating: 4.6,
    reviewCount: 186,
    isFeatured: false,
  },

  // Sports (5)
  {
    slug: 'boldfit-tpe-yoga-mat-6mm',
    name: 'Boldfit Non-Slip Yoga Mat 6mm',
    description:
      'Eco-friendly dual-layer TPE exercise mat with laser-engraved alignment lines, sweat-resistant textured grip, and cushioned 6mm joint protection plus carry strap.',
    price: 799,
    originalPrice: 1999,
    imageUrl: 'https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=800',
    stock: 48,
    category: 'Sports',
    specs: '6mm Thick · 183 x 61 cm · Tear-Resistant TPE · Carry Strap',
    rating: 4.6,
    reviewCount: 204,
    isFeatured: true,
  },
  {
    slug: 'kore-hex-dumbbell-pair-10kg',
    name: 'Kore Rubber Coated Hex Dumbbells (2x5kg)',
    description:
      'Durable cast-iron hex dumbbells encased in anti-roll virgin rubber coating with knurled chrome handles for secure grip during home strength training.',
    price: 1699,
    originalPrice: 3299,
    imageUrl: 'https://images.unsplash.com/photo-1583454110551-21f2fa2afe61?w=800',
    stock: 19,
    category: 'Sports',
    specs: '10 kg Total (2 x 5 kg) · Anti-Roll Hex · Knurled Steel Grip',
    rating: 4.7,
    reviewCount: 132,
    isFeatured: false,
  },
  {
    slug: 'nike-revolution-gym-duffel',
    name: 'Nike Brasilia Training Duffel Bag',
    description:
      'Spacious water-repellent gym duffel bag with ventilated shoe tunnel, zippered valuables pocket, reinforced coated bottom, and detachable padded shoulder strap.',
    price: 2295,
    originalPrice: 3695,
    imageUrl: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800',
    stock: 21,
    category: 'Sports',
    specs: '41 L Volume · Shoe Compartment · Coated Bottom · Polyester',
    rating: 4.6,
    reviewCount: 95,
    isFeatured: false,
  },
  {
    slug: 'yonex-muscle-power-badminton',
    name: 'Yonex Muscle Power Badminton Racquet',
    description:
      'Lightweight isometric aluminum-graphite badminton racquet with rounded string frame for a larger sweet spot, crisp repulsion, and included full zip cover.',
    price: 1499,
    originalPrice: 2390,
    imageUrl: 'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?w=800',
    stock: 30,
    category: 'Sports',
    specs: 'Weight 88 g · Isometric Head · High Tension Frame · Full Cover',
    rating: 4.7,
    reviewCount: 178,
    isFeatured: true,
  },
  {
    slug: 'nivia-shining-star-football',
    name: 'Nivia Shining Star Size 5 Football',
    description:
      'Match-quality hand-stitched 32-panel rubberized football offering true bounce, rain-resistant synthetic casing, and high-retention butyl bladder.',
    price: 649,
    originalPrice: 1099,
    imageUrl: 'https://images.unsplash.com/photo-1575361204480-aadea25e6e68?w=800',
    stock: 42,
    category: 'Sports',
    specs: 'Size 5 · 32-Panel Hand-Stitched · All-Weather Grip · Butyl Bladder',
    rating: 4.5,
    reviewCount: 146,
    isFeatured: false,
  },

  // Toys (5)
  {
    slug: 'lego-classic-creative-bricks',
    name: 'LEGO Classic Creative Bricks Box (484 pcs)',
    description:
      'Inspire open-ended building fun with 484 colorful LEGO bricks in 35 shades, including windows, eyes, wheels, baseplate, and reusable plastic storage tub.',
    price: 2299,
    originalPrice: 3499,
    imageUrl: 'https://images.unsplash.com/photo-1587654780291-39c9404d746b?w=800',
    stock: 26,
    category: 'Toys',
    specs: '484 Pieces · Ages 4+ · Storage Box Included · ABS Safe Plastic',
    rating: 4.9,
    reviewCount: 382,
    isFeatured: true,
  },
  {
    slug: 'rc-stunt-racing-car-4wd',
    name: 'High-Speed 4WD RC Stunt Car',
    description:
      'Rechargeable 2.4GHz remote-control off-road monster car capable of 360-degree spins, double-sided driving, shock-absorbing rubber tires, and 40 min playtime.',
    price: 1599,
    originalPrice: 2999,
    imageUrl: 'https://images.unsplash.com/photo-1594787318286-3d835c1d207f?w=800',
    stock: 34,
    category: 'Toys',
    specs: '4WD · 2.4GHz Anti-Interference · USB Rechargeable · Ages 6+',
    rating: 4.4,
    reviewCount: 118,
    isFeatured: false,
  },
  {
    slug: 'catan-strategy-board-game',
    name: 'Catan Classic Strategy Board Game',
    description:
      'Award-winning family strategy game where 3–4 players trade resources, build settlements, and compete for dominance on the modular island of Catan.',
    price: 2499,
    originalPrice: 3499,
    imageUrl: 'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?w=800',
    stock: 18,
    category: 'Toys',
    specs: '3–4 Players · 60 min Playtime · Ages 10+ · Original Edition',
    rating: 4.8,
    reviewCount: 229,
    isFeatured: true,
  },
  {
    slug: 'speed-cube-magnetic-3x3',
    name: 'Magnetic Speed Cube 3x3 Pro',
    description:
      'Stickerless competition-grade 3x3 puzzle cube engineered with factory-installed magnets, butter-smooth corner cutting, and adjustable tension screws.',
    price: 499,
    originalPrice: 999,
    imageUrl: 'https://images.unsplash.com/photo-1591991564021-0662a8573199?w=800',
    stock: 58,
    category: 'Toys',
    specs: 'Stickerless ABS · Magnetic Core · Tension Adjustable · Display Stand',
    rating: 4.7,
    reviewCount: 194,
    isFeatured: false,
  },
  {
    slug: 'wooden-chess-magnetic-set',
    name: 'Folding Wooden Magnetic Chess Set',
    description:
      'Hand-finished folding wooden chess board with carved Staunton pieces, concealed felt-lined storage compartments, and balanced magnetic bases for travel.',
    price: 1199,
    originalPrice: 2199,
    imageUrl: 'https://images.unsplash.com/photo-1529699211952-734e80c4d42b?w=800',
    stock: 29,
    category: 'Toys',
    specs: '12 x 12 inch · Solid Wood · Magnetic Staunton Pieces · Travel Ready',
    rating: 4.6,
    reviewCount: 162,
    isFeatured: false,
  },

  // Grocery (5)
  {
    slug: 'blue-tokai-roasted-coffee-beans',
    name: 'Blue Tokai Attikan Estate Coffee (500g)',
    description:
      'Single-estate medium-dark roasted 100% Arabica coffee beans from Chikmagalur featuring tasting notes of dark chocolate, roasted almonds, and sweet figs.',
    price: 899,
    originalPrice: 1150,
    imageUrl: 'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?w=800',
    stock: 44,
    category: 'Grocery',
    specs: '500 g · 100% Arabica · Medium-Dark Roast · Freshly Packed',
    rating: 4.8,
    reviewCount: 276,
    isFeatured: true,
  },
  {
    slug: 'organic-raw-himalayan-honey-500g',
    name: 'Himalayan Multiflora Raw Honey (500g)',
    description:
      'Unprocessed cold-extracted wild forest honey collected from high-altitude Himalayan blossoms. Rich in natural enzymes, antioxidants, and NMR purity tested.',
    price: 499,
    originalPrice: 750,
    imageUrl: 'https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=800',
    stock: 56,
    category: 'Grocery',
    specs: '500 g Glass Jar · Raw & Unfiltered · No Added Sugar · NMR Tested',
    rating: 4.7,
    reviewCount: 215,
    isFeatured: false,
  },
  {
    slug: 'happilo-california-almonds-1kg',
    name: 'Happilo Premium California Almonds (1kg)',
    description:
      'Crunchy, nutrient-dense jumbo California almonds packed in a resealable zip pouch to lock in natural freshness, protein, vitamin E, and healthy fats.',
    price: 799,
    originalPrice: 1299,
    imageUrl: 'https://images.unsplash.com/photo-1508061253366-f7da158b6d46?w=800',
    stock: 68,
    category: 'Grocery',
    specs: '1 kg Resealable Pack · Non-GMO · High Protein · Zero Preservatives',
    rating: 4.6,
    reviewCount: 389,
    isFeatured: true,
  },
  {
    slug: 'borges-extra-virgin-olive-oil-1l',
    name: 'Borges Extra Virgin Olive Oil (1L)',
    description:
      'First cold-pressed Spanish extra virgin olive oil with balanced fruity aroma ideal for salads, roasting, Mediterranean dips, and everyday healthy cooking.',
    price: 1149,
    originalPrice: 1699,
    imageUrl: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=800',
    stock: 32,
    category: 'Grocery',
    specs: '1 Liter Bottle · Cold-Pressed · Imported from Spain · Low Acidity',
    rating: 4.7,
    reviewCount: 198,
    isFeatured: false,
  },
  {
    slug: 'vahdam-assam-green-tea-tin',
    name: 'Vahdam Himalayan Green Tea Loose Leaf',
    description:
      'Direct-from-garden whole leaf Himalayan green tea packed within 48 hours of harvest for crisp vegetal sweetness, clean caffeine lift, and rich antioxidants.',
    price: 599,
    originalPrice: 899,
    imageUrl: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=800',
    stock: 47,
    category: 'Grocery',
    specs: '100 g Metal Caddy · 50+ Cups · Single Origin · Vacuum Sealed',
    rating: 4.8,
    reviewCount: 164,
    isFeatured: false,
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
