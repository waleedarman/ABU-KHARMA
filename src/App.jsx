import { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import { AnimatedOutlet, PageTransition } from './components/PageTransition'
import RouteFallback from './components/RouteFallback'
import { ProductService } from './services'
import UnsereGeschichte from './pages/UnsereGeschichte/UnsereGeschichte'
import ShopPage from './pages/Shop/ShopPage'
import { isB2CLoggedIn } from './auth/mockAuth'
import './components/Navbar.css'
import './components/Footer.css'
import './styles/rtl-media-lock.css'
import { SeasonalThemeProvider } from './seasonal/SeasonalThemeContext.jsx'
import SeasonalAnnouncementBar from './seasonal/SeasonalAnnouncementBar'
import SignInPromoBar from './components/SignInPromoBar'
import IndividualAiLauncher from './components/IndividualAiLauncher'
import CartRecoveryBanner from './components/CartRecoveryBanner'
import ReferralCapture from './components/ReferralCapture'
import PwaInstallPrompt from './pwa/PwaInstallPrompt'
import PwaUpdateToast from './pwa/PwaUpdateToast'
import PwaConnectivity from './pwa/PwaConnectivity'

const KontoAuswaehlen = lazy(() => import('./pages/KontoAuswaehlen/KontoAuswaehlen'))
const LoginPage = lazy(() => import('./pages/Auth/LoginPage'))
const RegisterB2CPage = lazy(() => import('./pages/Auth/RegisterB2CPage'))
const RegisterB2BPage = lazy(() => import('./pages/Auth/RegisterB2BPage'))
const ForgotPasswordPage = lazy(() => import('./pages/Auth/ForgotPasswordPage'))
const ResetPasswordPage = lazy(() => import('./pages/Auth/ResetPasswordPage'))
const WelcomeGameApp = lazy(() => import('./pages/WelcomeGame/WelcomeGameApp'))
const ProductDetailPage = lazy(() => import('./pages/Shop/ProductDetailPage'))
const CheckoutPage = lazy(() => import('./pages/Shop/CheckoutPage'))
const CartPage = lazy(() => import('./pages/Shop/CartPage'))
const OrderConfirmationPage = lazy(() => import('./pages/Shop/OrderConfirmationPage'))
const OrderTrackingPage = lazy(() => import('./pages/Shop/OrderTrackingPage'))
const AccountPage = lazy(() => import('./pages/Account/AccountPage'))
const LoyaltyPage = lazy(() => import('./pages/Loyalty/LoyaltyPage'))
const AiChatPage = lazy(() => import('./pages/AiChat/AiChatPage'))
const DemoB2BLogin = lazy(() => import('./pages/Demo/DemoB2BLogin'))
const DemoAdminLogin = lazy(() => import('./pages/Demo/DemoAdminLogin'))

const LogisticsLayout = lazy(() => import('./pages/Logistics/LogisticsLayout'))
const LogisticsLoginPage = lazy(() => import('./pages/Logistics/LogisticsLoginPage'))
const LogisticsDashboardPage = lazy(() => import('./pages/Logistics/LogisticsDashboardPage'))
const LogisticsShipmentsPage = lazy(() => import('./pages/Logistics/LogisticsShipmentsPage'))
const LogisticsInventoryPage = lazy(() => import('./pages/Logistics/LogisticsInventoryPage'))
const LogisticsReplenishmentPage = lazy(() => import('./pages/Logistics/LogisticsReplenishmentPage'))

const B2BLayout = lazy(() => import('./pages/B2B/B2BLayout'))
const BusinessHomePage = lazy(() => import('./pages/B2B/BusinessHomePage'))
const BusinessDocumentsPage = lazy(() => import('./pages/B2B/BusinessDocumentsPage'))
const BusinessAccountPage = lazy(() => import('./pages/B2B/BusinessAccountPage'))
const ProductInfoPage = lazy(() => import('./pages/B2B/ProductInfoPage'))
const B2BProductDetailPage = lazy(() => import('./pages/B2B/B2BProductDetailPage'))
const BusinessDashboardPage = lazy(() => import('./pages/B2B/BusinessDashboardPage'))
const CommercialRequestPage = lazy(() => import('./pages/B2B/CommercialRequestPage'))
const CommercialOffersPage = lazy(() => import('./pages/B2B/CommercialOffersPage'))
const CommercialOrdersPage = lazy(() => import('./pages/B2B/CommercialOrdersPage'))
const CommercialOrderDetailPage = lazy(() => import('./pages/B2B/CommercialOrderDetailPage'))
const BusinessAiAdvisorPage = lazy(() => import('./pages/B2B/BusinessAiAdvisorPage'))
const BusinessAgreementsPage = lazy(() =>
  import('./pages/B2B/BusinessRecordsPages').then((m) => ({ default: m.BusinessAgreementsPage })),
)
const BusinessInvoicesPage = lazy(() =>
  import('./pages/B2B/BusinessRecordsPages').then((m) => ({ default: m.BusinessInvoicesPage })),
)
const BusinessShipmentsPage = lazy(() =>
  import('./pages/B2B/BusinessRecordsPages').then((m) => ({ default: m.BusinessShipmentsPage })),
)

const AdminLayout = lazy(() => import('./pages/Admin/AdminLayout'))
const AdminLoginPage = lazy(() => import('./pages/Admin/AdminLoginPage'))
const AdminOverviewPage = lazy(() => import('./pages/Admin/AdminOverviewPage'))
const AdminB2COrdersPage = lazy(() => import('./pages/Admin/AdminB2COrdersPage'))
const AdminB2BOrdersPage = lazy(() => import('./pages/Admin/AdminB2BOrdersPage'))
const AdminProductsPage = lazy(() => import('./pages/Admin/AdminProductsPage'))
const AdminInventoryPage = lazy(() => import('./pages/Admin/AdminInventoryPage'))
const AdminCustomersPage = lazy(() => import('./pages/Admin/AdminCustomersPage'))
const AdminCompaniesPage = lazy(() => import('./pages/Admin/AdminCompaniesPage'))
const AdminContractsPage = lazy(() => import('./pages/Admin/AdminContractsPage'))
const AdminFinancePage = lazy(() => import('./pages/Admin/AdminFinancePage'))
const AdminLoyaltyPage = lazy(() => import('./pages/Admin/AdminLoyaltyPage'))
const AdminGamePage = lazy(() => import('./pages/Admin/AdminGamePage'))
const AdminAiPage = lazy(() => import('./pages/Admin/AdminAiPage'))
const AdminSettingsPage = lazy(() => import('./pages/Admin/AdminSettingsPage'))
const AdminReplenishmentPage = lazy(() => import('./pages/Admin/AdminReplenishmentPage'))
const AdminMarketIntelligencePage = lazy(() => import('./pages/Admin/AdminMarketIntelligencePage'))
const AdminCustomerGrowthPage = lazy(() => import('./pages/Admin/AdminCustomerGrowthPage'))

function Lazy({ children }) {
  return <Suspense fallback={<RouteFallback />}>{children}</Suspense>
}

function MainLayout() {
  return (
    <div className="ak-app">
      <ReferralCapture />
      <SignInPromoBar />
      <SeasonalAnnouncementBar />
      <Navbar />
      <AnimatedOutlet />
      <Footer />
      <IndividualAiLauncher />
      <CartRecoveryBanner />
    </div>
  )
}

function NavbarOnlyLayout() {
  return (
    <div className="ak-app">
      <ReferralCapture />
      <SignInPromoBar />
      <SeasonalAnnouncementBar />
      <Navbar />
      <AnimatedOutlet />
    </div>
  )
}

function RegisterRedirect() {
  const location = useLocation()
  return <Navigate to={`/registrieren/privat${location.search || ''}`} replace />
}

function HomeRedirect() {
  const location = useLocation()
  return <Navigate to={`/unsere-geschichte${location.search || ''}`} replace />
}

function PrivatkundenEntry() {
  if (isB2CLoggedIn()) return <Navigate to="/unsere-geschichte" replace />
  return <Navigate to="/anmelden" replace />
}

function ProductDetailRoute() {
  const { slug } = useParams()
  return (
    <Lazy>
      <ProductDetailPage key={slug} />
    </Lazy>
  )
}

function LogisticsB2C() {
  return (
    <Lazy>
      <LogisticsShipmentsPage kind="b2c" />
    </Lazy>
  )
}

function LogisticsB2B() {
  return (
    <Lazy>
      <LogisticsShipmentsPage kind="b2b" />
    </Lazy>
  )
}

function App() {
  useEffect(() => {
    ProductService.ensureWarm().catch(() => {})
  }, [])

  return (
    <BrowserRouter>
      <SeasonalThemeProvider>
        <PwaInstallPrompt />
        <PwaUpdateToast />
        <PwaConnectivity />
        <Routes>
          <Route
            path="/willkommensspiel"
            element={
              <Lazy>
                <WelcomeGameApp />
              </Lazy>
            }
          />
          <Route
            path="/demo-b2b"
            element={
              <Lazy>
                <PageTransition>
                  <DemoB2BLogin />
                </PageTransition>
              </Lazy>
            }
          />
          <Route
            path="/demo-admin"
            element={
              <Lazy>
                <PageTransition>
                  <DemoAdminLogin />
                </PageTransition>
              </Lazy>
            }
          />
          <Route path="/onboarding-unternehmen" element={<Navigate to="/unternehmen" replace />} />

          <Route
            path="/admin/anmelden"
            element={
              <Lazy>
                <PageTransition>
                  <AdminLoginPage />
                </PageTransition>
              </Lazy>
            }
          />
          <Route
            path="/admin"
            element={
              <Lazy>
                <AdminLayout />
              </Lazy>
            }
          >
            <Route index element={<Lazy><AdminOverviewPage /></Lazy>} />
            <Route path="bestellungen" element={<Lazy><AdminB2COrdersPage /></Lazy>} />
            <Route path="b2b-bestellungen" element={<Lazy><AdminB2BOrdersPage /></Lazy>} />
            <Route path="produkte" element={<Lazy><AdminProductsPage /></Lazy>} />
            <Route path="bestand" element={<Lazy><AdminInventoryPage /></Lazy>} />
            <Route path="germany-replenishment" element={<Lazy><AdminReplenishmentPage /></Lazy>} />
            <Route path="market-intelligence" element={<Lazy><AdminMarketIntelligencePage /></Lazy>} />
            <Route path="customer-growth" element={<Lazy><AdminCustomerGrowthPage /></Lazy>} />
            <Route path="kunden" element={<Lazy><AdminCustomersPage /></Lazy>} />
            <Route path="unternehmen" element={<Lazy><AdminCompaniesPage /></Lazy>} />
            <Route path="vertraege" element={<Lazy><AdminContractsPage /></Lazy>} />
            <Route path="finanzen" element={<Lazy><AdminFinancePage /></Lazy>} />
            <Route path="treue" element={<Lazy><AdminLoyaltyPage /></Lazy>} />
            <Route path="willkommensspiel" element={<Lazy><AdminGamePage /></Lazy>} />
            <Route path="ki" element={<Lazy><AdminAiPage /></Lazy>} />
            <Route path="einstellungen" element={<Lazy><AdminSettingsPage /></Lazy>} />
          </Route>

          <Route
            path="/logistics/login"
            element={
              <Lazy>
                <PageTransition>
                  <LogisticsLoginPage />
                </PageTransition>
              </Lazy>
            }
          />
          <Route
            path="/logistics"
            element={
              <Lazy>
                <LogisticsLayout />
              </Lazy>
            }
          >
            <Route index element={<Lazy><LogisticsDashboardPage /></Lazy>} />
            <Route path="b2c" element={<LogisticsB2C />} />
            <Route path="b2b" element={<LogisticsB2B />} />
            <Route path="replenishment" element={<Lazy><LogisticsReplenishmentPage /></Lazy>} />
            <Route path="inventory" element={<Lazy><LogisticsInventoryPage /></Lazy>} />
          </Route>
          <Route path="/logistik" element={<Navigate to="/logistics" replace />} />
          <Route path="/demo-logistik" element={<Navigate to="/logistics/login" replace />} />
          <Route path="/logistics/anmelden" element={<Navigate to="/logistics/login" replace />} />

          <Route element={<NavbarOnlyLayout />}>
            <Route path="/anmelden" element={<Lazy><LoginPage /></Lazy>} />
            <Route path="/registrieren" element={<RegisterRedirect />} />
            <Route path="/registrieren/privat" element={<Lazy><RegisterB2CPage /></Lazy>} />
            <Route path="/registrieren/unternehmen" element={<Lazy><RegisterB2BPage /></Lazy>} />
            <Route path="/passwort-vergessen" element={<Lazy><ForgotPasswordPage /></Lazy>} />
            <Route path="/passwort-zuruecksetzen" element={<Lazy><ResetPasswordPage /></Lazy>} />
            <Route path="/konto-auswaehlen" element={<Lazy><KontoAuswaehlen /></Lazy>} />
            <Route path="/ki-assistent" element={<Lazy><AiChatPage /></Lazy>} />
          </Route>

          <Route
            path="/unternehmen"
            element={
              <Lazy>
                <B2BLayout />
              </Lazy>
            }
          >
            <Route index element={<Lazy><BusinessHomePage /></Lazy>} />
            <Route path="dashboard" element={<Lazy><BusinessDashboardPage /></Lazy>} />
            <Route path="produkte" element={<Lazy><ProductInfoPage /></Lazy>} />
            <Route path="produkte/:slug" element={<Lazy><B2BProductDetailPage /></Lazy>} />
            <Route path="produktinformationen" element={<Navigate to="/unternehmen/produkte" replace />} />
            <Route path="anfrage" element={<Lazy><CommercialRequestPage /></Lazy>} />
            <Route path="angebote" element={<Lazy><CommercialOffersPage /></Lazy>} />
            <Route path="auftraege" element={<Lazy><CommercialOrdersPage /></Lazy>} />
            <Route path="auftraege/:orderId" element={<Lazy><CommercialOrderDetailPage /></Lazy>} />
            <Route path="dokumente" element={<Lazy><BusinessDocumentsPage /></Lazy>} />
            <Route path="vereinbarungen" element={<Lazy><BusinessAgreementsPage /></Lazy>} />
            <Route path="sendungen" element={<Lazy><BusinessShipmentsPage /></Lazy>} />
            <Route path="rechnungen" element={<Lazy><BusinessInvoicesPage /></Lazy>} />
            <Route path="grosshandel" element={<Navigate to="/unternehmen/anfrage" replace />} />
            <Route path="bestellen/:slug" element={<Navigate to="/unternehmen/anfrage" replace />} />
            <Route path="kasse" element={<Navigate to="/unternehmen/anfrage" replace />} />
            <Route path="bestaetigung/:orderId" element={<Navigate to="/unternehmen/auftraege" replace />} />
            <Route path="verfolgen/:orderId" element={<Navigate to="/unternehmen/auftraege" replace />} />
            <Route path="konto" element={<Lazy><BusinessAccountPage /></Lazy>} />
            <Route path="ki-berater" element={<Lazy><BusinessAiAdvisorPage /></Lazy>} />
          </Route>

          <Route element={<MainLayout />}>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/unsere-geschichte" element={<UnsereGeschichte />} />
            <Route path="/shop" element={<ShopPage />} />
            <Route path="/shop/:slug" element={<ProductDetailRoute />} />
            <Route path="/warenkorb" element={<Lazy><CartPage /></Lazy>} />
            <Route path="/bestellung" element={<Lazy><CheckoutPage /></Lazy>} />
            <Route path="/bestellung/bestaetigung/:orderId" element={<Lazy><OrderConfirmationPage /></Lazy>} />
            <Route path="/bestellung/verfolgen/:orderId" element={<Lazy><OrderTrackingPage /></Lazy>} />
            <Route path="/konto" element={<Lazy><AccountPage /></Lazy>} />
            <Route path="/treueprogramm" element={<Lazy><LoyaltyPage /></Lazy>} />
            <Route path="/unser-oel" element={<Navigate to="/shop" replace />} />
            <Route path="/privatkunden" element={<PrivatkundenEntry />} />
          </Route>
        </Routes>
      </SeasonalThemeProvider>
    </BrowserRouter>
  )
}

export default App
