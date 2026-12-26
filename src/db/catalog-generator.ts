import type { SeedProduct } from './seed-data.ts';

export const TARGET_CATALOG_SIZE = 480;

interface CategoryBlueprint {
  category: string;
  brands: string[];
  items: string[];
  variants: string[];
  images: string[];
  priceRange: [number, number];
  specs: string[];
}

const BLUEPRINTS: CategoryBlueprint[] = [
  {
    category: 'Electronics',
    brands: ['boAt', 'Noise', 'OnePlus', 'Sony', 'JBL', 'Samsung', 'Mi', 'Realme', 'Portronics', 'Anker', 'Logitech', 'Keychron', 'Ambrane', 'Boult', 'Fire-Boltt'],
    items: [
      'Wireless Headphones', 'Bluetooth Earbuds', 'Smartwatch', 'Fast Power Bank',
      'Portable Speaker', 'Mechanical Keyboard', 'Wireless Mouse', 'USB-C Hub',
      'Soundbar Mini', 'Gaming Headset', 'Neckband Earphones', 'Fast Charger Adapter',
      'Dash Camera', 'Webcam Full HD', 'Bluetooth Tracker',
    ],
    variants: ['Pro', 'Max', 'Lite', 'Air', 'Studio', 'Neo', 'Ultra', 'Prime', 'Series 2', 'Edition X', 'Sport', 'Carbon', 'Matte Black', 'Midnight Blue', 'Silver'],
    images: [
      '/src/assets/images/product_headphones_1798092099610.jpg',
      '/src/assets/images/product_smartwatch_1798093164947.jpg',
      '/src/assets/images/product_powerbank_1798094395448.jpg',
      '/src/assets/images/product_speaker_1798092100088.jpg',
      '/src/assets/images/product_keyboard_1798092098248.jpg',
      '/src/assets/images/product_earbuds_1798093164667.jpg',
    ],
    priceRange: [499, 14499],
    specs: [
      'Bluetooth 5.3 · USB-C Fast Charge · 1-Year Warranty',
      'IPX5 Splash Resistant · Low Latency Mode · BIS Certified',
      '40mm Dynamic Drivers · 30 Hr Playback · Dual Pairing',
      '1.85" AMOLED Display · BT Calling · SpO2 & Sleep Track',
      '65W GaN Output · Multi-Device Safe · Surge Protection',
    ],
  },
  {
    category: 'Fashion',
    brands: ['Levi\'s', 'Allen Solly', 'U.S. Polo Assn.', 'Roadster', 'H&M', 'Zara Basics', 'Campus', 'Puma', 'Adidas', 'Peter England', 'Wrogn', 'Jack & Jones', 'HRX', 'Louis Philippe', 'Snitch'],
    items: [
      'Cotton Casual Shirt', 'Slim Fit Chinos', 'Denim Jacket', 'Fleece Hoodie',
      'Running Sneakers', 'Analog Wristwatch', 'Linen Kurta Shirt', 'Polo T-Shirt',
      'Cargo Joggers', 'Bomber Jacket', 'Oxford Dress Shirt', 'Chelsea Boots',
      'Graphic Sweatshirt', 'Canvas Loafers', 'Tailored Blazer',
    ],
    variants: ['Indigo', 'Olive Green', 'Charcoal', 'Ivory White', 'Navy Blue', 'Rust Orange', 'Sand Beige', 'Classic Fit', 'Slim Fit', 'Oversized', 'Regular Fit', 'Stone Wash'],
    images: [
      '/src/assets/images/product_casual_shirt_1798094396093.jpg',
      '/src/assets/images/product_analog_watch_1798094398054.jpg',
      '/src/assets/images/product_sneakers_1798093164206.jpg',
      'https://images.unsplash.com/photo-1576995853123-5a10305d93c0?w=800',
      'https://images.unsplash.com/photo-1556821840-3a63f95609a7?w=800',
    ],
    priceRange: [399, 6499],
    specs: [
      '100% Breathable Cotton · Machine Washable · Tailored Stitch',
      'Memory Foam Insole · Lightweight Grip Sole · Daily Wear',
      'Pre-Shrunk Fabric · Fade-Resistant Dye · Comfort Stretch',
      'Stainless Case · Mineral Glass · 3 ATM Water Resistant',
      'Soft Brushed Fleece · Ribbed Cuffs · All-Season Layer',
    ],
  },
  {
    category: 'Home',
    brands: ['Milton', 'Prestige', 'Hawkins', 'Sleepwell', 'Wakefit', 'Pigeon', 'Borosil', 'Solimo', 'Philips', 'Wipro', 'Bajaj', 'Kent', 'Cello', 'Urban Ladder', 'IKEA Style'],
    items: [
      'Insulated Steel Bottle', 'Memory Foam Pillow', 'Pressure Cooker', 'LED Desk Lamp',
      'Drip Coffee Maker', 'Electric Kettle', 'Air Fryer Basket', 'Ceramic Dinner Set',
      'Cotton Bedsheet Set', 'Storage Organizer Box', 'Vacuum Thermos Flask', 'Table Clock',
      'Microfiber Towel Pack', 'Non-Stick Kadhai', 'Aroma Diffuser',
    ],
    variants: ['1L', '500ml', '3L', '5L', 'Queen Size', 'King Size', 'Matte Finish', 'Copper Tone', 'Warm White', 'Eco Series', 'Tri-Ply', 'Induction Base'],
    images: [
      '/src/assets/images/product_steel_bottle_1798094397923.jpg',
      '/src/assets/images/product_ortho_pillow_1798094398676.jpg',
      '/src/assets/images/product_pressure_cooker_1798094398508.jpg',
      '/src/assets/images/product_desk_lamp_1798092099269.jpg',
      '/src/assets/images/product_coffee_maker_1798093163834.jpg',
    ],
    priceRange: [299, 8999],
    specs: [
      'Food-Grade 304 Steel · Double-Wall Vacuum · BPA Free',
      '3-Level Dimming · Touch Control · Eye-Care LED',
      'Induction Compatible · ISI Certified · 5-Year Warranty',
      'Breathable Bamboo Cover · Ergonomic Neck Support',
      'Rapid Brew · Easy Clean Filter · Energy Efficient',
    ],
  },
  {
    category: 'Books',
    brands: ['Penguin India', 'HarperCollins', 'Jaico', 'Bloomsbury', 'Rupa', 'Pan Macmillan', 'Westland', 'Hachette', 'Random House', 'Scholastic'],
    items: [
      'Atomic Habits Guide', 'Wealth & Mindset', 'Startup Playbook', 'Indian History Notes',
      'Deep Focus Manual', 'Product Design Craft', 'Financial Freedom 101', 'Communication Mastery',
      'Leadership Principles', 'Classic Fiction Edition', 'Daily Stoic Journal', 'Coding Interview Prep',
      'Mindful Living Book', 'Investing Simplified', 'Productivity Blueprint',
    ],
    variants: ['Paperback', 'Hardcover', 'Collector\'s Edition', 'Revised 2026', 'Illustrated', 'Pocket Edition', 'Box Set', 'Annotated', 'Hindi-English Edition', 'Workbook'],
    images: [
      '/src/assets/images/product_book_habits_1798094398979.jpg',
      '/src/assets/images/product_book_money_1798094397139.jpg',
      'https://images.unsplash.com/photo-1544947950-fa07a98d237f?w=800',
      'https://images.unsplash.com/photo-1512820790803-83ca734da794?w=800',
      'https://images.unsplash.com/photo-1532012197267-da84d127e765?w=800',
    ],
    priceRange: [199, 1899],
    specs: [
      '320 Pages · Cream Acid-Free Paper · Crisp Print',
      'Bestselling Edition · Bookmark Ribbon · Gift Ready',
      'Hardbound Matte Jacket · Sewn Spine · Durable Build',
      'Includes Summary Charts · Action Exercises · Latest Print',
    ],
  },
  {
    category: 'Accessories',
    brands: ['Skybags', 'American Tourister', 'Fastrack', 'Wildcraft', 'Titan', 'Ray-Ban Style', 'Tommy Hilfiger', 'Spigen', 'Caprese', 'Mokobara', 'DailyObjects', 'Urban Tribe'],
    items: [
      'Laptop Backpack', 'Polarized Sunglasses', 'RFID Leather Wallet', 'TWS Earbuds Case',
      'Travel Duffle Bag', 'Laptop Sleeve 15.6"', 'Braided USB-C Cable', 'Waist Sling Bag',
      'Passport Organizer', 'Keychain Multi-Tool', 'Card Holder Slim', 'Watch Strap Leather',
      'Phone Stand Aluminum', 'Cable Organizer Pouch', 'Hard-Shell Tech Kit',
    ],
    variants: ['30L', '22L', 'Waterproof', 'Jet Black', 'Tan Brown', 'Steel Grey', 'UV400', 'Anti-Theft', 'Magnetic', 'Executive', 'Minimalist', 'Travel Edition'],
    images: [
      '/src/assets/images/product_backpack_1798092099925.jpg',
      '/src/assets/images/product_earbuds_1798093164667.jpg',
      '/src/assets/images/product_sunglasses_1798096303470.jpg',
      'https://images.unsplash.com/photo-1627123424574-724758594e93?w=800',
      'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800',
    ],
    priceRange: [249, 4999],
    specs: [
      'Water-Repellent Nylon · Padded Laptop Sleeve · YKK Zips',
      'UV400 Polarized Lens · Lightweight Metal Frame · Hard Case',
      'Full-Grain Leather · RFID Blocking · 8 Card Slots',
      'Shock-Absorbing Corners · Compact Daily Carry',
    ],
  },
  {
    category: 'Beauty',
    brands: ['Minimalist', 'Dot & Key', 'Mamaearth', 'Plum', 'Lakmé', 'Nivea', 'Cetaphil', 'Beardo', 'Philips Grooming', 'The Derma Co', 'Neutrogena', 'Forest Essentials'],
    items: [
      'Vitamin C Serum', 'Hydrating Skincare Kit', 'SPF 50 Sunscreen Gel', 'Eau de Parfum',
      'Beard Trimmer Pro', 'Niacinamide Moisturizer', 'Gentle Foaming Cleanser', 'Hair Repair Mask',
      'Lip Care Balm Duo', 'Charcoal Face Wash', 'Body Mist Fresh', 'Under-Eye Roll-On',
      'Grooming Kit 6-in-1', 'Aloe Vera Soothing Gel', 'Night Recovery Cream',
    ],
    variants: ['30ml', '50ml', '100ml', '150ml', 'Combo Pack', 'Sensitive Skin', 'Oil-Free', 'Matte Finish', 'Woody Musk', 'Citrus Fresh', 'Dermat Tested', 'Travel Mini'],
    images: [
      '/src/assets/images/product_skincare_set_1798093165144.jpg',
      'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=800',
      'https://images.unsplash.com/photo-1556228578-0d85b1a4d571?w=800',
      'https://images.unsplash.com/photo-1541643600914-78b084683601?w=800',
      'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?w=800',
    ],
    priceRange: [199, 3499],
    specs: [
      'Paraben & Sulfate Free · Dermatologically Tested · Cruelty Free',
      'Non-Comedogenic · Fast Absorbing · Daily AM/PM Use',
      'Long-Lasting 8 Hr Fragrance · Alcohol-Balanced Blend',
      'Self-Sharpening Blades · 90 Min Cordless · USB Rechargeable',
    ],
  },
  {
    category: 'Sports',
    brands: ['Decathlon', 'Nivia', 'Yonex', 'SG Cricket', 'Puma Sport', 'Nike Style', 'Boldfit', 'Strauss', 'Vector X', 'Cultsport', 'Cosco', 'Kookaburra'],
    items: [
      'Anti-Slip Yoga Mat', 'Rubber Hex Dumbbells', 'Gym Duffle Bag', 'Badminton Racquet',
      'Match Football Size 5', 'Resistance Bands Set', 'Skipping Jump Rope', 'Running Shoes Mesh',
      'Shaker Bottle 700ml', 'Wrist Support Wraps', 'Knee Compression Sleeve', 'Ab Roller Wheel',
      'Cricket Batting Gloves', 'Push-Up Bar Stand', 'Fitness Foam Roller',
    ],
    variants: ['6mm TPE', '5kg Pair', '10kg Pair', 'Pro Grip', 'Lightweight', 'Neon Lime', 'Carbon Black', 'Size 8', 'Size 9', 'Size 10', 'Heavy Duty', 'Home Gym Kit'],
    images: [
      '/src/assets/images/product_sneakers_1798093164206.jpg',
      'https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=800',
      'https://images.unsplash.com/photo-1583454110551-21f2fa2afe61?w=800',
      'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?w=800',
      'https://images.unsplash.com/photo-1575361204480-aadea25e6e68?w=800',
    ],
    priceRange: [299, 7999],
    specs: [
      'High-Density Grip · Sweat Resistant · Carry Strap Included',
      'Ergonomic Knurled Handle · Floor-Safe Rubber Coating',
      'Graphite Frame · Balanced Swing · Full Cover Included',
      'Breathable Compression Knit · Reinforced Stitching',
    ],
  },
  {
    category: 'Toys',
    brands: ['LEGO Style', 'Funskool', 'Mattel', 'Hot Wheels', 'Hasbro', 'Rubik\'s', 'Skillmatics', 'Imagimake', 'Smartivity', 'Fisher-Price'],
    items: [
      'STEM Building Blocks', 'RC Stunt Car 4WD', 'Strategy Board Game', 'Magnetic Speed Cube',
      'Wooden Chess Set', 'Die-Cast Car Pack', 'Art & Craft DIY Kit', 'Solar Robot Kit',
      'Memory Card Game', 'Jigsaw Puzzle 1000pc', 'Foam Dart Blaster', 'Desk Balance Toy',
      'Magnetic Tiles Set', 'Wooden Domino Rally', 'Mini Drone Indoor',
    ],
    variants: ['250 Pieces', '500 Pieces', 'Rechargeable', 'Travel Edition', 'Magnetic Pro', 'Classic Wooden', 'STEM Certified', 'Glow Edition', 'Collector Pack', 'Family Fun'],
    images: [
      '/src/assets/images/product_keyboard_1798092098248.jpg',
      'https://images.unsplash.com/photo-1587654780291-39c9404d746b?w=800',
      'https://images.unsplash.com/photo-1594787318286-3d835c1d207f?w=800',
      'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?w=800',
      'https://images.unsplash.com/photo-1591991564021-0662a8573199?w=800',
      'https://images.unsplash.com/photo-1529699211952-734e80c4d42b?w=800',
    ],
    priceRange: [249, 4499],
    specs: [
      'Non-Toxic BIS Certified ABS · Ages 6+ · Smooth Edges',
      '2.4GHz Remote · USB Rechargeable · 360° Flip Stunts',
      'Solid Wood Finish · Felt Storage · Travel Friendly',
      '2–6 Players · Family Game Night · Durable Print',
    ],
  },
  {
    category: 'Grocery',
    brands: ['Blue Tokai', 'Happilo', 'Vahdam', 'Borges', 'Tata Sampann', 'Organic India', 'Yogabar', 'Sleepy Owl', 'Saffola', 'True Elements', 'Farmley', 'Davidoff Style'],
    items: [
      'Arabica Coffee Beans', 'Raw Himalayan Honey', 'California Almonds', 'Extra Virgin Olive Oil',
      'Himalayan Green Tea', 'Rolled Oats High Protein', 'Dark Chocolate Granola', 'Kashmiri Saffron Tin',
      'Roasted Cashews Jar', 'Cold-Pressed Coconut Oil', 'Chia & Flax Seeds', 'Masala Chai Tin',
      'Peanut Butter Crunchy', 'Mixed Dry Fruits Box', 'Apple Cider Vinegar',
    ],
    variants: ['250g', '500g', '1kg', '500ml', '1L', 'Family Pack', 'Gift Tin', 'Resealable Pouch', 'Unsweetened', 'Cold-Pressed', 'Single Origin', 'Organic Certified'],
    images: [
      'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?w=800',
      'https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=800',
      'https://images.unsplash.com/photo-1508061253366-f7da158b6d46?w=800',
      'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=800',
      'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=800',
    ],
    priceRange: [199, 2499],
    specs: [
      'FSSAI Certified · Zero Preservatives · Fresh Batch',
      'Vacuum-Sealed Freshness · Non-GMO · Direct From Farm',
      'Rich in Antioxidants & Protein · Vegetarian · Lab Tested',
      'Resealable Pouch · 12-Month Shelf Life · India Origin',
    ],
  },
];

