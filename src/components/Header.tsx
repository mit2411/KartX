import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Apple,
  ArrowLeftRight,
  BadgePercent,
  BookOpen,
  ChevronDown,
  Database,
  Dumbbell,
  Gamepad2,
  Glasses,
  Headphones,
  Heart,
  Home,
  LayoutGrid,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Package,
  Search,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Store,
  Sun,
  TrendingUp,
  User,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import { formatMoney } from '../lib/format.ts';
import type { Category, CurrencyCode, Product } from '../types.ts';
import { ProductMedia } from './ProductMedia.tsx';
import { VoiceSearchButton } from './VoiceSearchButton.tsx';

interface HeaderProps {
  currentPath: string;
  cartCount: number;
  isSignedIn: boolean;
  userName?: string | null;
  categories: Category[];
  products?: Product[];
  currency?: CurrencyCode;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onSignOut: () => void;
  onNavigate: (path: string) => void;
  onToast?: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function Header({
  currentPath,
  cartCount,
  isSignedIn,
  userName,
  categories,
  products = [],
  currency = 'INR',
  darkMode,
  onToggleDarkMode,
  onSignOut,
  onNavigate,
  onToast,
}: HeaderProps) {
  const [searchText, setSearchText] = useState('');
  const [searchCat, setSearchCat] = useState('all');
  const [searchFocused, setSearchFocused] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);
  const mobileSearchWrapRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
      const inDesktopSearch =
        searchWrapRef.current && searchWrapRef.current.contains(e.target as Node);
      const inMobileSearch =
        mobileSearchWrapRef.current && mobileSearchWrapRef.current.contains(e.target as Node);
      if (!inDesktopSearch && !inMobileSearch) {
        setSearchFocused(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (e.key === '/' && !inEditable && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setSearchFocused(false);
        setAccountOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const suggestions = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter((p) => {
        const matchesCat =
          searchCat === 'all' ||
          p.category.toLowerCase() === searchCat.toLowerCase() ||
          p.category.toLowerCase().includes(searchCat.toLowerCase());
        return (
          matchesCat &&
          (p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
        );
      })
      .slice(0, 6);
  }, [products, searchText, searchCat]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    setSearchFocused(false);
    const params = new URLSearchParams();
    if (searchText.trim()) params.set('q', searchText.trim());
    if (searchCat !== 'all') params.set('cat', searchCat);
    const qs = params.toString();
    onNavigate(qs ? `/search?${qs}` : '/shop');
  };

  const firstName = userName ? userName.trim().split(' ')[0] : 'Account';

  const quickNavCategories = [
    { label: 'All Products', path: '/shop', icon: LayoutGrid },
    { label: '₹1 & Under ₹200', path: '/shop?maxPrice=200', icon: Zap },
    { label: 'Electronics', path: '/category/electronics', icon: Smartphone },
    { label: 'Fashion', path: '/category/fashion', icon: Shirt },
    { label: 'Home', path: '/category/home', icon: Home },
    { label: 'Books', path: '/category/books', icon: BookOpen },
    { label: 'Accessories', path: '/category/accessories', icon: Glasses },
    { label: 'Beauty', path: '/category/beauty', icon: Sparkles },
    { label: 'Sports', path: '/category/sports', icon: Dumbbell },
    { label: 'Toys', path: '/category/toys', icon: Gamepad2 },
    { label: 'Grocery', path: '/category/grocery', icon: Apple },
    { label: 'Offers', path: '/coupons', icon: BadgePercent },
    { label: 'Resell & Earn', path: '/resell', icon: TrendingUp },
    { label: 'Branches', path: '/branches', icon: Store },
    { label: 'Help Center', path: '/help-center', icon: Headphones },
  ];

  const isNavItemActive = (itemPath: string) => {
    const basePath = currentPath.split('?')[0];
    if (itemPath === '/shop?maxPrice=200') {
      return currentPath === '/shop?maxPrice=200' || currentPath === '/shop?maxPrice=1';
    }
    if (itemPath === '/shop') {
      return currentPath === '/shop';
    }
    return basePath === itemPath;
  };

  const handleMobileNav = (target: string) => {
    setMobileMenuOpen(false);
    onNavigate(target);
  };

  return (
    <>
      <header className="sticky top-0 z-30 shadow-[0_2px_16px_rgba(15,23,42,0.12)]">
        {/* Main glassmorphic deep-blue navbar */}
        <div className="bg-[#1E3A8A]/94 dark:bg-[#0F172A]/90 kartx-glass border-b border-white/10 text-white transition-colors duration-300">
          <div className="max-w-[1280px] mx-auto px-3 sm:px-5 h-16 flex items-center gap-2 sm:gap-4">
            {/* Mobile Hamburger Trigger */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="md:hidden p-2 rounded-[10px] hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Animated Kartx Logo Mark */}
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              type="button"
              onClick={() => onNavigate('/')}
              className="flex items-center gap-2 px-1.5 py-1 rounded-[10px] hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <span className="w-8 h-8 rounded-[9px] bg-gradient-to-br from-[#F97316] to-amber-500 flex items-center justify-center shadow-md shadow-orange-500/30">
                <ShoppingBag className="w-4 h-4 text-white" />
              </span>
              <span className="flex flex-col items-start leading-none">
                <span className="font-display text-xl font-extrabold tracking-tight">
                  Kart<span className="text-[#F97316]">x</span>
                </span>
                <span className="hidden sm:block text-[9px] font-medium text-blue-200 tracking-wider uppercase">
                  India
                </span>
              </span>
            </motion.button>

            {/* Search bar with Category Dropdown & Instant Suggestions */}
            <div ref={searchWrapRef} className="hidden sm:block relative flex-1 min-w-0 max-w-2xl">
              <form
                onSubmit={handleSearch}
                className="flex h-10 rounded-[12px] overflow-hidden bg-white dark:bg-[#1E293B] text-[#1F2937] dark:text-[#F1F5F9] border border-white/20 dark:border-slate-700 focus-within:ring-2 focus-within:ring-[#F97316] focus-within:border-[#F97316] shadow-[0_2px_10px_rgba(15,23,42,0.16)] transition-all"
              >
                <select
                  value={searchCat}
                  onChange={(e) => setSearchCat(e.target.value)}
                  aria-label="Search category"
                  className="hidden md:block bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700/80 border-r border-[#E5E7EB] dark:border-[#334155] px-3 text-xs font-bold text-[#1F2937] dark:text-slate-100 focus:outline-none cursor-pointer max-w-[136px] transition-colors"
                >
                  <option value="all">All</option>
                  {categories.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchText}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setSearchText(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder="Search headphones, watches, shoes, books..."
                  className="flex-1 min-w-0 px-3.5 text-sm bg-transparent text-[#1F2937] dark:text-[#F1F5F9] placeholder:text-[#6B7280] dark:placeholder:text-[#94A3B8] focus:outline-none"
                />
                <div className="flex items-center gap-1 pr-1.5">
                  {searchText ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchText('');
                        searchInputRef.current?.focus();
                      }}
                      aria-label="Clear search"
                      className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#1F2937] hover:bg-slate-100 dark:hover:bg-slate-700 dark:hover:text-white cursor-pointer transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-semibold text-[#6B7280] dark:text-[#94A3B8] bg-slate-100 dark:bg-slate-800 border border-[#E5E7EB] dark:border-[#334155] rounded">
                      /
                    </kbd>
                  )}
                  <VoiceSearchButton
                    onResult={(text) => {
                      setSearchText(text);
                      setSearchFocused(false);
                      onNavigate(`/search?q=${encodeURIComponent(text)}`);
                    }}
                    onError={(err) => onToast?.(err, 'error')}
                  />
                </div>
                <button
                  type="submit"
                  aria-label="Search Kartx"
                  className="px-4 md:px-5 bg-gradient-to-r from-[#F97316] to-orange-600 hover:from-orange-500 hover:to-[#EA580C] active:scale-[0.97] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] transition-all cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Search className="w-4 h-4 shrink-0" />
                  <span className="hidden md:inline">Search</span>
                </button>
              </form>

              {/* Instant Search Suggestions Dropdown */}
              <AnimatePresence>
                {searchFocused && searchText.trim().length >= 1 && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.99 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.99 }}
                    transition={{ duration: 0.16, ease: 'easeOut' }}
                    className="kartx-drawer-in absolute left-0 right-0 mt-2 rounded-2xl bg-white dark:bg-[#1E293B] border border-[#E5E7EB] dark:border-[#334155] shadow-2xl overflow-hidden z-50 text-[#1F2937] dark:text-[#F1F5F9]"
                  >
                    {suggestions.length === 0 ? (
                      <div className="px-4 py-4 flex items-center justify-between gap-3">
                        <span className="text-xs text-[#6B7280] dark:text-[#94A3B8]">
                          No instant matches for &ldquo;{searchText.trim()}&rdquo;.
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSearchFocused(false);
                            onNavigate(`/search?q=${encodeURIComponent(searchText.trim())}`);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172D6B] text-white text-xs font-bold whitespace-nowrap cursor-pointer active:scale-[0.97] transition"
                        >
                          Search all
                        </button>
                      </div>
                    ) : (
                      <div className="py-1.5">
                        <div className="px-3.5 py-1.5 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280] dark:text-[#94A3B8]">
                            Top matches
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setSearchFocused(false);
                              const qs = new URLSearchParams();
                              qs.set('q', searchText.trim());
                              if (searchCat !== 'all') qs.set('cat', searchCat);
                              onNavigate(`/search?${qs.toString()}`);
                            }}
                            className="text-[11px] font-bold text-[#F97316] hover:underline cursor-pointer"
                          >
                            View all results
                          </button>
                        </div>
                        {suggestions.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setSearchFocused(false);
                              onNavigate(`/product/${item.id}`);
                            }}
                            className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors text-left cursor-pointer"
                          >
                            <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0">
                              <ProductMedia imageUrl={item.imageUrl} alt={item.name} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold truncate">{item.name}</p>
                              <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                                {item.category}
                              </p>
                            </div>
                            <span className="text-xs font-bold tabular-nums text-[#1E3A8A] dark:text-[#0EA5E9] shrink-0">
                              {formatMoney(item.price, currency)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Right actions */}
            <div className="ml-auto flex items-center gap-1 sm:gap-2">
              {/* Rotating Dark Mode Toggle */}
              <button
                type="button"
                onClick={onToggleDarkMode}
                aria-label="Toggle dark mode"
                title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                className="p-2 rounded-[10px] hover:bg-white/10 transition-colors cursor-pointer relative overflow-hidden"
              >
                <motion.span
                  key={darkMode ? 'sun' : 'moon'}
                  initial={{ rotate: -90, opacity: 0, scale: 0.7 }}
                  animate={{ rotate: 0, opacity: 1, scale: 1 }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  className="block"
                >
                  {darkMode ? (
                    <Sun className="w-4 h-4 text-amber-300" />
                  ) : (
                    <Moon className="w-4 h-4 text-blue-100" />
                  )}
                </motion.span>
              </button>

              {/* Account Dropdown */}
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  aria-label={isSignedIn ? `Account menu for ${firstName}` : 'Sign in to your account'}
                  aria-expanded={isSignedIn ? accountOpen : undefined}
                  aria-haspopup={isSignedIn ? 'menu' : undefined}
                  onClick={() => (isSignedIn ? setAccountOpen((o) => !o) : onNavigate('/login'))}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] hover:bg-white/10 transition-colors text-left cursor-pointer whitespace-nowrap"
                >
                  <User className="w-4 h-4 sm:hidden" />
                  <div className="hidden sm:block leading-tight">
                    <p className="text-[10px] text-blue-200">
                      {isSignedIn ? `Hello, ${firstName}` : 'Hello, sign in'}
                    </p>
                    <p className="text-xs font-bold flex items-center gap-0.5">
                      <span>Account</span>
                      {isSignedIn && (
                        <ChevronDown
                          className={`w-3 h-3 transition-transform duration-200 ${accountOpen ? 'rotate-180' : ''}`}
                        />
                      )}
                    </p>
                  </div>
                </button>

