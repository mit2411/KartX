export interface FestivalSale {
  id: string;
  name: string;
  badge: string;
  code: string;
  discountPercent: number;
  maxDiscount: number;
  minOrder: number;
  gradient: string;
  tagline: string;
  isFestival: boolean;
  startsAt: string;
  endsAt: string;
}

export interface UpcomingFestival {
  id: string;
  name: string;
  code: string;
  discountPercent: number;
  startsAt: string;
  endsAt: string;
  daysAway: number;
}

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
    tagline: 'Extra 20% off sitewide on gadgets, wearables & fashion.',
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
    tagline: 'Beat the heat with 15% off home appliances, apparel & essentials.',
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
    tagline: 'Curated gifts, watches & hampers with festive savings.',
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
    tagline: 'Biggest sale of the year — up to ₹2,000 extra festival discount!',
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
    tagline: 'Automatic 25% off sitewide until December 31 midnight!',
  },
];

export function getActiveFestivalSale(now = new Date()): FestivalSale | null {
  const year = now.getFullYear();
  for (const f of FESTIVALS) {
    const start = new Date(year, f.startMonth - 1, f.startDay, 0, 0, 0, 0);
    const end = new Date(year, f.endMonth - 1, f.endDay, 23, 59, 59, 999);
    if (now >= start && now <= end) {
      return {
        id: f.id,
        name: f.name,
        badge: f.badge,
        code: f.code,
        discountPercent: f.discountPercent,
        maxDiscount: f.maxDiscount,
        minOrder: f.minOrder,
        gradient: f.gradient,
        tagline: f.tagline,
        isFestival: true,
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
      };
    }
  }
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
      tagline: 'Extra 10% weekend discount active until Sunday midnight!',
      isFestival: false,
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
    };
  }
  return null;
}

export function getUpcomingFestivals(now = new Date(), limit = 4): UpcomingFestival[] {
  const year = now.getFullYear();
  const out: UpcomingFestival[] = [];
  for (const y of [year, year + 1]) {
    for (const f of FESTIVALS) {
      const start = new Date(y, f.startMonth - 1, f.startDay, 0, 0, 0, 0);
      const end = new Date(y, f.endMonth - 1, f.endDay, 23, 59, 59, 999);
      if (start > now) {
        const daysAway = Math.ceil((start.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        out.push({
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
  return out
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
    .slice(0, limit);
}

export function formatCountdownParts(targetIso: string, nowMs = Date.now()) {
  const diff = Math.max(0, new Date(targetIso).getTime() - nowMs);
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    expired: diff === 0,
    days,
    hours: pad(hours),
    minutes: pad(minutes),
    seconds: pad(seconds),
  };
}
