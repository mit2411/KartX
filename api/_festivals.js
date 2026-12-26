// Shared Automatic Indian Festival Sales Calendar & Daily Notification Generator

const FESTIVALS = [
  {
    id: 'newyear',
    name: 'New Year Mega Sale',
    badge: 'NEW YEAR AUTO-SALE',
    code: 'NEWYEAR25',
    discountPercent: 25,
    maxDiscount: 1500,
    minOrder: 999,
    startMonth: 1,
    startDay: 1,
    endMonth: 1,
    endDay: 5,
    gradient: 'from-[#0F172A] via-[#1E3A8A] to-[#0EA5E9]',
    tagline: 'Fresh year, fresh deals — flat 25% off across electronics, fashion & home!',
  },
  {
    id: 'uttarayan',
    name: 'Uttarayan & Makar Sankranti Sale',
    badge: 'FESTIVAL LIVE',
    code: 'UTTARAYAN15',
    discountPercent: 15,
    maxDiscount: 900,
    minOrder: 499,
    startMonth: 1,
    startDay: 11,
    endMonth: 1,
    endDay: 16,
    gradient: 'from-[#C2410C] via-[#F97316] to-[#F59E0B]',
    tagline: 'Celebrate Sankranti with soaring savings & fast delivery across India!',
  },
  {
    id: 'republic',
    name: 'Republic Day Freedom Sale',
    badge: 'NATIONAL SALE',
    code: 'REPUBLIC20',
    discountPercent: 20,
    maxDiscount: 1200,
    minOrder: 799,
    startMonth: 1,
    startDay: 22,
    endMonth: 1,
    endDay: 28,
    gradient: 'from-[#EA580C] via-[#1E3A8A] to-[#15803D]',
    tagline: 'Extra 20% off sitewide on India’s favorite gadgets, wearables & fashion.',
  },
  {
    id: 'holi',
    name: 'Holi Color Fest Sale',
    badge: 'HOLI SPECIAL',
    code: 'HOLI20',
    discountPercent: 20,
    maxDiscount: 1200,
    minOrder: 699,
    startMonth: 3,
    startDay: 10,
    endMonth: 3,
    endDay: 17,
    gradient: 'from-[#BE185D] via-[#7C3AED] to-[#F59E0B]',
    tagline: 'Splash into bright discounts on beauty, fashion, audio & gifts!',
  },
  {
    id: 'summer',
    name: 'Summer Cool Deals Fest',
    badge: 'SEASON SALE',
    code: 'SUMMER15',
    discountPercent: 15,
    maxDiscount: 1000,
    minOrder: 599,
    startMonth: 5,
    startDay: 1,
    endMonth: 5,
    endDay: 7,
    gradient: 'from-[#0369A1] via-[#0EA5E9] to-[#10B981]',
    tagline: 'Beat the heat with 15% off home appliances, apparel & daily essentials.',
  },
  {
    id: 'independence',
    name: 'Independence Day Mega Sale',
    badge: 'FREEDOM DEALS',
    code: 'INDEPENDENCE20',
    discountPercent: 20,
    maxDiscount: 1500,
    minOrder: 799,
    startMonth: 8,
    startDay: 12,
    endMonth: 8,
    endDay: 18,
    gradient: 'from-[#EA580C] via-[#1E3A8A] to-[#16A34A]',
    tagline: 'Celebrate freedom with flat 20% savings & free express delivery.',
  },
  {
    id: 'rakhi',
    name: 'Raksha Bandhan Gift Sale',
    badge: 'GIFTING FEST',
    code: 'RAKHI15',
    discountPercent: 15,
    maxDiscount: 900,
    minOrder: 499,
    startMonth: 8,
    startDay: 24,
    endMonth: 8,
    endDay: 30,
    gradient: 'from-[#9D174D] via-[#DB2777] to-[#F97316]',
    tagline: 'Curated gifts, watches & hampers with complimentary gift wrap savings.',
  },
  {
    id: 'navratri',
    name: 'Navratri & Dussehra Grand Sale',
    badge: 'FESTIVE LIVE',
    code: 'NAVRATRI20',
    discountPercent: 20,
    maxDiscount: 1400,
    minOrder: 699,
    startMonth: 10,
    startDay: 1,
    endMonth: 10,
    endDay: 12,
    gradient: 'from-[#9A3412] via-[#DC2626] to-[#F59E0B]',
    tagline: 'Festive ethnic fashion, audio & lighting at 20% extra off!',
  },
  {
    id: 'diwali',
    name: 'Diwali Dhamaka Mega Sale',
    badge: 'DIWALI MEGA SALE',
    code: 'DIWALI25',
    discountPercent: 25,
    maxDiscount: 2000,
    minOrder: 799,
    startMonth: 10,
    startDay: 25,
    endMonth: 11,
    endDay: 5,
    gradient: 'from-[#7C2D12] via-[#D97706] to-[#B91C1C]',
    tagline: 'Our biggest sale of the year — up to ₹2,000 extra festival discount!',
  },
  {
    id: 'christmas',
    name: 'Christmas Joy Sale',
    badge: 'HOLIDAY SALE',
    code: 'XMAS25',
    discountPercent: 25,
    maxDiscount: 1500,
    minOrder: 799,
    startMonth: 12,
    startDay: 20,
    endMonth: 12,
    endDay: 25,
    gradient: 'from-[#991B1B] via-[#14532D] to-[#0F172A]',
    tagline: 'Merry savings across gifts, gadgets, winter wear & accessories.',
  },
  {
    id: 'yearend',
    name: 'Year-End Grand Finale Sale',
    badge: 'YEAR-END LIVE',
    code: 'NEWYEAR25',
    discountPercent: 25,
    maxDiscount: 1500,
    minOrder: 799,
    startMonth: 12,
    startDay: 26,
    endMonth: 12,
    endDay: 31,
    gradient: 'from-[#1E1B4B] via-[#1E3A8A] to-[#F97316]',
    tagline: 'Closing the year strong — automatic 25% off sitewide until Dec 31 midnight!',
  },
];

