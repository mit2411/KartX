import { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { ChatWidget } from './components/ChatWidget.tsx';
import { Footer } from './components/Footer.tsx';
import { Header } from './components/Header.tsx';
import { PageTransition } from './components/MotionPrimitives.tsx';
import { AppProvider, useApp } from './lib/context.tsx';
import { OfflineIndicator } from './lib/pwa.tsx';
import {
  AddressesPage,
  CouponsPage,
  NotificationsPage,
  ReviewsHubPage,
  WishlistPage,
} from './pages/AccountPages.tsx';
import { AdminPage } from './pages/AdminPage.tsx';
import { ForgotPasswordPage, LoginPage, ProfilePage } from './pages/AuthPages.tsx';
import { CartPage } from './pages/CartPage.tsx';
import { CatalogPage, ComparePage } from './pages/CatalogPages.tsx';
import { CheckoutPage } from './pages/CheckoutPage.tsx';
import { HelpCenterPage } from './pages/HelpCenterPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import {
  AboutPage,
  ContactPage,
  FaqPage,
  NotFoundPage,
  PrivacyPage,
  TermsPage,
} from './pages/InfoPages.tsx';
import { OrderConfirmationPage } from './pages/OrderConfirmationPage.tsx';
import { OrdersPage } from './pages/OrdersPage.tsx';
import { ProductDetailPage } from './pages/ProductDetailPage.tsx';
import { TrackingPage } from './pages/TrackingPage.tsx';
import type { Order } from './types.ts';

function KartxRouter() {
  const {
    path,
    navigate,
    cartCount,
    firebaseUser,
    authReady,
    guestMode,
    profile,
    currency,
    darkMode,
    adminToken,
    toggleCurrency,
    toggleDarkMode,
  } = useApp();
  const [lastOrder, setLastOrder] = useState<Order | null>(null);

  // First-visit dedicated Login/Signup landing page (with Continue as Guest option)
  if (authReady && !firebaseUser && !guestMode && path === '/') {
    return (
      <>
        <LoginPage isLanding />
        <OfflineIndicator />
      </>
    );
  }

  const renderPage = () => {
    if (path === '/') return <HomePage />;
    if (path === '/shop') return <CatalogPage mode="shop" />;
    if (path === '/search') return <CatalogPage mode="search" />;
    if (path === '/compare') return <ComparePage />;

    const categoryMatch = path.match(/^\/category\/([^/]+)$/);
    if (categoryMatch) return <CatalogPage mode="category" categorySlug={categoryMatch[1]} />;

    const productMatch = path.match(/^\/product\/(\d+)$/);
    if (productMatch) return <ProductDetailPage productId={Number(productMatch[1])} />;

    if (path === '/cart') return <CartPage />;
    if (path === '/checkout') {
      return (
        <CheckoutPage
          onConfirmed={(order) => {
            setLastOrder(order);
            navigate(`/order-confirmation/${order.id}`);
          }}
        />
      );
    }

    const confirmMatch = path.match(/^\/order-confirmation\/(\d+)$/);
    if (confirmMatch) {
      return (
        <OrderConfirmationPage
          orderId={Number(confirmMatch[1])}
          initialOrder={lastOrder}
        />
      );
    }

    if (path === '/login') return <LoginPage />;
    if (path === '/forgot-password') return <ForgotPasswordPage />;
    if (path === '/profile') return <ProfilePage />;
    if (path === '/orders') return <OrdersPage />;

    const trackMatch = path.match(/^\/track\/([^/]+)$/);
    if (trackMatch) return <TrackingPage trackingId={trackMatch[1]} />;

    if (path === '/wishlist') return <WishlistPage />;
    if (path === '/addresses') return <AddressesPage />;
    if (path === '/notifications') return <NotificationsPage />;
    if (path === '/reviews') return <ReviewsHubPage />;
    if (path === '/coupons') return <CouponsPage />;
    if (path === '/help-center') return <HelpCenterPage />;
    if (path === '/contact') return <ContactPage />;
    if (path === '/about') return <AboutPage />;
    if (path === '/faq') return <FaqPage />;
    if (path === '/privacy') return <PrivacyPage />;
    if (path === '/terms') return <TermsPage />;
    if (path === '/admin') return <AdminPage />;

    return <NotFoundPage />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F9FAFB] dark:bg-[#0B1220] text-[#1F2937] dark:text-[#E5E7EB]">
      <Header
        currentPath={path}
        cartCount={cartCount}
        isSignedIn={Boolean(firebaseUser)}
        onNavigate={navigate}
      />

      {/* Non-sticky mobile secondary navigation keeping Top Bar single-row */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden border-b border-gray-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] px-4 py-2.5 flex items-center gap-6 text-sm font-medium text-gray-600 dark:text-slate-300 overflow-x-auto"
      >
        <button type="button" onClick={() => navigate('/shop')} className="whitespace-nowrap shrink-0 cursor-pointer">Shop</button>
        <button type="button" onClick={() => navigate('/orders')} className="whitespace-nowrap shrink-0 cursor-pointer">Orders</button>
        <button type="button" onClick={() => navigate('/help-center')} className="whitespace-nowrap shrink-0 cursor-pointer">Help Center</button>
        <button type="button" onClick={() => navigate(firebaseUser ? '/profile' : '/login')} className="whitespace-nowrap shrink-0 cursor-pointer">
          {firebaseUser ? 'Account' : 'Sign In'}
        </button>
      </nav>

      <main className="flex-1">
        <AnimatePresence mode="wait">
          <PageTransition routeKey={path}>{renderPage()}</PageTransition>
        </AnimatePresence>
      </main>

      <Footer
        currency={currency}
        darkMode={darkMode}
        isAdmin={profile?.role === 'admin' || Boolean(adminToken)}
        onToggleCurrency={toggleCurrency}
        onToggleDarkMode={toggleDarkMode}
        onNavigate={navigate}
      />

      <ChatWidget onNavigate={navigate} />
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <KartxRouter />
    </AppProvider>
  );
}
