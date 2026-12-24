import { motion } from 'framer-motion';

interface HeaderProps {
  currentPath: string;
  cartCount: number;
  isSignedIn: boolean;
  onNavigate: (path: string) => void;
}

export function Header({ currentPath, cartCount, isSignedIn, onNavigate }: HeaderProps) {
  const linkClass = (active: boolean) =>
    `whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#1E3A8A] dark:hover:text-blue-400 ${
      active
        ? 'text-[#1E3A8A] dark:text-blue-400 underline underline-offset-8 decoration-[#F97316] decoration-2'
        : ''
    }`;

  return (
    <header className="sticky top-0 z-30 bg-[#F9FAFB]/95 dark:bg-[#0B1220]/95 backdrop-blur-md border-b border-gray-200 dark:border-slate-800 transition-colors">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="font-display text-xl font-extrabold tracking-tight text-[#1E3A8A] dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          Kartx
        </button>

        {/* Zone 2: 4 clean single-line nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-8 text-sm font-medium text-gray-600 dark:text-slate-300"
        >
          <button
            type="button"
            onClick={() => onNavigate('/shop')}
            className={linkClass(
              currentPath === '/shop' ||
                currentPath.startsWith('/category/') ||
                currentPath.startsWith('/search'),
            )}
          >
            Shop
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/orders')}
            className={linkClass(
              currentPath === '/orders' || currentPath.startsWith('/track/'),
            )}
          >
            Orders
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/coupons')}
            className={linkClass(currentPath === '/coupons')}
          >
            Offers
          </button>
          <button
            type="button"
            onClick={() => onNavigate(isSignedIn ? '/profile' : '/login')}
            className={linkClass(
              currentPath === '/login' ||
                currentPath === '/profile' ||
                currentPath === '/wishlist' ||
                currentPath === '/addresses' ||
                currentPath === '/notifications' ||
                currentPath === '/admin',
            )}
          >
            {isSignedIn ? 'Account' : 'Sign In'}
          </button>
        </nav>

        {/* Zone 3: Single primary action with animated badge pop */}
        <motion.button
          key={cartCount}
          initial={cartCount > 0 ? { scale: 1.12 } : false}
          animate={{ scale: 1 }}
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 420, damping: 20 }}
          type="button"
          onClick={() => onNavigate('/cart')}
          className="px-4 py-2 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer shadow-sm hover:shadow-md"
        >
          {cartCount > 0 ? `Bag (${cartCount})` : 'Bag'}
        </motion.button>
      </div>
    </header>
  );
}
