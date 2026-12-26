import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  ImagePlus,
  IndianRupee,
  Link2,
  Loader2,
  MapPin,
  MessageCircle,
  PackagePlus,
  Plus,
  Search,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Store,
  Trash2,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { ProductMedia } from '../components/ProductMedia.tsx';
import { useApp } from '../lib/context.tsx';
import { authFetch } from '../lib/firebase.ts';
import { formatMoney } from '../lib/format.ts';
import type { Product } from '../types.ts';

interface ResellShop {
  handle: string;
  shopName: string;
  tagline: string;
  city: string;
  whatsapp: string;
  logoUrl: string;
  bannerColor: string;
  productCount: number;
  totalOrders: number;
  createdAt?: string;
  updatedAt?: string;
}

interface ResellListing {
  id: number | string;
  productId: number | string;
  productName: string;
  productImage: string;
  category: string;
  basePrice: number;
  resellPrice: number;
  profitPerUnit: number;
  soldCount: number;
  totalEarned: number;
  note: string;
  description?: string;
  stock?: number;
  sellerName: string;
  sellerHandle?: string;
  shopName?: string;
  shopCity?: string;
  shopWhatsapp?: string;
  shopLogo?: string;
  shopBanner?: string;
  resellCode: string;
  isPublished: boolean;
  isCustom?: boolean;
  isExternal?: boolean;
  sourceUrl?: string;
  sourceDomain?: string;
  isOwner: boolean;
  createdAt: string;
}

const SELLER_CATEGORIES = [
  'Electronics',
  'Fashion',
  'Home',
  'Accessories',
  'Beauty',
  'Sports',
  'Books',
  'Toys',
  'Grocery',
] as const;

const BANNER_THEMES: Array<{ key: string; label: string; className: string; swatch: string }> = [
  { key: 'navy', label: 'Royal Navy', className: 'from-[#1E3A8A] to-[#0EA5E9]', swatch: 'bg-[#1E3A8A]' },
  { key: 'orange', label: 'Sunset', className: 'from-[#EA580C] to-[#F59E0B]', swatch: 'bg-[#F97316]' },
  { key: 'emerald', label: 'Emerald', className: 'from-[#065F46] to-[#10B981]', swatch: 'bg-[#16A34A]' },
  { key: 'violet', label: 'Indigo', className: 'from-[#4C1D95] to-[#7C3AED]', swatch: 'bg-[#6D28D9]' },
  { key: 'slate', label: 'Graphite', className: 'from-[#0F172A] to-[#475569]', swatch: 'bg-[#334155]' },
];

function getBannerClass(color?: string) {
  return BANNER_THEMES.find((t) => t.key === color)?.className ?? BANNER_THEMES[0].className;
}

function safeExternalHref(raw?: string): string | null {
  const val = String(raw || '').trim();
  if (!val) return null;
  try {
    const u = new URL(val);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    return null;
  } catch {
    return null;
  }
}

function safeWhatsAppHref(phone?: string, message?: string): string {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  const text = encodeURIComponent(message || '');
  return digits.length >= 10 ? `https://wa.me/${digits}?text=${text}` : `https://wa.me/?text=${text}`;
}

function shopInitials(name?: string) {
  const parts = String(name || 'KS').trim().split(/\s+/);
  return ((parts[0]?.[0] ?? 'K') + (parts[1]?.[0] ?? parts[0]?.[1] ?? 'S')).toUpperCase();
}

const DEFAULT_CUSTOM_IMAGE =
  'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80';

function compressImageToDataUrl(file: File, maxDim = 800): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

type ResellTab = 'marketplace' | 'shops' | 'publish' | 'mystore';
type PublishMode = 'catalog' | 'custom' | 'internet';
type SourceFilter = 'all' | 'catalog' | 'custom' | 'internet';

function getStorageKey(uid: string | undefined) {
  return uid ? `kartx-resell-listings:${uid}` : 'kartx-resell-listings:guest';
}

function getShopStorageKey(uid: string | undefined) {
  return uid ? `kartx-resell-shop:${uid}` : 'kartx-resell-shop:guest';
}