// Fast deterministic PRNG (mulberry32) so product IDs 46..10000 never shift across restarts
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface GeneratedProductRecord extends SeedProduct {
  id: number;
  createdAt: Date;
}

const FLASH_ONE_RUPEE_ITEMS: Array<{
  brand: string;
  item: string;
  variant: string;
  category: string;
  originalPrice: number;
  imageUrl: string;
  specs: string;
}> = [
  {
    brand: 'boAt',
    item: 'Microfiber Screen Wipe Cloth',
    variant: '₹1 Flash Steal',
    category: 'Accessories',
    originalPrice: 149,
    imageUrl: '/src/assets/images/product_earbuds_1798093164667.jpg',
    specs: 'Ultra-Soft Lint-Free · Safe for Laptops & Lenses · Pocket Sleeve',
  },
  {
    brand: 'Portronics',
    item: 'USB-C Cable Protector',
    variant: '4-Pack ₹1 Drop',
    category: 'Electronics',
    originalPrice: 129,
    imageUrl: '/src/assets/images/product_powerbank_1798094395448.jpg',
    specs: 'Flexible Silicone · Anti-Fray Spiral Guard · Universal Fit',
  },
  {
    brand: 'Penguin India',
    item: 'Pocket Habit Tracker',
    variant: '₹1 Flash Edition',
    category: 'Books',
    originalPrice: 99,
    imageUrl: '/src/assets/images/product_book_habits_1798094398979.jpg',
    specs: '64 Pages · 30-Day Streak Grid · 0% GST Exempt Book',
  },
  {
    brand: 'Vahdam',
    item: 'Masala Chai Trial Pack',
    variant: '25g ₹1 Steal',
    category: 'Grocery',
    originalPrice: 149,
    imageUrl: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=800',
    specs: '10 Cups Yield · Assam Loose Leaf + Cardamom · FSSAI Certified',
  },
  {
    brand: 'DailyObjects',
    item: 'Anodized Metal Key Tag',
    variant: '₹1 Flash Deal',
    category: 'Accessories',
    originalPrice: 199,
    imageUrl: 'https://images.unsplash.com/photo-1627123424574-724758594e93?w=800',
    specs: 'Matte Aluminum · Scratch Resistant · Heavy-Duty Split Ring',
  },
  {
    brand: 'Boldfit',
    item: 'Cotton Wrist Sweatband',
    variant: '₹1 Flash Steal',
    category: 'Sports',
    originalPrice: 149,
    imageUrl: 'https://images.unsplash.com/photo-1583454110551-21f2fa2afe61?w=800',
    specs: 'High-Absorbency Terry · Stretch Knit · Washable',
  },
  {
    brand: 'Minimalist',
    item: 'SPF 30 Lip Balm Mini',
    variant: '4g ₹1 Trial',
    category: 'Beauty',
    originalPrice: 179,
    imageUrl: '/src/assets/images/product_skincare_set_1798093165144.jpg',
    specs: 'Ceramide + Vitamin E · Zero White Cast · Fragrance Free',
  },
  {
    brand: 'Milton',
    item: 'Silicone Bottle Bumper',
    variant: '₹1 Flash Steal',
    category: 'Home',
    originalPrice: 129,
    imageUrl: '/src/assets/images/product_steel_bottle_1798094397923.jpg',
    specs: 'Anti-Slip Base Boot · Fits 750ml–1L Bottles · BPA Free',
  },
  {
    brand: 'Nivia',
    item: 'Pro Coach Sports Whistle',
    variant: '₹1 Flash Deal',
    category: 'Sports',
    originalPrice: 149,
    imageUrl: 'https://images.unsplash.com/photo-1575361204480-aadea25e6e68?w=800',
    specs: 'Pealess Loud Tone · Breakaway Lanyard · Match Ready',
  },
  {
    brand: 'Skillmatics',
    item: 'Pocket Brain Teaser Deck',
    variant: '₹1 Flash Steal',
    category: 'Toys',
    originalPrice: 149,
    imageUrl: 'https://images.unsplash.com/photo-1610890716171-6b1bb98ffd09?w=800',
    specs: '30 Logic Cards · Ages 6+ · Travel-Ready Box',
  },
];

