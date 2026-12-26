import { Suspense, lazy, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { AmbientBackground } from './components/AmbientBackground.tsx';
import { ChatWidget } from './components/ChatWidget.tsx';
import { Footer } from './components/Footer.tsx';
import { Header } from './components/Header.tsx';
import { PageTransition } from './components/MotionPrimitives.tsx';
import { AppProvider, useApp } from './lib/context.tsx';
import { logOut } from './lib/firebase.ts';
import { OfflineIndicator } from './lib/pwa.tsx';
import { HomePage } from './pages/HomePage.tsx';
import type { Order } from './types.ts';

const AdminPage = lazy(() => import('./pages/AdminPage.tsx').then((m) => ({ default: m.AdminPage })));
const BranchesPage = lazy(() => import('./pages/BranchesPage.tsx').then((m) => ({ default: m.BranchesPage })));
const CartPage = lazy(() => import('./pages/CartPage.tsx').then((m) => ({ default: m.CartPage })));
const CatalogPage = lazy(() => import('./pages/CatalogPages.tsx').then((m) => ({ default: m.CatalogPage })));
const ComparePage = lazy(() => import('./pages/CatalogPages.tsx').then((m) => ({ default: m.ComparePage })));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage.tsx').then((m) => ({ default: m.CheckoutPage })));
const HelpCenterPage = lazy(() => import('./pages/HelpCenterPage.tsx').then((m) => ({ default: m.HelpCenterPage })));
const ResellPage = lazy(() => import('./pages/ResellPage.tsx').then((m) => ({ default: m.ResellPage })));
const OrderConfirmationPage = lazy(() =>
  import('./pages/OrderConfirmationPage.tsx').then((m) => ({ default: m.OrderConfirmationPage })),
);
const OrdersPage = lazy(() => import('./pages/OrdersPage.tsx').then((m) => ({ default: m.OrdersPage })));
const PolicyPage = lazy(() => import('./pages/PolicyPages.tsx').then((m) => ({ default: m.PolicyPage })));
const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage.tsx').then((m) => ({ default: m.ProductDetailPage })),
);
const TrackingPage = lazy(() => import('./pages/TrackingPage.tsx').then((m) => ({ default: m.TrackingPage })));
const LoginPage = lazy(() => import('./pages/AuthPages.tsx').then((m) => ({ default: m.LoginPage })));
const ForgotPasswordPage = lazy(() =>
  import('./pages/AuthPages.tsx').then((m) => ({ default: m.ForgotPasswordPage })),
);
const ProfilePage = lazy(() => import('./pages/AuthPages.tsx').then((m) => ({ default: m.ProfilePage })));
const UserPortalPage = lazy(() => import('./pages/UserPortalPage.tsx').then((m) => ({ default: m.UserPortalPage })));
const AddressesPage = lazy(() => import('./pages/AccountPages.tsx').then((m) => ({ default: m.AddressesPage })));
const CouponsPage = lazy(() => import('./pages/AccountPages.tsx').then((m) => ({ default: m.CouponsPage })));
const NotificationsPage = lazy(() =>
  import('./pages/AccountPages.tsx').then((m) => ({ default: m.NotificationsPage })),
);
const ReviewsHubPage = lazy(() => import('./pages/AccountPages.tsx').then((m) => ({ default: m.ReviewsHubPage })));
const WishlistPage = lazy(() => import('./pages/AccountPages.tsx').then((m) => ({ default: m.WishlistPage })));
const AboutPage = lazy(() => import('./pages/InfoPages.tsx').then((m) => ({ default: m.AboutPage })));
const ContactPage = lazy(() => import('./pages/InfoPages.tsx').then((m) => ({ default: m.ContactPage })));
const FaqPage = lazy(() => import('./pages/InfoPages.tsx').then((m) => ({ default: m.FaqPage })));
const NotFoundPage = lazy(() => import('./pages/InfoPages.tsx').then((m) => ({ default: m.NotFoundPage })));

function RouteFallback() {
  return (
    <div className="min-h-[45vh] flex items-center justify-center">
      <div className="h-8 w-8 rounded-full border-2 border-[#1E3A8A]/20 border-t-[#1E3A8A] animate-spin" />
    </div>
  );
}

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
    if (path === '/admin' || path === '/database' || path === '/supabase') return <AdminPage />;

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
    if (path === '/portal') return <UserPortalPage />;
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
          currentPath={path + (window.location.search || '')}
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
            <PageTransition routeKey={path}>
              <Suspense fallback={<RouteFallback />}>{renderPage()}</Suspense>
            </PageTransition>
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