function loadLocalListings(uid: string | undefined): ResellListing[] {
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalListings(uid: string | undefined, items: ResellListing[]) {
  try {
    window.localStorage.setItem(getStorageKey(uid), JSON.stringify(items));
  } catch {
    // ignore storage quota limits
  }
}

function loadLocalShop(uid: string | undefined): ResellShop | null {
  try {
    const raw = window.localStorage.getItem(getShopStorageKey(uid));
    return raw ? (JSON.parse(raw) as ResellShop) : null;
  } catch {
    return null;
  }
}

function saveLocalShop(uid: string | undefined, shop: ResellShop | null) {
  try {
    if (shop) window.localStorage.setItem(getShopStorageKey(uid), JSON.stringify(shop));
  } catch {
    // ignore storage quota limits
  }
}

export function ResellPage() {
  const {
    firebaseUser,
    profile,
    searchParams,
    currency,
    navigate,
    addToCart,
    showToast,
    totalProductsCount,
  } = useApp();

  const initialProductId = Number(searchParams.get('product') || 0) || null;
  const activeShopHandleParam = (searchParams.get('shop') || '').trim().toLowerCase().replace(/^@+/, '');
  const uid = firebaseUser?.uid;

  const [activeTab, setActiveTab] = useState<ResellTab>(initialProductId ? 'publish' : 'marketplace');
  const [myListings, setMyListings] = useState<ResellListing[]>(() => loadLocalListings(uid));
  const [myShop, setMyShop] = useState<ResellShop | null>(() => loadLocalShop(uid));
  const [marketplaceListings, setMarketplaceListings] = useState<ResellListing[]>([]);
  const [marketplaceLoading, setMarketplaceLoading] = useState(false);
  const [shops, setShops] = useState<ResellShop[]>([]);
  const [shopsLoading, setShopsLoading] = useState(false);
  const [activeStorefront, setActiveStorefront] = useState<{ shop: ResellShop; listings: ResellListing[] } | null>(null);
  const [storefrontLoading, setStorefrontLoading] = useState(false);
  const [storefrontError, setStorefrontError] = useState<string | null>(null);

  const [marketSearch, setMarketSearch] = useState('');
  const [marketCategory, setMarketCategory] = useState('All');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');

  // Shop account editor state
  const [shopNameInput, setShopNameInput] = useState('');
  const [shopHandleInput, setShopHandleInput] = useState('');
  const [shopTaglineInput, setShopTaglineInput] = useState('');
  const [shopCityInput, setShopCityInput] = useState('');
  const [shopWhatsappInput, setShopWhatsappInput] = useState('');
  const [shopLogoInput, setShopLogoInput] = useState('');
  const [shopBannerInput, setShopBannerInput] = useState('navy');
  const [savingShop, setSavingShop] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Publish state (catalog / custom / internet)
  const [searchText, setSearchText] = useState('');
  const [catalogResults, setCatalogResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [publishMode, setPublishMode] = useState<PublishMode>('catalog');
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<string>('Accessories');
  const [customBasePrice, setCustomBasePrice] = useState<string>('300');
  const [customStock, setCustomStock] = useState<string>('25');
  const [customImageUrl, setCustomImageUrl] = useState<string>('');
  const [customDescription, setCustomDescription] = useState<string>('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Internet URL importer state
  const [internetUrlInput, setInternetUrlInput] = useState('');
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [fetchedSourceUrl, setFetchedSourceUrl] = useState('');
  const [fetchedSourceDomain, setFetchedSourceDomain] = useState('');
  const [urlFetchNotice, setUrlFetchNotice] = useState<{ type: 'ok' | 'warn'; text: string } | null>(null);

  const [marginPercent, setMarginPercent] = useState<number>(25);
  const [customPrice, setCustomPrice] = useState<string>('');
  const [monthlyUnits, setMonthlyUnits] = useState<number>(15);
  const [note, setNote] = useState('');
  const [publishNow, setPublishNow] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const syncShopForm = useCallback(
    (shop: ResellShop | null) => {
      const fallbackName =
        profile?.displayName?.trim() ||
        firebaseUser?.displayName?.trim() ||
        firebaseUser?.email?.split('@')[0] ||
        '';
      setShopNameInput(shop?.shopName || (fallbackName ? `${fallbackName}'s Shop` : ''));
      setShopHandleInput(shop?.handle || '');
      setShopTaglineInput(shop?.tagline || '');
      setShopCityInput(shop?.city || '');
      setShopWhatsappInput(shop?.whatsapp || '');
      setShopLogoInput(shop?.logoUrl || '');
      setShopBannerInput(shop?.bannerColor || 'navy');
    },
    [profile?.displayName, firebaseUser?.displayName, firebaseUser?.email],
  );

  const loadMarketplace = useCallback(async () => {
    setMarketplaceLoading(true);
    try {
      const qs = new URLSearchParams();
      if (marketSearch.trim()) qs.set('search', marketSearch.trim());
      if (marketCategory !== 'All') qs.set('category', marketCategory);
      const url = `/api/resell/marketplace${qs.toString() ? `?${qs.toString()}` : ''}`;
      const res = firebaseUser ? await authFetch(url) : await fetch(url);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.listings)) {
          setMarketplaceListings(data.listings);
        }
      }
    } catch {
      // keep existing state
    } finally {
      setMarketplaceLoading(false);
    }
  }, [firebaseUser, marketSearch, marketCategory]);

  const loadShops = useCallback(async () => {
    setShopsLoading(true);
    try {
      const res = await fetch('/api/resell/shops');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.shops)) {
          setShops(data.shops);
        }
      }
    } catch {
      // keep existing state
    } finally {
      setShopsLoading(false);
    }
  }, []);

  const loadMyShop = useCallback(async () => {
    if (!firebaseUser) {
      setMyShop(null);
      return;
    }
    try {
      const res = await authFetch('/api/resell/shop');
      if (res.ok) {
        const data = await res.json();
        const shop = (data.shop ?? null) as ResellShop | null;
        if (shop) {
          setMyShop(shop);
          saveLocalShop(firebaseUser.uid, shop);
          syncShopForm(shop);
          return;
        }
      }
    } catch {
      // fallback to local cache
    }
    const cached = loadLocalShop(firebaseUser.uid);
    setMyShop(cached);
    syncShopForm(cached);
  }, [firebaseUser, syncShopForm]);

  const loadMyListings = useCallback(async () => {
    if (!firebaseUser) {
      setMyListings([]);
      return;
    }
    try {
      const res = await authFetch('/api/resell/listings');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.listings)) {
          setMyListings(data.listings);
          saveLocalListings(firebaseUser.uid, data.listings);
          return;
        }
      }
    } catch {
      // fallback to account-scoped cache
    }
    setMyListings(loadLocalListings(firebaseUser.uid));
  }, [firebaseUser]);

  // Load dedicated storefront when ?shop=<handle> is present
  useEffect(() => {
    if (!activeShopHandleParam) {
      setActiveStorefront(null);
      setStorefrontError(null);
      return;
    }
    let cancelled = false;
    setStorefrontLoading(true);
    setStorefrontError(null);
    fetch(`/api/resell/shops/${encodeURIComponent(activeShopHandleParam)}`)
      .then(async (r) => {
        if (!r.ok) {
          // Fallback: filter live marketplace listings by handle
          const mRes = await fetch(`/api/resell/marketplace?shop=${encodeURIComponent(activeShopHandleParam)}`);
          if (mRes.ok) {
            const mData = await mRes.json();
            const list = (mData.listings ?? []) as ResellListing[];
            if (list.length > 0 && !cancelled) {
              const first = list[0];
              setActiveStorefront({
                shop: {
                  handle: first.sellerHandle || activeShopHandleParam,
                  shopName: first.shopName || first.sellerName,
                  tagline: 'Verified seller storefront on Kartx Reseller Hub.',
                  city: first.shopCity || '',
                  whatsapp: first.shopWhatsapp || '',
                  logoUrl: first.shopLogo || '',
                  bannerColor: first.shopBanner || 'navy',
                  productCount: list.length,
                  totalOrders: list.reduce((a, b) => a + b.soldCount, 0),
                },
                listings: list,
              });
              return;
            }
          }
          if (!cancelled) {
            setActiveStorefront(null);
            setStorefrontError(`No seller shop found for @${activeShopHandleParam}.`);
          }
          return;
        }
        const data = await r.json();
        if (!cancelled && data.shop) {
          setActiveStorefront({
            shop: data.shop as ResellShop,
            listings: Array.isArray(data.listings) ? data.listings : [],
          });
        }
      })
      .catch(() => {
        if (!cancelled) setStorefrontError('Could not load this seller storefront right now.');
      })
      .finally(() => {
        if (!cancelled) setStorefrontLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeShopHandleParam]);

  // Reload account-specific store & shop profile cleanly on auth change
  useEffect(() => {
    setMyListings(uid ? loadLocalListings(uid) : []);
    setMyShop(uid ? loadLocalShop(uid) : null);
    void loadMyListings();
    void loadMyShop();
    void loadMarketplace();
    void loadShops();
  }, [uid, loadMyListings, loadMyShop, loadMarketplace, loadShops]);

  // Debounced marketplace search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadMarketplace();
    }, 220);
    return () => window.clearTimeout(timer);
  }, [marketSearch, marketCategory, loadMarketplace]);

  // Search across the entire catalog
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const qs = new URLSearchParams({ limit: '12', sort: 'rating' });
        if (searchText.trim()) qs.set('search', searchText.trim());
        const res = await fetch(`/api/products?${qs.toString()}`);
        if (res.ok && !cancelled) {
          const data = await res.json();
          setCatalogResults(data.products ?? []);
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchText]);

  // Preselect product from query string (?product=123)
  useEffect(() => {
    if (!initialProductId) return;
    setActiveTab('publish');
    setPublishMode('catalog');
    fetch(`/api/products/${initialProductId}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.product) {
          setSelectedProduct(d.product);
          setCustomPrice(String(Math.round(d.product.price * 1.25)));
          setMarginPercent(25);
        }
      })
      .catch(() => {});
  }, [initialProductId]);

  const selectProduct = (p: Product) => {
    setSelectedProduct(p);
    setMarginPercent(25);
    setCustomPrice(String(Math.round(p.price * 1.25)));
    setNote('');
    setPublishNow(true);
  };

  const isExternalOrCustom = publishMode === 'custom' || publishMode === 'internet';

  const effectiveBase = isExternalOrCustom
    ? Math.max(1, Math.round(Number(customBasePrice) || 0))
    : selectedProduct?.price ?? 0;

  const resellPriceNum = isExternalOrCustom
    ? Math.max(effectiveBase, Math.round(Number(customPrice) || effectiveBase))
    : selectedProduct
      ? Math.max(selectedProduct.price, Math.round(Number(customPrice) || selectedProduct.price))
      : 0;
  const profitPerUnit = effectiveBase > 0 ? Math.max(0, resellPriceNum - effectiveBase) : 0;
  const estMonthlyProfit = profitPerUnit * monthlyUnits;

  const handleCustomPhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a JPG, PNG, or WebP image.', 'error');
      return;
    }
    setUploadingPhoto(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setCustomImageUrl(dataUrl);
      showToast('Product photo attached!', 'success');
    } catch {
      showToast('Unable to process that photo. Try a smaller image.', 'error');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a JPG, PNG, or WebP logo.', 'error');
      return;
    }
    setUploadingLogo(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 360);
      setShopLogoInput(dataUrl);
      showToast('Shop logo attached!', 'success');
    } catch {
      showToast('Unable to process that logo image.', 'error');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleFetchInternetProduct = async () => {
    const raw = internetUrlInput.trim();
    if (!raw) {
      showToast('Paste a product link first.', 'error');
      return;
    }
    if (!firebaseUser) {
      showToast('Please sign in first to import products from the internet.', 'info');
      navigate('/login');
      return;
    }
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    setFetchingUrl(true);
    setUrlFetchNotice(null);
    try {
      const res = await authFetch('/api/resell/import-url', {
        method: 'POST',
        body: JSON.stringify({ url: normalized }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = payload.error || 'Could not read details from that link.';
        setUrlFetchNotice({ type: 'warn', text: msg });
        showToast(msg, 'error');
        return;
      }
      const meta = payload.meta || {};
      setFetchedSourceUrl(String(meta.sourceUrl || normalized));
      setFetchedSourceDomain(String(meta.sourceDomain || ''));
      if (meta.title) setCustomName(String(meta.title));
      if (meta.description) setCustomDescription(String(meta.description));
      if (meta.imageUrl) setCustomImageUrl(String(meta.imageUrl));
      if (typeof meta.price === 'number' && meta.price > 0) {
        setCustomBasePrice(String(Math.round(meta.price)));
        setCustomPrice(String(Math.round(meta.price * (1 + marginPercent / 100))));
      } else if (!customBasePrice || Number(customBasePrice) <= 0) {
        setCustomBasePrice('500');
        setCustomPrice(String(Math.round(500 * (1 + marginPercent / 100))));
      }
      setUrlFetchNotice({
        type: meta.blocked ? 'warn' : 'ok',
        text: String(meta.message || 'Product link attached. Review details & publish!'),
      });
      showToast(meta.blocked ? 'Link attached — enter details manually.' : 'Product details loaded!', meta.blocked ? 'info' : 'success');
    } catch {
      const msg = 'Network error while reading that product link. You can fill in the details manually.';
      setUrlFetchNotice({ type: 'warn', text: msg });
      setFetchedSourceUrl(normalized);
    } finally {
      setFetchingUrl(false);
    }
  };

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      showToast('Please sign in to create your Seller Shop Account.', 'info');
      navigate('/login');
      return;
    }
    if (shopNameInput.trim().length < 2) {
      showToast('Shop name must be at least 2 characters.', 'error');
      return;
    }
    setSavingShop(true);
    try {
      const res = await authFetch('/api/resell/shop', {
        method: 'PUT',
        body: JSON.stringify({
          shopName: shopNameInput.trim(),
          handle: shopHandleInput.trim() || undefined,
          tagline: shopTaglineInput.trim(),
          city: shopCityInput.trim(),
          whatsapp: shopWhatsappInput.trim(),
          logoUrl: shopLogoInput.trim(),
          bannerColor: shopBannerInput,
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(payload.error || 'Could not save your shop account.', 'error');
        return;
      }
      const savedShop = payload.shop as ResellShop;
      setMyShop(savedShop);
      saveLocalShop(firebaseUser.uid, savedShop);
      syncShopForm(savedShop);
      await Promise.all([loadShops(), loadMarketplace(), loadMyListings()]);
      showToast(`Shop "${savedShop.shopName}" (@${savedShop.handle}) is live!`, 'success');
    } catch {
      showToast('Network error while saving shop profile.', 'error');
    } finally {
      setSavingShop(false);
    }
  };

  const totals = useMemo(() => {
    return myListings.reduce(
      (acc, l) => {
        acc.sold += l.soldCount;
        acc.earned += l.totalEarned;
        return acc;
      },
      { sold: 0, earned: 0 },
    );
  }, [myListings]);

  const marketplaceCategories = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const item of marketplaceListings) set.add(item.category);
    return Array.from(set);
  }, [marketplaceListings]);

  const filteredMarketplace = useMemo(() => {
    if (sourceFilter === 'all') return marketplaceListings;
    if (sourceFilter === 'internet') return marketplaceListings.filter((i) => i.isExternal || Boolean(i.sourceUrl));
    if (sourceFilter === 'custom') return marketplaceListings.filter((i) => i.isCustom && !i.isExternal);
    return marketplaceListings.filter((i) => !i.isCustom && !i.isExternal && !i.sourceUrl);
  }, [marketplaceListings, sourceFilter]);

  const handleSaveListing = async () => {
    if (publishMode === 'catalog' && !selectedProduct) return;
    if (isExternalOrCustom && customName.trim().length < 2) {
      showToast('Please enter the product name.', 'error');
      return;
    }
    if (!firebaseUser) {
      showToast('Sign in to publish products under your Seller Shop Account.', 'info');
      navigate('/login');
      return;
    }
    setSaving(true);
    try {
      const sellerName =
        myShop?.shopName ||
        profile?.displayName?.trim() ||
        firebaseUser.displayName?.trim() ||
        firebaseUser.email?.split('@')[0] ||
        'Kartx Reseller';
      const sourceLink =
        publishMode === 'internet'
          ? safeExternalHref(fetchedSourceUrl || internetUrlInput) || ''
          : '';
      const payload =
        publishMode === 'catalog'
          ? {
              mode: 'catalog',
              productId: selectedProduct!.id,
              productName: selectedProduct!.name,
              productImage: selectedProduct!.imageUrl,
              category: selectedProduct!.category,
              basePrice: selectedProduct!.price,
              resellPrice: resellPriceNum,
              note: note.trim() || undefined,
              isPublished: publishNow,
              sellerName,
              shopName: myShop?.shopName || sellerName,
              sellerHandle: myShop?.handle,
            }
          : {
              mode: publishMode,
              productName: customName.trim(),
              productImage: customImageUrl.trim() || DEFAULT_CUSTOM_IMAGE,
              category: customCategory,
              description: customDescription.trim() || note.trim() || undefined,
              basePrice: Math.max(1, Math.round(Number(customBasePrice) || 100)),
              stock: Math.max(1, Math.min(500, Math.round(Number(customStock) || 25))),
              resellPrice: Math.max(1, resellPriceNum),
              note: note.trim() || undefined,
              isPublished: publishNow,
              sellerName,
              shopName: myShop?.shopName || sellerName,
              sellerHandle: myShop?.handle,
              sourceUrl: sourceLink || undefined,
            };

      const res = await authFetch('/api/resell/listings', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(err.error ?? 'Unable to publish listing right now.', 'error');
        return;
      }
      const data = await res.json();
      const saved = data.listing as ResellListing;
      setMyListings((prev) => {
        const next = [saved, ...prev.filter((x) => x.id !== saved.id)];
        saveLocalListings(firebaseUser.uid, next);
        return next;
      });
      if (isExternalOrCustom) {
        setCustomName('');
        setCustomDescription('');
        setCustomImageUrl('');
        setNote('');
        setInternetUrlInput('');
        setFetchedSourceUrl('');
        setFetchedSourceDomain('');
        setUrlFetchNotice(null);
      }
      await Promise.all([loadMarketplace(), loadShops(), loadMyShop()]);
      showToast(
        saved.isPublished
          ? `Published live in your shop! (${saved.resellCode})`
          : 'Saved as draft in My Shop.',
        'success',
      );
      setActiveTab(saved.isPublished ? 'marketplace' : 'mystore');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (listing: ResellListing) => {
    if (!firebaseUser) return;
    const nextPublished = !listing.isPublished;
    const res = await authFetch(`/api/resell/listings/${listing.id}/publish`, {
      method: 'PATCH',
      body: JSON.stringify({ isPublished: nextPublished }),
    });
    if (!res.ok) {
      showToast('Could not update publish status.', 'error');
      return;
    }
    const data = await res.json();
    const updated = data.listing as ResellListing;
    setMyListings((prev) => {
      const next = prev.map((x) => (x.id === listing.id ? updated : x));
      saveLocalListings(firebaseUser.uid, next);
      return next;
    });
    await Promise.all([loadMarketplace(), loadShops()]);
    showToast(
      nextPublished ? 'Listing published live to your shop!' : 'Listing moved to Draft (hidden from marketplace).',
      'info',
    );
  };

  const handleRecordSale = async (listing: ResellListing) => {
    if (!firebaseUser) return;
    const res = await authFetch(`/api/resell/listings/${listing.id}/sale`, {
      method: 'POST',
      body: JSON.stringify({ quantity: 1 }),
    });
    if (!res.ok) {
      showToast('Could not record sale.', 'error');
      return;
    }
    const data = await res.json();
    const updated = data.listing as ResellListing;
    setMyListings((prev) => {
      const next = prev.map((x) => (x.id === listing.id ? updated : x));
      saveLocalListings(firebaseUser.uid, next);
      return next;
    });
    await Promise.all([loadMarketplace(), loadShops()]);
    showToast(`Sale recorded! +₹${listing.profitPerUnit} profit added.`, 'success');
  };

  const handleBuyFromMarketplace = async (listing: ResellListing) => {
    try {
      let productToAdd: Product | null = null;
      const numericId = Number(listing.productId);
      if (Number.isInteger(numericId) && numericId > 0) {
        const prodRes = await fetch(`/api/products/${numericId}`).catch(() => null);
        if (prodRes && prodRes.ok) {
          const prodData = await prodRes.json().catch(() => ({}));
          if (prodData.product) {
            productToAdd = {
              ...(prodData.product as Product),
              price: listing.resellPrice,
            };
          }
        }
      }
      if (!productToAdd) {
        productToAdd = {
          id: Number.isInteger(numericId) && numericId > 0 ? numericId : Math.abs(Date.now() % 900000) + 100000,
          slug: `resell-${String(listing.resellCode || listing.id).toLowerCase()}`,
          name: listing.productName,
          description: listing.description || listing.note || `Sold by ${listing.sellerName} on Kartx Reseller Marketplace.`,
          price: listing.resellPrice,
          originalPrice: Math.round(listing.resellPrice * 1.2),
          imageUrl: listing.productImage || DEFAULT_CUSTOM_IMAGE,
          stock: listing.stock ?? 25,
          category: listing.category || 'Accessories',
          specs: `Seller Shop · ${listing.shopName || listing.sellerName}`,
          rating: 4.7,
          reviewCount: 0,
          isFeatured: false,
          createdAt: listing.createdAt,
        };
      }
      const added = await addToCart(productToAdd, 1);
      if (added) {
        await fetch(`/api/resell/marketplace/${listing.id}/order`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ quantity: 1 }),
        }).catch(() => {});
        await Promise.all([loadMarketplace(), loadShops()]);
        if (firebaseUser) await loadMyListings();
        showToast(`Added from ${listing.shopName || listing.sellerName}!`, 'success');
        navigate('/cart');
      }
    } catch {
      showToast('Unable to add product to bag right now.', 'error');
    }
  };

  const handleDelete = async (listing: ResellListing) => {
    if (!firebaseUser) return;
    const res = await authFetch(`/api/resell/listings/${listing.id}`, { method: 'DELETE' });
    if (!res.ok) {
      showToast('Could not remove listing.', 'error');
      return;
    }
    setMyListings((prev) => {
      const next = prev.filter((x) => x.id !== listing.id);
      saveLocalListings(firebaseUser.uid, next);
      return next;
    });
    await Promise.all([loadMarketplace(), loadShops()]);
    showToast('Listing removed.', 'info');
  };

  const getShareUrl = (listing: ResellListing) =>
    `${window.location.origin}/product/${listing.productId}?resell=${listing.resellPrice}&ref=${listing.resellCode}`;

  const getShopShareUrl = (handle: string) => `${window.location.origin}/resell?shop=${encodeURIComponent(handle)}`;

  const getShareText = (listing: ResellListing) =>
    `${listing.productName}\nPrice: ₹${listing.resellPrice.toLocaleString('en-IN')}\nShop: ${listing.shopName || listing.sellerName}${listing.sellerHandle ? ` (@${listing.sellerHandle})` : ''} · ${listing.resellCode}\n${listing.note ? `${listing.note}\n` : ''}Order now: ${getShareUrl(listing)}`;

  const copyText = (text: string, key: string, msg: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    showToast(msg, 'success');
    window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 2000);
  };

  const renderListingCard = (item: ResellListing, scope: string) => {
    const copyId = `${scope}-${item.id}`;
    const extHref = safeExternalHref(item.sourceUrl);
    const isInternet = item.isExternal || Boolean(extHref);
    const badgeLabel = isInternet
      ? item.sourceDomain
        ? `Web · ${item.sourceDomain}`
        : 'Internet Resell'
      : item.isCustom
        ? 'Own Product'
        : 'Kartx Catalog';

    return (
      <div key={item.id} className="kartx-card p-4 space-y-3 flex flex-col">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => navigate(`/product/${item.productId}?resell=${item.resellPrice}&ref=${item.resellCode}`)}
            className="w-20 h-20 rounded-xl overflow-hidden bg-slate-100 shrink-0 cursor-pointer"
          >
            <ProductMedia imageUrl={item.productImage} alt={item.productName} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              {item.sellerHandle ? (
                <button
                  type="button"
                  onClick={() => navigate(`/resell?shop=${encodeURIComponent(item.sellerHandle!)}`)}
                  className="text-[11px] font-bold text-[#1E3A8A] dark:text-[#38BDF8] hover:underline truncate inline-flex items-center gap-1 cursor-pointer"
                >
                  <Store className="w-3 h-3 shrink-0" />
                  <span className="truncate">{item.shopName || item.sellerName}</span>
                </button>
              ) : (
                <span className="text-[11px] font-semibold text-[#16A34A] truncate">
                  {item.shopName || item.sellerName}
                </span>
              )}
              <span className="text-[10px] font-mono text-gray-500 shrink-0">{item.resellCode}</span>
            </div>
            <p className="text-sm font-bold line-clamp-2 mt-0.5">{item.productName}</p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="font-mono text-base font-extrabold text-[#1E3A8A] dark:text-[#0EA5E9]">
                {formatMoney(item.resellPrice, currency)}
              </span>
              <span className="text-[11px] text-gray-500">
                {item.isOwner ? `Cost ₹${item.basePrice}` : item.category}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
          <span
            className={`px-2 py-0.5 rounded-full ${
              isInternet
                ? 'bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300 border border-violet-200 dark:border-violet-800'
                : item.isCustom
                  ? 'bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300 border border-orange-200 dark:border-orange-800'
                  : 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
            }`}
          >
            {badgeLabel}
          </span>
          {extHref && (
            <a
              href={extHref}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#1E3A8A] inline-flex items-center gap-1"
            >
              <ExternalLink className="w-2.5 h-2.5" />
              <span>Source</span>
            </a>
          )}
          {item.isOwner && (
            <span className="ml-auto text-[10px] font-bold text-[#16A34A]">
              +₹{item.profitPerUnit}/sale
            </span>
          )}
        </div>

        {item.note && (
          <p className="text-xs text-gray-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 rounded-lg">
            &ldquo;{item.note}&rdquo;
          </p>
        )}

        <div className="flex items-center justify-between text-[11px] text-gray-500">
          <span>{item.soldCount} order(s)</span>
          {item.shopCity && (
            <span className="inline-flex items-center gap-0.5">
              <MapPin className="w-3 h-3" />
              {item.shopCity}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 mt-auto">
          <button
            type="button"
            onClick={() => void handleBuyFromMarketplace(item)}
            className="py-2 px-3 rounded-lg text-xs font-bold bg-[#1E3A8A] text-white hover:bg-[#1E40AF] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>Add to Bag</span>
          </button>
          <button
            type="button"
            onClick={() => navigate(`/product/${item.productId}?resell=${item.resellPrice}&ref=${item.resellCode}`)}
            className="py-2 px-3 rounded-lg text-xs font-semibold border border-gray-300 dark:border-slate-700 hover:border-[#1E3A8A] cursor-pointer"
          >
            View Offer
          </button>
          <button
            type="button"
            onClick={() => copyText(getShareText(item), copyId, 'Shareable product link copied!')}
            className="py-2 px-2.5 rounded-lg text-xs font-semibold border border-gray-300 dark:border-slate-700 hover:border-[#1E3A8A] inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            {copiedKey === copyId ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedKey === copyId ? 'Copied' : 'Copy Link'}</span>
          </button>
          <a
            href={safeWhatsAppHref(item.shopWhatsapp, getShareText(item))}
            target="_blank"
            rel="noopener noreferrer"
            className="py-2 px-2.5 rounded-lg text-xs font-semibold bg-[#16A34A] text-white hover:bg-emerald-700 inline-flex items-center justify-center gap-1"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>WhatsApp</span>
          </a>
        </div>
      </div>
    );
  };

  // Dedicated Seller Storefront View (/resell?shop=<handle>)
  if (activeShopHandleParam) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Breadcrumbs
            items={[
              { label: 'Reseller Hub', path: '/resell' },
              { label: activeStorefront?.shop.shopName || `@${activeShopHandleParam}` },
            ]}
            onNavigate={navigate}
          />
          <button
            type="button"
            onClick={() => navigate('/resell')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E3A8A] dark:text-[#38BDF8] hover:underline cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All Shops &amp; Market</span>
          </button>
        </div>

        {storefrontLoading ? (
          <div className="kartx-card p-12 text-center text-sm text-gray-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Opening seller shop...</span>
          </div>
        ) : storefrontError || !activeStorefront ? (
          <div className="kartx-card p-12 text-center space-y-3">
            <Store className="w-10 h-10 text-gray-400 mx-auto" />
            <h1 className="font-display text-xl font-bold">{storefrontError || 'Shop not found'}</h1>
            <button
              type="button"
              onClick={() => navigate('/resell')}
              className="kartx-btn-primary px-5 py-2.5 text-sm font-bold cursor-pointer"
            >
              Back to Reseller Hub
            </button>
          </div>
        ) : (
          <>
            <div className={`rounded-2xl bg-gradient-to-r ${getBannerClass(activeStorefront.shop.bannerColor)} p-6 sm:p-8 text-white shadow-md`}>
              <div className="flex flex-col sm:flex-row sm:items-center gap-5 justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/15 border border-white/25 overflow-hidden flex items-center justify-center font-display text-2xl font-extrabold shrink-0">
                    {activeStorefront.shop.logoUrl ? (
                      <img src={activeStorefront.shop.logoUrl} alt={activeStorefront.shop.shopName} className="w-full h-full object-cover" />
                    ) : (
                      <span>{shopInitials(activeStorefront.shop.shopName)}</span>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="font-display text-2xl sm:text-3xl font-extrabold">{activeStorefront.shop.shopName}</h1>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 text-[11px] font-bold">
                        <BadgeCheck className="w-3.5 h-3.5" />
                        Verified Shop
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-white/85 font-mono">
                      @{activeStorefront.shop.handle}
                      {activeStorefront.shop.city ? ` · ${activeStorefront.shop.city}` : ''}
                    </p>
                    {activeStorefront.shop.tagline && (
                      <p className="text-sm text-white/90 max-w-xl">{activeStorefront.shop.tagline}</p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => copyText(getShopShareUrl(activeStorefront.shop.handle), `shop-url-${activeStorefront.shop.handle}`, 'Shop link copied!')}
                    className="px-4 py-2.5 rounded-xl bg-white text-slate-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:bg-slate-100"
                  >
                    {copiedKey === `shop-url-${activeStorefront.shop.handle}` ? <Check className="w-4 h-4 text-[#16A34A]" /> : <Link2 className="w-4 h-4" />}
                    <span>Copy Shop Link</span>
                  </button>
                  {activeStorefront.shop.whatsapp && (
                    <a
                      href={safeWhatsAppHref(
                        activeStorefront.shop.whatsapp,
                        `Hi ${activeStorefront.shop.shopName}, I saw your shop on Kartx!`,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 rounded-xl bg-[#16A34A] hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>WhatsApp Seller</span>
                    </a>
                  )}
                </div>
              </div>
              <div className="mt-5 pt-4 border-t border-white/20 flex flex-wrap gap-6 text-xs font-semibold text-white/90">
                <span>{activeStorefront.listings.length} Live Product(s)</span>
                <span>{activeStorefront.shop.totalOrders} Total Order(s)</span>
                <span>100% Kartx Protected Checkout</span>
              </div>
            </div>

            {activeStorefront.listings.length === 0 ? (
              <div className="kartx-card p-10 text-center text-sm text-gray-500">
                This seller hasn&apos;t published any live products yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {activeStorefront.listings.map((item) => renderListingCard(item, 'storefront'))}
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <Breadcrumbs items={[{ label: 'Reseller Hub' }]} onNavigate={navigate} />
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#F97316]">
              Seller Shops &amp; Internet Reselling
            </p>
            <h1 className="font-display text-3xl font-extrabold text-[#1F2937] dark:text-white mt-0.5">
              Kartx Reseller Hub
            </h1>
            <p className="mt-1 text-sm text-[#6B7280] dark:text-[#94A3B8]">
              Create your own seller shop account, resell any of {totalProductsCount.toLocaleString('en-IN')}+ Kartx items, upload your own stock, or import products from any public internet link.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3 shrink-0">
            <div className="kartx-card px-4 py-3 text-center">
              <p className="text-[11px] text-gray-500">Seller Shops</p>
              <p className="font-mono text-lg font-extrabold text-[#1E3A8A] dark:text-[#0EA5E9] tabular-nums">
                {shops.length}
              </p>
            </div>
            <div className="kartx-card px-4 py-3 text-center">
              <p className="text-[11px] text-gray-500">My Sales</p>
              <p className="font-mono text-lg font-extrabold text-[#F97316] tabular-nums">{totals.sold}</p>
            </div>
            <div className="kartx-card px-4 py-3 text-center">
              <p className="text-[11px] text-gray-500">My Profit</p>
              <p className="font-mono text-lg font-extrabold text-[#16A34A] tabular-nums">
                {formatMoney(totals.earned, currency)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('marketplace')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold cursor-pointer transition-colors ${
            activeTab === 'marketplace'
              ? 'bg-[#1E3A8A] text-white'
              : 'bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 hover:border-[#1E3A8A]'
          }`}
        >
          <Globe className="w-4 h-4" />
          <span>Marketplace ({marketplaceListings.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('shops')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold cursor-pointer transition-colors ${
            activeTab === 'shops'
              ? 'bg-[#6D28D9] text-white'
              : 'bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 hover:border-[#6D28D9]'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>Seller Shops ({shops.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('publish')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold cursor-pointer transition-colors ${
            activeTab === 'publish'
              ? 'bg-[#F97316] text-white'
              : 'bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 hover:border-[#F97316]'
          }`}
        >
          <Plus className="w-4 h-4" />
          <span>Publish Product</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('mystore')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold cursor-pointer transition-colors ${
            activeTab === 'mystore'
              ? 'bg-[#16A34A] text-white'
              : 'bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 hover:border-[#16A34A]'
          }`}
        >
          <Store className="w-4 h-4" />
          <span>{myShop ? `${myShop.shopName} (${myListings.length})` : `My Shop (${myListings.length})`}</span>
        </button>
      </div>

      {/* TAB 1: PUBLIC MULTI-ACCOUNT MARKETPLACE */}
      {activeTab === 'marketplace' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={marketSearch}
                onChange={(e) => setMarketSearch(e.target.value)}
                placeholder="Search products, seller shops, @handle, website, or RS-code..."
                className="kartx-input w-full pl-9 pr-3 py-2.5 text-sm"
              />
            </div>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
              className="kartx-input px-3 py-2.5 text-sm"
            >
              <option value="all">All Sources</option>
              <option value="catalog">Kartx Catalog</option>
              <option value="custom">Own Products</option>
              <option value="internet">Internet Resell</option>
            </select>
            <select
              value={marketCategory}
              onChange={(e) => setMarketCategory(e.target.value)}
              className="kartx-input px-3 py-2.5 text-sm"
            >
              {marketplaceCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {marketplaceLoading && marketplaceListings.length === 0 ? (
            <div className="kartx-card p-10 text-center text-sm text-gray-500">
              Loading live reseller marketplace...
            </div>
          ) : filteredMarketplace.length === 0 ? (
            <div className="kartx-card p-10 text-center space-y-3">
              <Store className="w-9 h-9 text-gray-400 mx-auto" />
              <h2 className="font-display text-lg font-bold">No published resell listings yet</h2>
              <p className="text-sm text-gray-500 max-w-md mx-auto">
                Publish a Kartx catalog item, upload your own product, or paste any public product link from the internet to launch your shop.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('publish')}
                  className="kartx-btn-accent px-5 py-2.5 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Publish Product</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('mystore')}
                  className="px-5 py-2.5 rounded-lg border border-gray-300 dark:border-slate-700 text-sm font-bold inline-flex items-center gap-2 cursor-pointer hover:border-[#16A34A]"
                >
                  <Store className="w-4 h-4 text-[#16A34A]" />
                  <span>Setup My Shop</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredMarketplace.map((item) => renderListingCard(item, 'market'))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SELLER SHOPS DIRECTORY */}
      {activeTab === 'shops' && (
        <div className="space-y-4">
          {shopsLoading && shops.length === 0 ? (
            <div className="kartx-card p-10 text-center text-sm text-gray-500">Loading seller shops...</div>
          ) : shops.length === 0 ? (
            <div className="kartx-card p-10 text-center space-y-3">
              <Store className="w-9 h-9 text-gray-400 mx-auto" />
              <h2 className="font-display text-lg font-bold">No Seller Shops created yet</h2>
              <p className="text-sm text-gray-500 max-w-md mx-auto">
                Be the first seller! Create your own branded shop account with a shareable link, WhatsApp contact, and custom storefront.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('mystore')}
                className="kartx-btn-primary px-5 py-2.5 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Store className="w-4 h-4" />
                <span>Create My Shop Account</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {shops.map((shop) => (
                <div key={shop.handle} className="kartx-card overflow-hidden flex flex-col">
                  <div className={`h-20 bg-gradient-to-r ${getBannerClass(shop.bannerColor)} relative px-4 pt-3`}>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-bold">
                      <BadgeCheck className="w-3 h-3" />
                      Verified Seller
                    </span>
                  </div>
                  <div className="px-5 pb-5 -mt-7 flex-1 flex flex-col space-y-3">
                    <div className="flex items-end gap-3">
                      <div className="w-14 h-14 rounded-xl bg-white dark:bg-slate-900 border-2 border-white dark:border-slate-800 shadow-sm overflow-hidden flex items-center justify-center font-display font-extrabold text-lg text-[#1E3A8A] dark:text-[#38BDF8] shrink-0">
                        {shop.logoUrl ? (
                          <img src={shop.logoUrl} alt={shop.shopName} className="w-full h-full object-cover" />
                        ) : (
                          <span>{shopInitials(shop.shopName)}</span>
                        )}
                      </div>
                      <div className="min-w-0 pb-0.5">
                        <h3 className="font-display font-bold text-base truncate">{shop.shopName}</h3>
                        <p className="text-xs font-mono text-gray-500 truncate">
                          @{shop.handle}
                          {shop.city ? ` · ${shop.city}` : ''}
                        </p>
                      </div>
                    </div>
                    <p className="text-xs text-gray-600 dark:text-slate-300 line-clamp-2 min-h-[2rem]">
                      {shop.tagline || 'Verified Kartx reseller storefront.'}
                    </p>
                    <div className="flex items-center justify-between text-xs font-semibold text-gray-500 pt-2 border-t border-gray-100 dark:border-slate-800">
                      <span>{shop.productCount} product(s)</span>
                      <span>{shop.totalOrders} order(s)</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-auto">
                      <button
                        type="button"
                        onClick={() => navigate(`/resell?shop=${encodeURIComponent(shop.handle)}`)}
                        className="py-2 px-3 rounded-lg text-xs font-bold bg-[#1E3A8A] text-white hover:bg-[#1E40AF] cursor-pointer"
                      >
                        Visit Shop
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(getShopShareUrl(shop.handle), `dir-shop-${shop.handle}`, 'Shop link copied!')}
                        className="py-2 px-3 rounded-lg text-xs font-semibold border border-gray-300 dark:border-slate-700 hover:border-[#1E3A8A] inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        {copiedKey === `dir-shop-${shop.handle}` ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Link2 className="w-3.5 h-3.5" />}
                        <span>Copy Link</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PUBLISH PRODUCT (CATALOG + CUSTOM + INTERNET URL) */}
      {activeTab === 'publish' && (
        <div className="space-y-4">
          {!myShop && firebaseUser && (
            <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-amber-900 dark:text-amber-200 font-medium">
                Tip: Customize your Seller Shop Name, @handle, City &amp; WhatsApp in &ldquo;My Shop&rdquo; anytime. We&apos;ll also auto-create your shop on your first publish!
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('mystore')}
                className="font-bold text-amber-800 dark:text-amber-300 underline cursor-pointer"
              >
                Setup Shop Profile
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setPublishMode('catalog')}
              className={`p-3 rounded-xl border text-left flex items-center gap-3 cursor-pointer transition-all ${
                publishMode === 'catalog'
                  ? 'border-[#1E3A8A] bg-blue-50/70 dark:bg-blue-950/30'
                  : 'border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              <ShoppingBag className="w-5 h-5 text-[#1E3A8A] dark:text-[#0EA5E9] shrink-0" />
              <div>
                <p className="text-sm font-bold">From Kartx Catalog</p>
                <p className="text-[11px] text-gray-500">{totalProductsCount.toLocaleString('en-IN')}+ ready products</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setPublishMode('custom');
                if (!customPrice || Number(customPrice) < Number(customBasePrice)) {
                  setCustomPrice(String(Math.round((Number(customBasePrice) || 300) * 1.25)));
                }
              }}
              className={`p-3 rounded-xl border text-left flex items-center gap-3 cursor-pointer transition-all ${
                publishMode === 'custom'
                  ? 'border-[#F97316] bg-orange-50/70 dark:bg-orange-950/30'
                  : 'border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              <PackagePlus className="w-5 h-5 text-[#F97316] shrink-0" />
              <div>
                <p className="text-sm font-bold">My Own Product</p>
                <p className="text-[11px] text-gray-500">Upload photo, cost &amp; price</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setPublishMode('internet');
                if (!customPrice || Number(customPrice) < Number(customBasePrice)) {
                  setCustomPrice(String(Math.round((Number(customBasePrice) || 500) * 1.25)));
                }
              }}
              className={`p-3 rounded-xl border text-left flex items-center gap-3 cursor-pointer transition-all ${
                publishMode === 'internet'
                  ? 'border-[#6D28D9] bg-violet-50/70 dark:bg-violet-950/30'
                  : 'border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              <Link2 className="w-5 h-5 text-[#6D28D9] dark:text-violet-400 shrink-0" />
              <div>
                <p className="text-sm font-bold">Resell from Internet</p>
                <p className="text-[11px] text-gray-500">Paste any public product URL</p>
              </div>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {publishMode === 'catalog' ? (
              <div className="lg:col-span-7 kartx-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold">1. Choose a Catalog Product</h2>
                  <span className="text-xs text-gray-500">{totalProductsCount.toLocaleString('en-IN')}+ items ready</span>
                </div>
                <div className="relative">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Search headphones, shirts, watches, skincare, honey..."
                    className="kartx-input w-full pl-9 pr-3 py-2.5 text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
                  {searching ? (
                    <p className="text-xs text-gray-500 col-span-2 py-6 text-center">Searching catalog...</p>
                  ) : catalogResults.length === 0 ? (
                    <p className="text-xs text-gray-500 col-span-2 py-6 text-center">No matching products found.</p>
                  ) : (
                    catalogResults.map((p) => {
                      const isSelected = selectedProduct?.id === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => selectProduct(p)}
                          className={`p-3 rounded-xl border text-left flex items-center gap-3 cursor-pointer transition-all ${
                            isSelected
                              ? 'border-[#F97316] bg-orange-50/60 dark:bg-orange-950/20'
                              : 'border-gray-200 dark:border-slate-800 hover:border-[#1E3A8A]'
                          }`}
                        >
                          <div className="w-14 h-14 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0">
                            <ProductMedia imageUrl={p.imageUrl} alt={p.name} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold line-clamp-2">{p.name}</p>
                            <p className="text-[11px] text-gray-500 mt-0.5">{p.category} · {p.rating}★</p>
                            <p className="text-xs font-mono font-bold text-[#1E3A8A] dark:text-[#0EA5E9] mt-0.5">
                              Base: {formatMoney(p.price, currency)}
                            </p>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <div className="lg:col-span-7 kartx-card p-5 space-y-4">
                <div>
                  <h2 className="font-display text-lg font-bold">
                    {publishMode === 'internet'
                      ? '1. Paste Any Internet Product URL'
                      : '1. Enter Your Own Product Details'}
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {publishMode === 'internet'
                      ? 'Auto-fetch product title, photo, description & price from public web pages. Review before publishing under your shop.'
                      : 'Your product goes live under your seller shop account so all users can browse and buy it.'}
                  </p>
                </div>

                {publishMode === 'internet' && (
                  <div className="space-y-2 p-3.5 rounded-xl bg-violet-50/60 dark:bg-violet-950/25 border border-violet-200 dark:border-violet-800/60">
                    <label className="block text-xs font-bold text-violet-900 dark:text-violet-200">
                      Source Product Link (https://...)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="url"
                        value={internetUrlInput}
                        onChange={(e) => setInternetUrlInput(e.target.value)}
                        placeholder="https://example-store.com/products/wireless-earbuds"
                        className="kartx-input flex-1 px-3 py-2 text-xs font-mono"
                      />
                      <button
                        type="button"
                        disabled={fetchingUrl || !internetUrlInput.trim()}
                        onClick={() => void handleFetchInternetProduct()}
                        className="px-4 py-2 rounded-lg bg-[#6D28D9] hover:bg-violet-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
                      >
                        {fetchingUrl ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
                        <span>{fetchingUrl ? 'Fetching...' : 'Fetch Details'}</span>
                      </button>
                    </div>
                    {urlFetchNotice && (
                      <p
                        className={`text-[11px] font-medium ${
                          urlFetchNotice.type === 'ok'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {urlFetchNotice.text}
                      </p>
                    )}
                    {fetchedSourceDomain && (
                      <p className="text-[11px] text-violet-800 dark:text-violet-300 font-semibold">
                        Attached source: {fetchedSourceDomain}
                      </p>
                    )}
                  </div>
                )}

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">Product Name *</span>
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="e.g. Handmade Leather Wallet / Noise Buds / Cotton Kurti"
                    className="kartx-input w-full px-3 py-2.5 text-sm"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">Category</span>
                    <select
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      className="kartx-input w-full px-3 py-2.5 text-sm"
                    >
                      {SELLER_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">
                      {publishMode === 'internet' ? 'Source Cost (₹)' : 'Your Cost (₹)'}
                    </span>
                    <input
                      type="number"
                      min={1}
                      value={customBasePrice}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomBasePrice(val);
                        const num = Math.max(1, Number(val) || 0);
                        setCustomPrice(String(Math.round(num * (1 + marginPercent / 100))));
                      }}
                      className="kartx-input w-full px-3 py-2.5 text-sm font-mono font-bold"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">Available Stock</span>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={customStock}
                      onChange={(e) => setCustomStock(e.target.value)}
                      className="kartx-input w-full px-3 py-2.5 text-sm font-mono"
                    />
                  </label>
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">Product Photo (Upload or URL)</span>
                  <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                    <div className="w-20 h-20 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 shrink-0">
                      <ProductMedia
                        imageUrl={customImageUrl || DEFAULT_CUSTOM_IMAGE}
                        alt={customName || 'Product preview'}
                      />
                    </div>
                    <div className="flex-1 w-full space-y-2">
                      <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold border border-[#1E3A8A] text-[#1E3A8A] dark:text-[#0EA5E9] dark:border-[#0EA5E9] hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer">
                        <ImagePlus className="w-4 h-4" />
                        <span>{uploadingPhoto ? 'Compressing photo...' : 'Upload Photo from Phone / PC'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => void handleCustomPhotoUpload(e.target.files?.[0])}
                        />
                      </label>
                      <input
                        type="url"
                        value={customImageUrl.startsWith('data:') ? '' : customImageUrl}
                        onChange={(e) => setCustomImageUrl(e.target.value)}
                        placeholder="Or paste an image URL (https://...)"
                        className="kartx-input w-full px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">Product Description</span>
                  <textarea
                    rows={3}
                    value={customDescription}
                    onChange={(e) => setCustomDescription(e.target.value)}
                    placeholder="Material, size, warranty, color options, dispatch time..."
                    className="kartx-input w-full px-3 py-2 text-sm resize-none"
                  />
                </label>
              </div>
            )}

            <div className="lg:col-span-5 kartx-card p-6 space-y-5 lg:sticky lg:top-28">
              <h2 className="font-display text-lg font-bold flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-[#16A34A]" />
                <span>2. Set Margin &amp; Publish</span>
              </h2>

              {publishMode === 'catalog' && !selectedProduct ? (
                <div className="py-12 text-center text-sm text-gray-500 border border-dashed border-gray-300 dark:border-slate-700 rounded-xl px-4">
                  <ShoppingBag className="w-8 h-8 mx-auto text-gray-400 mb-2" />
                  Select a catalog product on the left — or switch to &ldquo;My Own Product&rdquo; or &ldquo;Resell from Internet&rdquo;.
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                    <div className="w-14 h-14 rounded-lg overflow-hidden shrink-0">
                      <ProductMedia
                        imageUrl={
                          isExternalOrCustom
                            ? customImageUrl || DEFAULT_CUSTOM_IMAGE
                            : selectedProduct!.imageUrl
                        }
                        alt={isExternalOrCustom ? customName || 'New item' : selectedProduct!.name}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold truncate">
                        {isExternalOrCustom ? customName || 'Your Product' : selectedProduct!.name}
                      </p>
                      <p className="text-xs text-gray-500">
                        Base Cost:{' '}
                        <strong className="text-[#1E3A8A] dark:text-[#0EA5E9]">
                          {formatMoney(effectiveBase, currency)}
                        </strong>
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">Quick Margin Presets</span>
                    <div className="grid grid-cols-4 gap-2">
                      {[15, 25, 40, 60].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => {
                            setMarginPercent(pct);
                            setCustomPrice(String(Math.round(effectiveBase * (1 + pct / 100))));
                          }}
                          className={`py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                            marginPercent === pct
                              ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]'
                              : 'border-gray-300 dark:border-slate-700 hover:border-[#F97316]'
                          }`}
                        >
                          +{pct}%
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">
                      Customer Selling Price (₹)
                    </span>
                    <div className="relative">
                      <IndianRupee className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="number"
                        min={Math.max(1, effectiveBase)}
                        value={customPrice}
                        onChange={(e) => setCustomPrice(e.target.value)}
                        className="kartx-input w-full pl-9 pr-3 py-2.5 text-sm font-mono font-bold"
                      />
                    </div>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">
                      Seller Pitch Note (shown on Marketplace &amp; WhatsApp)
                    </span>
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="e.g. Limited stock! Fast dispatch & verified quality"
                      className="kartx-input w-full px-3 py-2 text-xs"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3 rounded-xl border border-gray-200 dark:border-slate-700 cursor-pointer">
                    <div className="text-xs">
                      <p className="font-bold text-[#1F2937] dark:text-white">Publish Live to Marketplace &amp; Shop</p>
                      <p className="text-gray-500">Visible &amp; buyable from all other accounts</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={publishNow}
                      onChange={(e) => setPublishNow(e.target.checked)}
                      className="w-4 h-4 accent-[#16A34A]"
                    />
                  </label>

                  <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-emerald-900 dark:text-emerald-200 font-medium">Profit per unit</span>
                      <span className="font-mono font-extrabold text-[#16A34A]">
                        +{formatMoney(profitPerUnit, currency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-emerald-800 dark:text-emerald-300">
                      <span>Est. monthly ({monthlyUnits} sales)</span>
                      <span className="font-mono font-bold">{formatMoney(estMonthlyProfit, currency)}</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={100}
                      value={monthlyUnits}
                      onChange={(e) => setMonthlyUnits(Number(e.target.value))}
                      className="w-full accent-[#16A34A]"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveListing()}
                    className="w-full kartx-btn-accent py-3 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                    <span>
                      {saving
                        ? 'Publishing...'
                        : publishNow
                          ? 'Publish to My Shop'
                          : 'Save as Draft'}
                    </span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: MY SHOP ACCOUNT & LISTINGS */}
      {activeTab === 'mystore' && (
        <div className="space-y-6">
          {!firebaseUser ? (
            <div className="kartx-card p-10 text-center space-y-3">
              <Store className="w-10 h-10 text-gray-400 mx-auto" />
              <h2 className="font-display text-lg font-bold">Sign in to open your Seller Shop Account</h2>
              <p className="text-sm text-gray-500 max-w-md mx-auto">
                Every seller gets their own unique shop name, @handle, storefront link, WhatsApp contact button, and profit tracker.
              </p>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="kartx-btn-primary px-6 py-2.5 text-sm font-bold cursor-pointer"
              >
                Sign In / Create Account
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Shop Profile Editor */}
                <form onSubmit={handleSaveShop} className="lg:col-span-5 kartx-card p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-lg font-bold">
                        {myShop ? 'Edit My Shop Account' : 'Create My Shop Account'}
                      </h2>
                      <p className="text-xs text-gray-500">Your dedicated brand storefront on Kartx</p>
                    </div>
                    {myShop && (
                      <button
                        type="button"
                        onClick={() => navigate(`/resell?shop=${encodeURIComponent(myShop.handle)}`)}
                        className="text-xs font-bold text-[#1E3A8A] dark:text-[#38BDF8] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                    )}
                  </div>

                  {/* Live Banner Preview */}
                  <div className={`rounded-xl bg-gradient-to-r ${getBannerClass(shopBannerInput)} p-4 text-white flex items-center gap-3`}>
                    <div className="w-12 h-12 rounded-xl bg-white/20 border border-white/30 overflow-hidden flex items-center justify-center font-display font-extrabold shrink-0">
                      {shopLogoInput ? (
                        <img src={shopLogoInput} alt="Shop logo" className="w-full h-full object-cover" />
                      ) : (
                        <span>{shopInitials(shopNameInput || 'My Shop')}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-display font-bold truncate">{shopNameInput || 'Your Shop Name'}</p>
                      <p className="text-[11px] font-mono text-white/85 truncate">
                        @{shopHandleInput || 'your-shop'}
                        {shopCityInput ? ` · ${shopCityInput}` : ''}
                      </p>
                    </div>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">Shop Name *</span>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={60}
                      value={shopNameInput}
                      onChange={(e) => setShopNameInput(e.target.value)}
                      placeholder="e.g. Patel Tech Deals / Royal Fashion Hub"
                      className="kartx-input w-full px-3 py-2 text-sm"
                    />
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">Shop Handle (@slug)</span>
                      <input
                        type="text"
                        maxLength={32}
                        value={shopHandleInput}
                        onChange={(e) =>
                          setShopHandleInput(
                            e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 32),
                          )
                        }
                        placeholder="patel-tech"
                        className="kartx-input w-full px-3 py-2 text-xs font-mono"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">City</span>
                      <input
                        type="text"
                        maxLength={50}
                        value={shopCityInput}
                        onChange={(e) => setShopCityInput(e.target.value)}
                        placeholder="Ahmedabad / Surat"
                        className="kartx-input w-full px-3 py-2 text-sm"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">WhatsApp Number (for buyer orders)</span>
                    <input
                      type="tel"
                      maxLength={16}
                      value={shopWhatsappInput}
                      onChange={(e) => setShopWhatsappInput(e.target.value)}
                      placeholder="+91 9876543210"
                      className="kartx-input w-full px-3 py-2 text-sm font-mono"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">Shop Bio / Tagline</span>
                    <input
                      type="text"
                      maxLength={140}
                      value={shopTaglineInput}
                      onChange={(e) => setShopTaglineInput(e.target.value)}
                      placeholder="Best wholesale prices & fast pan-India dispatch!"
                      className="kartx-input w-full px-3 py-2 text-xs"
                    />
                  </label>

                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">Storefront Theme Color</span>
                    <div className="flex items-center gap-2">
                      {BANNER_THEMES.map((theme) => (
                        <button
                          key={theme.key}
                          type="button"
                          onClick={() => setShopBannerInput(theme.key)}
                          title={theme.label}
                          className={`w-8 h-8 rounded-lg ${theme.swatch} cursor-pointer transition-transform ${
                            shopBannerInput === theme.key ? 'ring-2 ring-offset-2 ring-[#1E3A8A] scale-110' : ''
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border border-gray-300 dark:border-slate-700 hover:border-[#1E3A8A] cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>{uploadingLogo ? 'Uploading...' : 'Upload Logo'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => void handleLogoUpload(e.target.files?.[0])}
                      />
                    </label>
                    {shopLogoInput && (
                      <button
                        type="button"
                        onClick={() => setShopLogoInput('')}
                        className="text-xs text-red-600 font-semibold cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={savingShop}
                    className="w-full kartx-btn-primary py-2.5 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {savingShop ? <Loader2 className="w-4 h-4 animate-spin" /> : <Store className="w-4 h-4" />}
                    <span>{savingShop ? 'Saving Shop...' : myShop ? 'Update Shop Account' : 'Create Shop Account'}</span>
                  </button>

                  {myShop && (
                    <button
                      type="button"
                      onClick={() => copyText(getShopShareUrl(myShop.handle), 'my-shop-link', 'Your Shop link copied!')}
                      className="w-full py-2 rounded-lg border border-gray-300 dark:border-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:border-[#16A34A]"
                    >
                      {copiedKey === 'my-shop-link' ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Link2 className="w-3.5 h-3.5" />}
                      <span>Copy My Shop URL (/resell?shop={myShop.handle})</span>
                    </button>
                  )}
                </form>

                {/* My Listings Inventory */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-lg font-bold">
                      My Shop Listings ({myListings.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('publish')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F97316] text-white text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Product</span>
                    </button>
                  </div>

                  {myListings.length === 0 ? (
                    <div className="kartx-card p-10 text-center space-y-3">
                      <PackagePlus className="w-9 h-9 text-gray-400 mx-auto" />
                      <h3 className="font-display font-bold">No products in your shop yet</h3>
                      <p className="text-xs text-gray-500">
                        Add items from the Kartx catalog, upload your own product, or import any product link from the internet.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('publish')}
                        className="kartx-btn-accent px-5 py-2 text-xs font-bold cursor-pointer"
                      >
                        Publish First Product
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {myListings.map((item) => {
                        const copyId = `mine-${item.id}`;
                        const extHref = safeExternalHref(item.sourceUrl);
                        return (
                          <div key={item.id} className="kartx-card p-4 space-y-3 flex flex-col">
                            <div className="flex items-start gap-3">
                              <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                                <ProductMedia imageUrl={item.productImage} alt={item.productName} />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                      item.isPublished
                                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                        : 'bg-gray-100 text-gray-600 dark:bg-slate-800 dark:text-slate-300'
                                    }`}
                                  >
                                    {item.isPublished ? 'LIVE' : 'DRAFT'}
                                  </span>
                                  <span className="text-[10px] font-mono text-gray-500">{item.resellCode}</span>
                                </div>
                                <p className="text-sm font-bold line-clamp-1 mt-1">{item.productName}</p>
                                <p className="text-xs text-gray-500">
                                  Cost {formatMoney(item.basePrice, currency)} → Sell{' '}
                                  <strong className="text-[#1E3A8A] dark:text-[#0EA5E9]">
                                    {formatMoney(item.resellPrice, currency)}
                                  </strong>
                                </p>
                              </div>
                            </div>

                            {extHref && (
                              <a
                                href={extHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[11px] font-semibold text-violet-700 dark:text-violet-300 inline-flex items-center gap-1 hover:underline"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Source: {item.sourceDomain || 'External link'}</span>
                              </a>
                            )}

                            <div className="flex items-center justify-between text-xs bg-slate-50 dark:bg-slate-800/60 px-3 py-2 rounded-lg">
                              <span>
                                Sold: <strong>{item.soldCount}</strong>
                              </span>
                              <span className="text-[#16A34A] font-bold">
                                Profit: {formatMoney(item.totalEarned, currency)}
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-2 mt-auto">
                              <button
                                type="button"
                                onClick={() => void handleTogglePublish(item)}
                                className={`py-2 px-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer border ${
                                  item.isPublished
                                    ? 'border-gray-300 dark:border-slate-700 hover:border-amber-500'
                                    : 'border-[#16A34A] text-[#16A34A] hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                                }`}
                              >
                                {item.isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                <span>{item.isPublished ? 'Unpublish' : 'Publish'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRecordSale(item)}
                                className="py-2 px-2.5 rounded-lg text-xs font-bold bg-[#16A34A] text-white hover:bg-emerald-700 cursor-pointer"
                              >
                                +1 Sale
                              </button>
                              <button
                                type="button"
                                onClick={() => copyText(getShareText(item), copyId, 'Shareable product link copied!')}
                                className="py-2 px-2.5 rounded-lg text-xs font-semibold border border-gray-300 dark:border-slate-700 hover:border-[#1E3A8A] inline-flex items-center justify-center gap-1 cursor-pointer"
                              >
                                {copiedKey === copyId ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
                                <span>{copiedKey === copyId ? 'Copied' : 'Copy'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDelete(item)}
                                aria-label="Delete listing"
                                className="py-2 px-2.5 rounded-lg text-xs font-semibold border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:hover:bg-red-950/30 inline-flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