const UNDER_200_PRICES = [49, 69, 79, 89, 99, 119, 129, 149, 169, 179, 199];

const UNDER_200_ITEMS: Record<string, string[]> = {
  Electronics: ['Braided USB-C Cable', 'OTG Type-C Adapter', 'Earphone Carry Case', 'Mini USB Reading Light'],
  Fashion: ['Cotton Ankle Socks 3-Pack', 'Crew Neck Basic Tee', 'Handkerchief Cotton Set', 'Elastic Woven Belt'],
  Home: ['Steel Tea Strainer', 'Microfiber Kitchen Towel', 'Magnetic Fridge Clip Set', 'Measuring Spoon Set'],
  Books: ['Daily Stoic Pocket Notes', 'Mental Models Cheatbook', 'English Vocab Booster', 'Startup Checklist Zine'],
  Accessories: ['Slim Card Sleeve', 'Laptop Webcam Privacy Cover', 'Velcro Cable Ties 10pk', 'Drawstring Gym Pouch'],
  Beauty: ['Aloe Vera Travel Gel', 'Charcoal Face Wash Mini', 'SPF Lip Care Balm', 'Sheet Mask Hydrating'],
  Sports: ['Skipping Jump Rope Lite', 'Gym Chalk Grip Block', 'Hand Grip Exerciser', 'Sports Water Bottle Cap'],
  Toys: ['Classic 3x3 Puzzle Cube', 'Mini Wooden Yo-Yo', 'Uno-Style Card Deck', 'Origami Craft Pack'],
  Grocery: ['Roasted Almond Pack 75g', 'Crunchy Peanut Butter Sachet', 'Green Tea 10-Bag Pack', 'Organic Chia Seeds 100g'],
};

