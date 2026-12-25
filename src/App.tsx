import { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { AmbientBackground } from './components/AmbientBackground.tsx';
import { ChatWidget } from './components/ChatWidget.tsx';
import { Footer } from './components/Footer.tsx';
import { Header } from './components/Header.tsx';
import { PageTransition } from './components/MotionPrimitives.tsx';
import { AppProvider, useApp } from './lib/context.tsx';
import { logOut } from './lib/firebase.ts';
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
import { BranchesPage } from './pages/BranchesPage.tsx';
import { CartPage } from './pages/CartPage.tsx';
import { CatalogPage, ComparePage } from './pages/CatalogPages.tsx';
import { CheckoutPage } from './pages/CheckoutPage.tsx';
import { HelpCenterPage } from './pages/HelpCenterPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { ResellPage } from './pages/ResellPage.tsx';
import {
  AboutPage,
  ContactPage,
  FaqPage,
  NotFoundPage,
} from './pages/InfoPages.tsx';
import { OrderConfirmationPage } from './pages/OrderConfirmationPage.tsx';
import { OrdersPage } from './pages/OrdersPage.tsx';
import { PolicyPage } from './pages/PolicyPages.tsx';
import { ProductDetailPage } from './pages/ProductDetailPage.tsx';
import { TrackingPage } from './pages/TrackingPage.tsx';
import type { Order } from './types.ts';

function KartxRouter() {
  const {
    path,
    navigate,
    cartCount,
    firebaseUser,
    exitGuestMode,
    profile,
    categories,
    allProducts,
    currency,
    darkMode,
    adminToken,
    toggleCurrency,
    toggleDarkMode,
    showToast,
  } = useApp();
  const [lastOrder, setLastOrder] = useState<Order | null>(null);

  const renderPage = () => {
    // Public routes — always visible instantly before and after login
    if (path === '/') return <HomePage />;
    if (path === '/shop') return <CatalogPage mode="shop" />;
    if (path === '/search') return <CatalogPage mode="search" />;
    if (path === '/compare') return <ComparePage />;
    if (path === '/resell') return <ResellPage />;
    if (path === '/branches') return <BranchesPage />;

    const categoryMatch = path.match(/^\/category\/([^/]+)$/);
    if (categoryMatch) {
      return <CatalogPage mode="category" categorySlug={categoryMatch[1]} />;
    }

    const productMatch = path.match(/^\/product\/(\d+)$/);
    if (productMatch) {
      return <ProductDetailPage productId={Number(productMatch[1])} />;
    }

    if (path === '/login') return <LoginPage />;
    if (path === '/forgot-password') return <ForgotPasswordPage />;
    if (path === '/about') return <AboutPage />;
    if (path === '/faq') return <FaqPage />;
    if (path === '/contact') return <ContactPage />;
    if (path === '/privacy-policy' || path === '/privacy') {
      return <PolicyPage slug="privacy-policy" />;
    }
    if (path === '/terms') return <PolicyPage slug="terms" />;
    if (path === '/shipping-policy') return <PolicyPage slug="shipping-policy" />;
    if (path === '/refund-policy') return <PolicyPage slug="refund-policy" />;
    if (path === '/cookie-policy') return <PolicyPage slug="cookie-policy" />;
    if (path === '/admin') return <AdminPage />;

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

    return <NotFoundPage />;
  };

  return (
    <div className="relative min-h-screen flex flex-col text-[#1F2937] dark:text-[#F1F5F9] transition-colors duration-300">
      <AmbientBackground />
      <div className="relative z-10 flex flex-col flex-1">
        <Header
          currentPath={path}
          cartCount={cartCount}
          isSignedIn={Boolean(firebaseUser)}
          userName={profile?.displayName ?? firebaseUser?.displayName ?? firebaseUser?.email}
          categories={categories}
          products={allProducts}
          currency={currency}
          darkMode={darkMode}
          onToggleDarkMode={toggleDarkMode}
          onSignOut={async () => {
            await logOut();
            exitGuestMode();
            showToast('Signed out. You can still browse all products.', 'info');
            navigate('/');
          }}
          onNavigate={navigate}
          onToast={showToast}
        />

        <main className="flex-1">
          <AnimatePresence mode="wait">
            <PageTransition routeKey={path}>{renderPage()}</PageTransition>
          </AnimatePresence>
        </main>

        <Footer
          currency={currency}
          darkMode={darkMode}
          isAdmin={Boolean(adminToken)}
          onToggleCurrency={toggleCurrency}
          onToggleDarkMode={toggleDarkMode}
          onNavigate={navigate}
        />
      </div>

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
