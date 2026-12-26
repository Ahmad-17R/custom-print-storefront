import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import './App.css'
import { AuthProvider } from './context/AuthContext'
import { CartProvider } from './context/CartContext'
import { AuthCallbackPage }    from './customer/pages/AuthCallbackPage'
import { EditorPage }          from './customer/pages/EditorPage'
import { DesignReviewPage }    from './customer/pages/DesignReviewPage'
import { HomePage }            from './customer/pages/HomePage'
import { CatalogPage }         from './customer/pages/CatalogPage'
import { ProductDetailPage }   from './customer/pages/ProductDetailPage'
import { CartPage }            from './customer/pages/CartPage'
import { LoginPage }           from './customer/pages/LoginPage'
import { SignupPage }          from './customer/pages/SignupPage'
import { ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage } from './customer/pages/AccountEmailPages'
import { ContactPage }         from './customer/pages/ContactPage'
import { InfoPage }            from './customer/pages/InfoPage'
import { CheckoutPage }        from './customer/pages/CheckoutPage'
import { OrderConfirmationPage }from './customer/pages/OrderConfirmationPage'
import { MyOrdersPage }        from './customer/pages/MyOrdersPage'
import { AccountPage }         from './customer/pages/AccountPage'
import { OrderDetailPage }     from './customer/pages/OrderDetailPage'

import Navbar  from './shared/components/Navbar'
import Footer  from './shared/components/Footer'

// Loaded only when someone opens /admin, so shoppers don't download the back office
const AdminApp = lazy(() => import('./admin/AdminApp'))

const FULLSCREEN_PATHS = [
  '/editor', '/review', '/login', '/signup', '/auth/callback', '/admin',
  '/checkout', '/orders', '/forgot-password', '/reset-password', '/verify-email',
]

function Layout() {
  const { pathname } = useLocation()
  const isFullscreen = pathname === '/' || FULLSCREEN_PATHS.some(p => pathname.startsWith(p))

  if (isFullscreen) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <Routes>
          <Route path="/"                      element={<HomePage />} />
          <Route path="/editor"                element={<EditorPage />} />
          <Route path="/review"                element={<DesignReviewPage />} />
          <Route path="/login"                 element={<LoginPage />} />
          <Route path="/signup"                element={<SignupPage />} />
          <Route path="/auth/callback"         element={<AuthCallbackPage />} />
          <Route path="/forgot-password"       element={<ForgotPasswordPage />} />
          <Route path="/reset-password"        element={<ResetPasswordPage />} />
          <Route path="/verify-email"          element={<VerifyEmailPage />} />
          <Route path="/checkout"              element={<CheckoutPage />} />
          <Route path="/orders/:id/confirmation" element={<OrderConfirmationPage />} />
          <Route path="/orders/:id"            element={<OrderDetailPage />} />
          <Route path="/orders"                element={<MyOrdersPage />} />
          <Route path="/account"               element={<AccountPage />} />

          <Route path="/admin/*" element={<Suspense fallback={<div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#94A3B8' }}>Loading…</div>}><AdminApp /></Suspense>} />
        </Routes>
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Navbar />
      <main style={{ flex: 1, paddingTop: 64 }}>
        <Routes>
          <Route path="/"                element={<HomePage />} />
          <Route path="/catalog"         element={<CatalogPage />} />
          <Route path="/products/:slug"  element={<ProductDetailPage />} />
          <Route path="/cart"            element={<CartPage />} />
          <Route path="/account"         element={<AccountPage />} />
          <Route path="/contact"         element={<ContactPage />} />
          <Route path="/info/:page"      element={<InfoPage />} />
          <Route path="/products"        element={<Navigate to="/catalog" replace />} />
          <Route path="*"                element={<HomePage />} />
        </Routes>
      </main>
      <Footer />
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <CartProvider>
          <Layout />
        </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