function buildYearRange(year, f) {
  const start = new Date(year, f.startMonth - 1, f.startDay, 0, 0, 0, 0);
  const end = new Date(year, f.endMonth - 1, f.endDay, 23, 59, 59, 999);
  return { start, end };
}

export function getActiveFestivalSale(now = new Date()) {
  const year = now.getFullYear();
  for (const f of FESTIVALS) {
    const { start, end } = buildYearRange(year, f);
    if (now >= start && now <= end) {
      return {
        ...f,
        isFestival: true,
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
      };
    }
  }

  // Automatic Weekend Flash Sale (Saturday & Sunday)
  const day = now.getDay();
  if (day === 0 || day === 6) {
    const start = new Date(now);
    if (day === 0) start.setDate(now.getDate() - 1);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(start.getDate() + 1);
    end.setHours(23, 59, 59, 999);
    return {
      id: 'weekend-flash',
      name: 'Weekend Flash Sale',
      badge: 'WEEKEND AUTO-SALE',
      code: 'WEEKEND10',
      discountPercent: 10,
      maxDiscount: 600,
      minOrder: 399,
      gradient: 'from-[#1E3A8A] via-[#2563EB] to-[#0EA5E9]',
      tagline: 'Extra 10% weekend discount automatically active until Sunday midnight!',
      isFestival: false,
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
    };
  }

  return null;
}

export function getUpcomingFestivals(now = new Date(), limit = 4) {
  const year = now.getFullYear();
  const candidates = [];
  for (const y of [year, year + 1]) {
    for (const f of FESTIVALS) {
      const { start, end } = buildYearRange(y, f);
      if (start > now) {
        const daysAway = Math.ceil((start.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        candidates.push({
          id: `${f.id}-${y}`,
          name: f.name,
          code: f.code,
          discountPercent: f.discountPercent,
          startsAt: start.toISOString(),
          endsAt: end.toISOString(),
          daysAway,
        });
      }
    }
  }
  return candidates
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
    .slice(0, limit);
}

export const AUTO_VALID_COUPONS = [
  ...FESTIVALS.map((f) => ({
    code: f.code,
    discountPercent: f.discountPercent,
    maxDiscount: f.maxDiscount,
    minOrder: f.minOrder,
    description: `${f.name} · ${f.discountPercent}% off above ₹${f.minOrder}`,
    active: true,
  })),
  {
    code: 'WEEKEND10',
    discountPercent: 10,
    maxDiscount: 600,
    minOrder: 399,
    description: 'Weekend Flash Sale · 10% off above ₹399',
    active: true,
  },
  {
    code: 'SPIN5',
    discountPercent: 5,
    maxDiscount: 400,
    minOrder: 199,
    description: 'Lucky Spin Reward · 5% off above ₹199',
    active: true,
  },
  {
    code: 'SPIN15',
    discountPercent: 15,
    maxDiscount: 750,
    minOrder: 499,
    description: 'Lucky Spin Jackpot · 15% off above ₹499',
    active: true,
  },
];

export function buildDailyNotification(now = new Date(), { cartCount = 0, name = '' } = {}) {
  const active = getActiveFestivalSale(now);
  const greeting = name ? `Hi ${name.split(' ')[0]}, ` : '';

  if (cartCount > 0) {
    return {
      title: active ? `${active.name} · Complete Your Bag!` : 'Items Waiting in Your Kartx Bag',
      message: active
        ? `${greeting}you have ${cartCount} item(s) waiting. Use code ${active.code} for ${active.discountPercent}% extra off before the sale ends!`
        : `${greeting}${cartCount} item(s) in your bag are selling fast. Checkout now with code KARTX10 for extra savings!`,
      type: 'promo',
    };
  }

  if (active) {
    return {
      title: `${active.name} is LIVE — ${active.discountPercent}% OFF`,
      message: `${greeting}${active.tagline} Apply code ${active.code} at checkout (max ₹${active.maxDiscount} off).`,
      type: 'promo',
    };
  }

  const dayOfYear = Math.floor(
    (now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / (1000 * 60 * 60 * 24),
  );
  const dailyPool = [
    {
      title: "Today's Flash Picks · Under ₹200",
      message: `${greeting}new budget deals & ₹1 flash drops are live today on Kartx. Spin the Lucky Wheel for a bonus coupon!`,
      type: 'promo',
    },
    {
      title: 'Top-Rated Electronics Drop Today',
      message: `${greeting}fresh headphones, smartwatches & desk upgrades are in stock. Save 10% with code KARTX10.`,
      type: 'promo',
    },
    {
      title: 'Earn Extra Margin on Reseller Hub',
      message: `${greeting}create your own Seller Shop or resell any product link from the internet and earn instant profit.`,
      type: 'info',
    },
    {
      title: 'Daily Lucky Spin Reward Ready!',
      message: `${greeting}your free daily Lucky Spin is unlocked on the Kartx homepage — win up to 20% off today!`,
      type: 'promo',
    },
  ];
  return dailyPool[dayOfYear % dailyPool.length];
}