                <AnimatePresence>
                  {accountOpen && isSignedIn && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.96 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      className="absolute right-0 mt-2 w-56 rounded-2xl bg-white dark:bg-[#1E293B] border border-[#E5E7EB] dark:border-[#334155] text-[#1F2937] dark:text-[#F1F5F9] shadow-2xl py-2 z-50"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setAccountOpen(false);
                          onNavigate('/profile');
                        }}
                        className="w-full px-4 py-2.5 text-left text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800/80 flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <User className="w-4 h-4 text-[#1E3A8A] dark:text-[#0EA5E9]" />
                        <span>Profile &amp; Rewards</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAccountOpen(false);
                          onNavigate('/portal');
                        }}
                        className="w-full px-4 py-2.5 text-left text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800/80 flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <UserCheck className="w-4 h-4 text-indigo-600 dark:text-sky-400" />
                        <span>Firebase Data Portal</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAccountOpen(false);
                          onNavigate('/database');
                        }}
                        className="w-full px-4 py-2.5 text-left text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800/80 flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <Database className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>Supabase DB Console</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAccountOpen(false);
                          onNavigate('/compare');
                        }}
                        className="w-full px-4 py-2.5 text-left text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800/80 flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <ArrowLeftRight className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                        <span>Compare Products</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAccountOpen(false);
                          onNavigate('/wishlist');
                        }}
                        className="w-full px-4 py-2.5 text-left text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800/80 flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <Heart className="w-4 h-4 text-[#F97316]" />
                        <span>Wishlist</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAccountOpen(false);
                          onNavigate('/addresses');
                        }}
                        className="w-full px-4 py-2.5 text-left text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800/80 flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <MapPin className="w-4 h-4 text-[#0EA5E9]" />
                        <span>Saved Addresses</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAccountOpen(false);
                          onNavigate('/help-center');
                        }}
                        className="w-full px-4 py-2.5 text-left text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800/80 flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <Headphones className="w-4 h-4 text-[#16A34A]" />
                        <span>Help Center</span>
                      </button>
                      <div className="my-1.5 border-t border-[#E5E7EB] dark:border-[#334155]" />
                      <button
                        type="button"
                        onClick={() => {
                          setAccountOpen(false);
                          onSignOut();
                        }}
                        className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-2.5 cursor-pointer transition-colors"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Sign Out</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Orders */}
              <button
                type="button"
                onClick={() => onNavigate('/orders')}
                className={`hidden md:flex flex-col items-start leading-tight px-2.5 py-1.5 rounded-[10px] hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap ${
                  currentPath.split('?')[0] === '/orders' || currentPath.startsWith('/track/') ? 'bg-white/15' : ''
                }`}
              >
                <span className="text-[10px] text-blue-200">Returns</span>
                <span className="text-xs font-bold flex items-center gap-1">
                  <Package className="w-3 h-3" />
                  <span>&amp; Orders</span>
                </span>
              </button>

              {/* Spring Cart Badge */}
              <motion.button
                key={cartCount}
                initial={cartCount > 0 ? { scale: 1.18 } : false}
                animate={{ scale: 1 }}
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 460, damping: 16 }}
                type="button"
                onClick={() => onNavigate('/cart')}
                aria-label={`Shopping cart with ${cartCount} items`}
                className="relative flex items-center gap-1.5 px-3 py-2 rounded-[10px] bg-gradient-to-r from-[#F97316] to-orange-600 hover:shadow-[0_6px_20px_rgba(249,115,22,0.4)] text-white font-bold text-xs transition-shadow whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShoppingCart className="w-4 h-4" />
                <span className="tabular-nums">{cartCount}</span>
                <span className="hidden lg:inline">Cart</span>
              </motion.button>
            </div>
          </div>

          {/* Mobile Search Row with Clear Button & Instant Suggestions */}
          <div ref={mobileSearchWrapRef} className="sm:hidden relative px-3 pb-2.5">
            <form onSubmit={handleSearch}>
              <div className="flex h-10 rounded-[12px] overflow-hidden bg-white dark:bg-[#1E293B] text-[#1F2937] dark:text-[#F1F5F9] border border-white/20 dark:border-slate-700 focus-within:ring-2 focus-within:ring-[#F97316] shadow-inner transition-all">
                <input
                  type="search"
                  value={searchText}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setSearchText(e.target.value);
                    setSearchFocused(true);
                  }}
                  placeholder="Search Kartx products..."
                  className="flex-1 min-w-0 px-3.5 text-sm bg-transparent focus:outline-none"
                />
                {searchText && (
                  <button
                    type="button"
                    onClick={() => setSearchText('')}
                    aria-label="Clear mobile search"
                    className="px-2 text-[#6B7280] hover:text-[#1F2937] dark:hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="submit"
                  aria-label="Search"
                  className="px-4 bg-gradient-to-r from-[#F97316] to-orange-600 hover:from-orange-500 hover:to-[#EA580C] active:scale-[0.97] text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer transition-all shrink-0 whitespace-nowrap"
                >
                  <Search className="w-4 h-4" />
                  <span>Search</span>
                </button>
              </div>
            </form>
            <AnimatePresence>
              {searchFocused && searchText.trim().length >= 1 && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className="kartx-drawer-in absolute left-3 right-3 mt-1.5 rounded-2xl bg-white dark:bg-[#1E293B] border border-[#E5E7EB] dark:border-[#334155] shadow-2xl overflow-hidden z-50 text-[#1F2937] dark:text-[#F1F5F9]"
                >
                  {suggestions.length === 0 ? (
                    <div className="px-3.5 py-3 flex items-center justify-between gap-2">
                      <span className="text-xs text-[#6B7280] dark:text-[#94A3B8] truncate">
                        Search &ldquo;{searchText.trim()}&rdquo;
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchFocused(false);
                          onNavigate(`/search?q=${encodeURIComponent(searchText.trim())}`);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] text-white text-xs font-bold shrink-0 cursor-pointer"
                      >
                        Go
                      </button>
                    </div>
                  ) : (
                    <div className="py-1">
                      {suggestions.slice(0, 5).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSearchFocused(false);
                            onNavigate(`/product/${item.id}`);
                          }}
                          className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-left cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0">
                            <ProductMedia imageUrl={item.imageUrl} alt={item.name} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold truncate">{item.name}</p>
                            <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                              {item.category}
                            </p>
                          </div>
                          <span className="text-xs font-bold tabular-nums text-[#1E3A8A] dark:text-[#0EA5E9] shrink-0">
                            {formatMoney(item.price, currency)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Sub-navigation bar */}
        <nav
          aria-label="Store categories"
          className="hidden sm:block bg-[#162B66]/95 dark:bg-[#1E293B]/95 kartx-glass text-white/90 text-xs font-semibold overflow-x-auto no-scrollbar border-b border-white/10"
        >
          <div className="max-w-[1280px] mx-auto px-4 sm:px-5 h-11 flex items-center gap-1.5">
            {quickNavCategories.map((item) => {
              const Icon = item.icon;
              const active = isNavItemActive(item.path);
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => onNavigate(item.path)}
                  className={`relative whitespace-nowrap shrink-0 cursor-pointer h-8 px-3 rounded-[9px] inline-flex items-center gap-1.5 border transition-all active:scale-[0.96] ${
                    active
                      ? 'text-white bg-[#F97316]/25 border-[#F97316]/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]'
                      : 'border-white/10 hover:border-white/30 hover:text-white hover:bg-white/12'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#F97316]' : 'text-blue-200/90'}`}
                  />
                  <span>{item.label}</span>
                  {active && (
                    <motion.span
                      layoutId="kartx-subnav-indicator"
                      className="absolute -bottom-[5px] left-2 right-2 h-0.5 bg-[#F97316] rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Mobile Slide-In Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 md:hidden bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          >
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-72 max-w-[82vw] h-full bg-white dark:bg-[#0F172A] text-[#1F2937] dark:text-[#F1F5F9] shadow-2xl flex flex-col"
            >
              <div className="px-5 py-4 bg-gradient-to-r from-[#1E3A8A] to-indigo-700 text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-[#F97316]" />
                  <span className="font-display text-lg font-extrabold tracking-tight">
                    Kart<span className="text-[#F97316]">x</span>
                  </span>
                </div>
                <motion.button
                  whileHover={{ rotate: 90 }}
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </motion.button>
              </div>
              <div className="flex-1 overflow-y-auto py-3 px-3 space-y-1">
                <p className="px-3 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-[#6B7280] dark:text-[#94A3B8]">
                  Browse
                </p>
                {quickNavCategories.map((item) => {
                  const Icon = item.icon;
                  const active = isNavItemActive(item.path);
                  return (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => handleMobileNav(item.path)}
                      className={`w-full px-3 py-2.5 rounded-[10px] text-left text-sm font-semibold transition-colors cursor-pointer flex items-center gap-2.5 ${
                        active
                          ? 'bg-[#1E3A8A]/10 text-[#1E3A8A] dark:bg-blue-500/20 dark:text-[#0EA5E9]'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#F97316]' : 'text-[#6B7280] dark:text-[#94A3B8]'}`} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
                <div className="my-2 border-t border-[#E5E7EB] dark:border-[#334155]" />
                <p className="px-3 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-[#6B7280] dark:text-[#94A3B8]">
                  Account
                </p>
                <button
                  type="button"
                  onClick={() => handleMobileNav(isSignedIn ? '/profile' : '/login')}
                  className="w-full px-3 py-2.5 rounded-[10px] text-left text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                >
                  <User className="w-4 h-4 text-[#1E3A8A] dark:text-[#0EA5E9]" />
                  <span>{isSignedIn ? `Profile (${firstName})` : 'Sign In'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleMobileNav('/portal')}
                  className="w-full px-3 py-2.5 rounded-[10px] text-left text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                >
                  <UserCheck className="w-4 h-4 text-indigo-600 dark:text-sky-400" />
                  <span>Firebase Data Portal</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleMobileNav('/database')}
                  className="w-full px-3 py-2.5 rounded-[10px] text-left text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                >
                  <Database className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Supabase DB Console</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleMobileNav('/orders')}
                  className="w-full px-3 py-2.5 rounded-[10px] text-left text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                >
                  <Package className="w-4 h-4 text-[#F97316]" />
                  <span>Returns &amp; Orders</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleMobileNav('/wishlist')}
                  className="w-full px-3 py-2.5 rounded-[10px] text-left text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
                >
                  <Heart className="w-4 h-4 text-rose-500" />
                  <span>Wishlist</span>
                </button>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