let cachedGenerated: GeneratedProductRecord[] | null = null;

export function generateExtraCatalogProducts(
  existingCount: number,
  targetTotal = TARGET_CATALOG_SIZE,
): GeneratedProductRecord[] {
  if (cachedGenerated && existingCount + cachedGenerated.length >= targetTotal) {
    return cachedGenerated;
  }

  const needed = Math.max(0, targetTotal - existingCount);
  const rand = mulberry32(20261225);
  const baseTime = Date.now() - 1000 * 60 * 60 * 24 * 60;
  const result: GeneratedProductRecord[] = new Array(needed);

  for (let i = 0; i < needed; i++) {
    const id = existingCount + i + 1;

    // 1. First 10 items: ₹1 Flash Deal Steals
    if (i < FLASH_ONE_RUPEE_ITEMS.length) {
      const f = FLASH_ONE_RUPEE_ITEMS[i];
      const name = `${f.brand} ${f.item} (${f.variant})`;
      const slug = `${f.brand}-${f.item}-${id}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      result[i] = {
        id,
        slug,
        name,
        description: `Limited Kartx ₹1 Flash Steal! ${f.brand} ${f.item} for just ₹1 (MRP ₹${f.originalPrice}). Add with any order or grab solo with fast India-wide delivery.`,
        price: 1,
        originalPrice: f.originalPrice,
        imageUrl: f.imageUrl,
        stock: 45 + i * 5,
        category: f.category,
        specs: f.specs,
        rating: Number((4.5 + (i % 5) * 0.1).toFixed(1)),
        reviewCount: 320 + i * 47,
        isFeatured: true,
        createdAt: new Date(baseTime + i * 3_600_000),
      };
      continue;
    }

    const bp = BLUEPRINTS[i % BLUEPRINTS.length];
    const brand = bp.brands[Math.floor(rand() * bp.brands.length)];
    const imageUrl = bp.images[Math.floor(rand() * bp.images.length)];
    const spec = bp.specs[Math.floor(rand() * bp.specs.length)];

    // 2. Next 65 items (i = 10..74): Everyday Under-₹200 Steals (₹49 to ₹199)
    const isUnder200Tier = i >= FLASH_ONE_RUPEE_ITEMS.length && i < FLASH_ONE_RUPEE_ITEMS.length + 65;
    const budgetPool = UNDER_200_ITEMS[bp.category] ?? bp.items;
    const item = isUnder200Tier
      ? budgetPool[Math.floor(rand() * budgetPool.length)]
      : bp.items[Math.floor(rand() * bp.items.length)];
    const variant = isUnder200Tier
      ? ['Saver Pack', 'Mini Edition', 'Value Deal', 'Compact'][Math.floor(rand() * 4)]
      : bp.variants[Math.floor(rand() * bp.variants.length)];

    const [minP, maxP] = bp.priceRange;
    const rawPrice = minP + Math.floor(rand() * (maxP - minP));
    const price = isUnder200Tier
      ? UNDER_200_PRICES[Math.floor(rand() * UNDER_200_PRICES.length)]
      : Math.max(249, Math.floor(rawPrice / 50) * 50 + (rand() > 0.5 ? 49 : -1));
    const discountPct = isUnder200Tier ? 0.25 + rand() * 0.45 : 0.15 + rand() * 0.42;
    const originalPrice = isUnder200Tier
      ? Math.max(price + 50, Math.round((price / (1 - discountPct)) / 10) * 10 - 1)
      : Math.max(price + 100, Math.round((price / (1 - discountPct)) / 10) * 10 - 1);

    const stock = isUnder200Tier
      ? 18 + Math.floor(rand() * 110)
      : rand() < 0.03
        ? 0
        : 5 + Math.floor(rand() * 140);
    const rating = Number((3.8 + rand() * 1.2).toFixed(1));
    const reviewCount = 12 + Math.floor(rand() * 980);
    const modelCode = `${id}`;
    const name = `${brand} ${item} ${variant} (#${modelCode})`;
    const slug = `${brand}-${item}-${variant}-${id}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    result[i] = {
      id,
      slug,
      name,
      description: isUnder200Tier
        ? `Everyday Saver Under ₹200: ${brand} ${item} (${variant}). Genuine quality check, instant GST invoice, and fast branch-routed delivery.`
        : `${brand} ${item} (${variant}) built for everyday reliability and value across India. Includes Kartx quality check, 14-day easy returns, and fast branch-routed delivery.`,
      price,
      originalPrice,
      imageUrl,
      stock,
      category: bp.category,
      specs: spec,
      rating: Math.min(5, rating),
      reviewCount,
      isFeatured: false,
      createdAt: new Date(baseTime + (i % 1000) * 3_600_000),
    };
  }

  cachedGenerated = result;
  return result;
}
