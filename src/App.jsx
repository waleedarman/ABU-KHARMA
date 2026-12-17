import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import { AnimatedOutlet, PageTransition } from './components/PageTransition'
import { ProductService } from './services'
import UnsereGeschichte from './pages/UnsereGeschichte/UnsereGeschichte'
import KontoAuswaehlen from './pages/KontoAuswaehlen/KontoAuswaehlen'
import LoginPage from './pages/Auth/LoginPage'
import RegisterB2CPage from './pages/Auth/RegisterB2CPage'
import RegisterB2BPage from './pages/Auth/RegisterB2BPage'
import ForgotPasswordPage from './pages/Auth/ForgotPasswordPage'
import ResetPasswordPage from './pages/Auth/ResetPasswordPage'
import WelcomeGameApp from './pages/WelcomeGame/WelcomeGameApp'
import ShopPage from './pages/Shop/ShopPage'
import ProductDetailPage from './pages/Shop/ProductDetailPage'
import CheckoutPage from './pages/Shop/CheckoutPage'
import CartPage from './pages/Shop/CartPage'
import OrderConfirmationPage from './pages/Shop/OrderConfirmationPage'
import OrderTrackingPage from './pages/Shop/OrderTrackingPage'
import LogisticsDemoPage from './pages/Demo/LogisticsDemoPage'
import AccountPage from './pages/Account/AccountPage'
import DemoB2BLogin from './pages/Demo/DemoB2BLogin'
import DemoAdminLogin from './pages/Demo/DemoAdminLogin'
import AiChatPage from './pages/AiChat/AiChatPage'
import LoyaltyPage from './pages/Loyalty/LoyaltyPage'
import B2BLayout from './pages/B2B/B2BLayout'
import BusinessHomePage from './pages/B2B/BusinessHomePage'
import BusinessDocumentsPage from './pages/B2B/BusinessDocumentsPage'
import BusinessAccountPage from './pages/B2B/BusinessAccountPage'
import ProductInfoPage from './pages/B2B/ProductInfoPage'
import B2BProductDetailPage from './pages/B2B/B2BProductDetailPage'
import BusinessDashboardPage from './pages/B2B/BusinessDashboardPage'
import CommercialRequestPage from './pages/B2B/CommercialRequestPage'
import CommercialOffersPage from './pages/B2B/CommercialOffersPage'
import CommercialOrdersPage from './pages/B2B/CommercialOrdersPage'
import CommercialOrderDetailPage from './pages/B2B/CommercialOrderDetailPage'
import {
  BusinessAgreementsPage,
  BusinessInvoicesPage,
  BusinessShipmentsPage,
} from './pages/B2B/BusinessRecordsPages'
import AdminLayout from './pages/Admin/AdminLayout'
import AdminLoginPage from './pages/Admin/AdminLoginPage'
import AdminOverviewPage from './pages/Admin/AdminOverviewPage'
import AdminB2COrdersPage from './pages/Admin/AdminB2COrdersPage'
import AdminB2BOrdersPage from './pages/Admin/AdminB2BOrdersPage'
import AdminProductsPage from './pages/Admin/AdminProductsPage'
import AdminInventoryPage from './pages/Admin/AdminInventoryPage'
import AdminCustomersPage from './pages/Admin/AdminCustomersPage'
import AdminCompaniesPage from './pages/Admin/AdminCompaniesPage'
import AdminContractsPage from './pages/Admin/AdminContractsPage'
import AdminFinancePage from './pages/Admin/AdminFinancePage'
import AdminLoyaltyPage from './pages/Admin/AdminLoyaltyPage'
import AdminGamePage from './pages/Admin/AdminGamePage'
import AdminAiPage from './pages/Admin/AdminAiPage'
import AdminSettingsPage from './pages/Admin/AdminSettingsPage'
import { isB2CLoggedIn } from './auth/mockAuth'
import './components/Navbar.css'
import './components/Footer.css'
import { SeasonalThemeProvider } from './seasonal/SeasonalThemeContext.jsx'
import SeasonalAnnouncementBar from './seasonal/SeasonalAnnouncementBar'
import IndividualAiLauncher from './components/IndividualAiLauncher'

function MainLayout() {
  return (
    <div className="ak-app">
      <SeasonalAnnouncementBar />
      <Navbar />
      <AnimatedOutlet />
      <Footer />
      <IndividualAiLauncher />
    </div>
  )
}

function NavbarOnlyLayout() {
  return (
    <div className="ak-app">
      <SeasonalAnnouncementBar />
      <Navbar />
      <AnimatedOutlet />
    </div>
  )
}

function PrivatkundenEntry() {
  if (isB2CLoggedIn()) return <Navigate to="/unsere-geschichte" replace />
  return <Navigate to="/anmelden" replace />
}

function ProductDetailRoute() {
  const { slug } = useParams()
  return <ProductDetailPage key={slug} />
}

