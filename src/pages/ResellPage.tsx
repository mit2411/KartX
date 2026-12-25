import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Globe,
  ImagePlus,
  IndianRupee,
  PackagePlus,
  Plus,
  Search,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Store,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { ProductMedia } from '../components/ProductMedia.tsx';
import { useApp } from '../lib/context.tsx';
import { authFetch } from '../lib/firebase.ts';
import { formatMoney } from '../lib/format.ts';
import type { Product } from '../types.ts';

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
  sellerName: string;
  resellCode: string;
  isPublished: boolean;
  isCustom?: boolean;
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

const DEFAULT_CUSTOM_IMAGE =
  'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80';

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 800;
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

type ResellTab = 'marketplace' | 'publish' | 'mystore';
type PublishMode = 'catalog' | 'custom';

function getStorageKey(uid: string | undefined) {
  return uid ? `kartx-resell-listings:${uid}` : 'kartx-resell-listings:guest';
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
    // ignore storage quota restrictions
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
  const uid = firebaseUser?.uid;

  const [activeTab, setActiveTab] = useState<ResellTab>(initialProductId ? 'publish' : 'marketplace');
  const [myListings, setMyListings] = useState<ResellListing[]>(() => loadLocalListings(uid));
  const [marketplaceListings, setMarketplaceListings] = useState<ResellListing[]>([]);
  const [marketplaceLoading, setMarketplaceLoading] = useState(false);
  const [marketSearch, setMarketSearch] = useState('');
  const [marketCategory, setMarketCategory] = useState('All');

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

  const [marginPercent, setMarginPercent] = useState<number>(25);
  const [customPrice, setCustomPrice] = useState<string>('');
  const [monthlyUnits, setMonthlyUnits] = useState<number>(15);
  const [note, setNote] = useState('');
  const [publishNow, setPublishNow] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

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

  // Reload account-specific store cleanly when switching accounts
  useEffect(() => {
    setMyListings(uid ? loadLocalListings(uid) : []);
    void loadMyListings();
    void loadMarketplace();
  }, [uid, loadMyListings, loadMarketplace]);

  // Debounced marketplace search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadMarketplace();
    }, 220);
    return () => window.clearTimeout(timer);
  }, [marketSearch, marketCategory, loadMarketplace]);

  // Search across the entire 10,000+ catalog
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

  const applyMarginPercent = (pct: number) => {
    setMarginPercent(pct);
    if (selectedProduct) {
      setCustomPrice(String(Math.round(selectedProduct.price * (1 + pct / 100))));
    }
  };

  const effectiveBase =
    publishMode === 'custom'
      ? Math.max(1, Math.round(Number(customBasePrice) || 0))
      : selectedProduct?.price ?? 0;

  const resellPriceNum =
    publishMode === 'custom'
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

  const handleSaveListing = async () => {
    if (publishMode === 'catalog' && !selectedProduct) return;
    if (publishMode === 'custom' && customName.trim().length < 2) {
      showToast('Please enter your product name.', 'error');
      return;
    }
    if (!firebaseUser) {
      showToast('Sign in to publish resell products so other accounts can view & buy them.', 'info');
      navigate('/login');
      return;
    }
    setSaving(true);
    try {
      const sellerName =
        profile?.displayName?.trim() ||
        firebaseUser.displayName?.trim() ||
        firebaseUser.email?.split('@')[0] ||
        'Kartx Reseller';
      const payload =
        publishMode === 'custom'
          ? {
              mode: 'custom',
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
            }
          : {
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
      if (publishMode === 'custom') {
        setCustomName('');
        setCustomDescription('');
        setCustomImageUrl('');
        setNote('');
      }
      await loadMarketplace();
      showToast(
        saved.isPublished
          ? `Published live to Marketplace! All accounts can now buy it (${saved.resellCode}).`
          : 'Saved as draft in My Resell Store.',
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
    await loadMarketplace();
    showToast(
      nextPublished ? 'Listing published live to all accounts!' : 'Listing moved to Draft (hidden from marketplace).',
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
    await loadMarketplace();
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
          description: listing.note || `Sold by ${listing.sellerName} on Kartx Reseller Marketplace.`,
          price: listing.resellPrice,
          originalPrice: Math.round(listing.resellPrice * 1.2),
          imageUrl: listing.productImage || DEFAULT_CUSTOM_IMAGE,
          stock: 25,
          category: listing.category || 'Accessories',
          specs: `Seller Listing · ${listing.sellerName}`,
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
        await loadMarketplace();
        if (firebaseUser) await loadMyListings();
        showToast(`Added from ${listing.sellerName}'s Resell Shop!`, 'success');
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
    await loadMarketplace();
    showToast('Listing removed.', 'info');
  };

  const getShareUrl = (listing: ResellListing) =>
    `${window.location.origin}/product/${listing.productId}?resell=${listing.resellPrice}&ref=${listing.resellCode}`;

  const getShareText = (listing: ResellListing) =>
    `🔥 ${listing.productName}\n💰 Special Price: ₹${listing.resellPrice.toLocaleString('en-IN')}\n🏷️ Seller: ${listing.sellerName} (${listing.resellCode})\n🚚 FREE delivery on ₹200+ & 14-day easy returns\n${listing.note ? `📝 ${listing.note}\n` : ''}👉 Order now: ${getShareUrl(listing)}`;

  const copyShare = (listing: ResellListing, scope: string) => {
    navigator.clipboard?.writeText(getShareText(listing)).catch(() => {});
    const key = `${scope}-${listing.id}`;
    setCopiedKey(key);
    showToast('Shareable reseller pitch & link copied!', 'success');
    window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 2000);
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <Breadcrumbs items={[{ label: 'Reseller Hub' }]} onNavigate={navigate} />
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#F97316]">
              Multi-Account Reseller Marketplace
            </p>
            <h1 className="font-display text-3xl font-extrabold text-[#1F2937] dark:text-white mt-0.5">
              Kartx Reseller Hub
            </h1>
            <p className="mt-1 text-sm text-[#6B7280] dark:text-[#94A3B8]">
              Publish any of our {totalProductsCount.toLocaleString('en-IN')}+ products so other accounts and customers can browse, buy, and share instantly.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3 shrink-0">
            <div className="kartx-card px-4 py-3 text-center">
              <p className="text-[11px] text-gray-500">Live Market</p>
              <p className="font-mono text-lg font-extrabold text-[#1E3A8A] dark:text-[#0EA5E9] tabular-nums">
                {marketplaceListings.length}
              </p>
            </div>
            <div className="kartx-card px-4 py-3 text-center">
              <p className="text-[11px] text-gray-500">My Sales</p>
              <p className="font-mono text-lg font-extrabold text-[#F97316] tabular-nums">
                {totals.sold}
              </p>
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
          <span>My Resell Store ({myListings.length})</span>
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
                placeholder="Search published resell items, seller name, or RS-code..."
                className="kartx-input w-full pl-9 pr-3 py-2.5 text-sm"
              />
            </div>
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
          ) : marketplaceListings.length === 0 ? (
            <div className="kartx-card p-10 text-center space-y-3">
              <Store className="w-9 h-9 text-gray-400 mx-auto" />
              <h2 className="font-display text-lg font-bold">No published resell listings yet</h2>
              <p className="text-sm text-gray-500 max-w-md mx-auto">
                Publish any product from our {totalProductsCount.toLocaleString('en-IN')}+ catalog — it will immediately appear here for every other account to browse and buy.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('publish')}
                className="kartx-btn-accent px-5 py-2.5 text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Publish First Resell Product</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {marketplaceListings.map((item) => {
                const copyId = `market-${item.id}`;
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
                          <span className="text-[11px] font-semibold text-[#16A34A] truncate">
                            Seller: {item.sellerName}
                          </span>
                          <span className="text-[10px] font-mono text-gray-500 shrink-0">
                            {item.resellCode}
                          </span>
                        </div>
                        <p className="text-sm font-bold line-clamp-2 mt-0.5">{item.productName}</p>
                        <div className="flex items-baseline gap-2 mt-1">
                          <span className="font-mono text-base font-extrabold text-[#1E3A8A] dark:text-[#0EA5E9]">
                            {formatMoney(item.resellPrice, currency)}
                          </span>
                          <span className="text-[11px] text-gray-500">
                            {item.isOwner ? `Base ₹${item.basePrice}` : item.category}
                          </span>
                        </div>
                      </div>
                    </div>

                    {item.note && (
                      <p className="text-xs text-gray-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 rounded-lg">
                        &ldquo;{item.note}&rdquo;
                      </p>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-gray-500">
                      <span>{item.soldCount} order(s) fulfilled</span>
                      {item.isOwner && (
                        <span className="font-bold text-[#F97316]">Your Published Listing</span>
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
                        onClick={() => copyShare(item, 'market')}
                        className="py-2 px-2.5 rounded-lg text-xs font-semibold border border-gray-300 dark:border-slate-700 hover:border-[#1E3A8A] inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        {copiedKey === copyId ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedKey === copyId ? 'Copied' : 'Copy Link'}</span>
                      </button>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(getShareText(item))}`}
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
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PUBLISH PRODUCT (CATALOG + CUSTOM SELLER PRODUCT) */}
      {activeTab === 'publish' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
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
                <p className="text-sm font-bold">From Available Catalog</p>
                <p className="text-[11px] text-gray-500">Pick from {totalProductsCount.toLocaleString('en-IN')}+ ready items</p>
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
                <p className="text-sm font-bold">Add My Own Product</p>
                <p className="text-[11px] text-gray-500">Upload your own item, photo &amp; price</p>
              </div>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {publishMode === 'catalog' ? (
              <div className="lg:col-span-7 kartx-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold">1. Choose an Available Product</h2>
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
                  <h2 className="font-display text-lg font-bold">1. Enter Your Own Product Details</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Your product will go live on Kartx Marketplace so all users can view, add to bag, and buy it.
                  </p>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">Product Name *</span>
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="e.g. Handmade Leather Wallet / Designer Kurti / Wireless Earbuds"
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
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">Your Cost (₹)</span>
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
                <div className="py-12 text-center text-sm text-gray-500 border border-dashed border-gray-300 dark:border-slate-700 rounded-xl">
                  <ShoppingBag className="w-8 h-8 mx-auto text-gray-400 mb-2" />
                  Select any product on the left — or switch to &ldquo;Add My Own Product&rdquo; to upload your own item.
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                    <div className="w-14 h-14 rounded-lg overflow-hidden shrink-0">
                      <ProductMedia
                        imageUrl={
                          publishMode === 'custom'
                            ? customImageUrl || DEFAULT_CUSTOM_IMAGE
                            : selectedProduct!.imageUrl
                        }
                        alt={publishMode === 'custom' ? customName || 'Custom item' : selectedProduct!.name}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold truncate">
                        {publishMode === 'custom' ? customName || 'Your New Product' : selectedProduct!.name}
                      </p>
                      <p className="text-xs text-gray-500">
                        Base Cost: <strong className="text-[#1E3A8A] dark:text-[#0EA5E9]">{formatMoney(effectiveBase, currency)}</strong>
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
                      Pitch Note (shown on Marketplace &amp; WhatsApp)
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
                      <p className="font-bold text-[#1F2937] dark:text-white">Publish to Marketplace</p>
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
                    disabled={saving || uploadingPhoto}
                    onClick={() => void handleSaveListing()}
                    className="kartx-btn-accent w-full py-3 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <Globe className="w-4 h-4" />
                    <span>
                      {saving
                        ? 'Publishing...'
                        : !firebaseUser
                          ? 'Sign In to Publish'
                          : publishNow
                            ? 'Publish Live to Marketplace'
                            : 'Save Draft'}
                    </span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MY RESELL STORE */}
      {activeTab === 'mystore' && (
        <div className="space-y-4">
          {!firebaseUser ? (
            <div className="kartx-card p-10 text-center space-y-3">
              <Store className="w-9 h-9 text-gray-400 mx-auto" />
              <h2 className="font-display text-lg font-bold">Sign in to manage your Resell Store</h2>
              <p className="text-sm text-gray-500">
                Your published products, draft links, sales count, and profit earnings are linked to your account.
              </p>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="kartx-btn-primary px-5 py-2.5 text-sm font-bold cursor-pointer"
              >
                Sign In
              </button>
            </div>
          ) : myListings.length === 0 ? (
            <div className="kartx-card p-10 text-center space-y-3">
              <p className="text-sm text-gray-500">You haven&apos;t published any resell products on this account yet.</p>
              <button
                type="button"
                onClick={() => setActiveTab('publish')}
                className="kartx-btn-accent px-5 py-2.5 text-sm font-bold cursor-pointer"
              >
                Publish Your First Product
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {myListings.map((item) => {
                const copyId = `mine-${item.id}`;
                return (
                  <div key={item.id} className="kartx-card p-4 space-y-3 flex flex-col">
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => navigate(`/product/${item.productId}?resell=${item.resellPrice}&ref=${item.resellCode}`)}
                        className="w-16 h-16 rounded-xl overflow-hidden bg-slate-100 shrink-0 cursor-pointer"
                      >
                        <ProductMedia imageUrl={item.productImage} alt={item.productName} />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-[11px] font-bold ${item.isPublished ? 'text-[#16A34A]' : 'text-amber-600'}`}>
                            {item.isPublished ? '● Published Live' : '○ Draft (Hidden)'}
                          </span>
                          <span className="text-[10px] font-mono text-gray-500">{item.resellCode}</span>
                        </div>
                        <p className="text-sm font-bold line-clamp-2 mt-0.5">{item.productName}</p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          Base ₹{item.basePrice.toLocaleString('en-IN')} → Sell <strong className="text-[#1E3A8A] dark:text-[#0EA5E9]">₹{item.resellPrice.toLocaleString('en-IN')}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-center text-xs">
                      <div>
                        <p className="text-[10px] text-gray-500">Margin</p>
                        <p className="font-mono font-bold text-[#16A34A]">+₹{item.profitPerUnit}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-gray-500">Sold</p>
                        <p className="font-mono font-bold">{item.soldCount}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-gray-500">Earned</p>
                        <p className="font-mono font-bold text-[#F97316]">₹{item.totalEarned}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 mt-auto">
                      <button
                        type="button"
                        onClick={() => void handleTogglePublish(item)}
                        className="py-2 px-2.5 rounded-lg text-xs font-semibold border border-gray-300 dark:border-slate-700 hover:border-[#1E3A8A] inline-flex items-center gap-1 cursor-pointer"
                      >
                        {item.isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{item.isPublished ? 'Unpublish' : 'Publish'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => copyShare(item, 'mine')}
                        className="py-2 px-2.5 rounded-lg text-xs font-semibold border border-gray-300 dark:border-slate-700 hover:border-[#1E3A8A] inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === copyId ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedKey === copyId ? 'Copied' : 'Copy'}</span>
                      </button>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(getShareText(item))}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2 px-2.5 rounded-lg text-xs font-semibold bg-[#16A34A] text-white hover:bg-emerald-700 inline-flex items-center gap-1"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Share</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleRecordSale(item)}
                        title="Log 1 completed sale"
                        className="py-2 px-2.5 rounded-lg text-xs font-bold bg-[#1E3A8A] text-white hover:bg-[#1E40AF] cursor-pointer"
                      >
                        +1 Sale
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item)}
                        aria-label="Remove listing"
                        className="p-2 rounded-lg text-[#DC2626] border border-red-200 dark:border-red-900/50 hover:bg-red-50 cursor-pointer ml-auto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