function App() {
  useEffect(() => {
    ProductService.ensureWarm().catch(() => {})
  }, [])

  return (
    <BrowserRouter>
      <SeasonalThemeProvider>
      <Routes>
        <Route
          path="/willkommensspiel"
          element={<WelcomeGameApp />}
        />
        <Route
          path="/demo-b2b"
          element={
            <PageTransition>
              <DemoB2BLogin />
            </PageTransition>
          }
        />
        <Route
          path="/demo-admin"
          element={
            <PageTransition>
              <DemoAdminLogin />
            </PageTransition>
          }
        />
        <Route path="/onboarding-unternehmen" element={<Navigate to="/unternehmen" replace />} />

        <Route
          path="/admin/anmelden"
          element={
            <PageTransition>
              <AdminLoginPage />
            </PageTransition>
          }
        />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminOverviewPage />} />
          <Route path="bestellungen" element={<AdminB2COrdersPage />} />
          <Route path="b2b-bestellungen" element={<AdminB2BOrdersPage />} />
          <Route path="produkte" element={<AdminProductsPage />} />
          <Route path="bestand" element={<AdminInventoryPage />} />
          <Route path="kunden" element={<AdminCustomersPage />} />
          <Route path="unternehmen" element={<AdminCompaniesPage />} />
          <Route path="vertraege" element={<AdminContractsPage />} />
          <Route path="finanzen" element={<AdminFinancePage />} />
          <Route path="treue" element={<AdminLoyaltyPage />} />
          <Route path="willkommensspiel" element={<AdminGamePage />} />
          <Route path="ki" element={<AdminAiPage />} />
          <Route path="einstellungen" element={<AdminSettingsPage />} />
        </Route>

        <Route element={<NavbarOnlyLayout />}>
          <Route path="/anmelden" element={<LoginPage />} />
          <Route path="/registrieren" element={<Navigate to="/registrieren/privat" replace />} />
          <Route path="/registrieren/privat" element={<RegisterB2CPage />} />
          <Route path="/registrieren/unternehmen" element={<RegisterB2BPage />} />
          <Route path="/passwort-vergessen" element={<ForgotPasswordPage />} />
          <Route path="/passwort-zuruecksetzen" element={<ResetPasswordPage />} />
          <Route path="/konto-auswaehlen" element={<KontoAuswaehlen />} />
          <Route path="/ki-assistent" element={<AiChatPage />} />
        </Route>

        <Route path="/unternehmen" element={<B2BLayout />}>
          <Route index element={<BusinessHomePage />} />
          <Route path="dashboard" element={<BusinessDashboardPage />} />
          <Route path="produkte" element={<ProductInfoPage />} />
          <Route path="produkte/:slug" element={<B2BProductDetailPage />} />
          <Route path="produktinformationen" element={<Navigate to="/unternehmen/produkte" replace />} />
          <Route path="anfrage" element={<CommercialRequestPage />} />
          <Route path="angebote" element={<CommercialOffersPage />} />
          <Route path="auftraege" element={<CommercialOrdersPage />} />
          <Route path="auftraege/:orderId" element={<CommercialOrderDetailPage />} />
          <Route path="dokumente" element={<BusinessDocumentsPage />} />
          <Route path="vereinbarungen" element={<BusinessAgreementsPage />} />
          <Route path="sendungen" element={<BusinessShipmentsPage />} />
          <Route path="rechnungen" element={<BusinessInvoicesPage />} />
          <Route path="grosshandel" element={<Navigate to="/unternehmen/anfrage" replace />} />
          <Route path="bestellen/:slug" element={<Navigate to="/unternehmen/anfrage" replace />} />
          <Route path="kasse" element={<Navigate to="/unternehmen/anfrage" replace />} />
          <Route path="bestaetigung/:orderId" element={<Navigate to="/unternehmen/auftraege" replace />} />
          <Route path="verfolgen/:orderId" element={<Navigate to="/unternehmen/auftraege" replace />} />
          <Route path="konto" element={<BusinessAccountPage />} />
          <Route path="ki-berater" element={<Navigate to="/unternehmen/dashboard" replace />} />
        </Route>

        <Route element={<MainLayout />}>
          <Route path="/" element={<Navigate to="/unsere-geschichte" replace />} />
          <Route path="/unsere-geschichte" element={<UnsereGeschichte />} />
          <Route path="/shop" element={<ShopPage />} />
          <Route path="/shop/:slug" element={<ProductDetailRoute />} />
          <Route path="/warenkorb" element={<CartPage />} />
          <Route path="/bestellung" element={<CheckoutPage />} />
          <Route path="/bestellung/bestaetigung/:orderId" element={<OrderConfirmationPage />} />
          <Route path="/bestellung/verfolgen/:orderId" element={<OrderTrackingPage />} />
          <Route path="/konto" element={<AccountPage />} />
          <Route path="/treueprogramm" element={<LoyaltyPage />} />
          <Route path="/demo-logistik" element={<LogisticsDemoPage />} />
          <Route path="/unser-oel" element={<Navigate to="/shop" replace />} />
          <Route path="/privatkunden" element={<PrivatkundenEntry />} />
        </Route>
      </Routes>
      </SeasonalThemeProvider>
    </BrowserRouter>
  )
}

export default App
