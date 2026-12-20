import { lazy, Suspense } from 'react'
import { BrowserRouter, Outlet, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './lib/auth'
import { ToastProvider } from './lib/toast'
import { SiteLayout, ScrollManager } from './components/layout/SiteLayout'
import { RequireAuth, GuestOnly } from './components/layout/Guards'
import { Loader } from './components/ui/Feedback'
import { SmoothScroll } from './components/motion/SmoothScroll'
import { Cursor } from './components/motion/Cursor'
import { Preloader } from './components/motion/Preloader'
import { HostBaseContext } from './lib/hostBase'

const Home = lazy(() => import('./pages/Home'))
const Motorcycles = lazy(() => import('./pages/Motorcycles'))
const MotorcycleDetail = lazy(() => import('./pages/MotorcycleDetail'))
const Track = lazy(() => import('./pages/Track'))
const NotFound = lazy(() => import('./pages/NotFound'))
const Register = lazy(() => import('./pages/auth/Register'))
const Login = lazy(() => import('./pages/auth/Login'))
const VerifyEmail = lazy(() => import('./pages/auth/VerifyEmail'))
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/auth/ResetPassword'))
const DashboardLayout = lazy(() => import('./pages/dashboard/Layout'))
const Overview = lazy(() => import('./pages/dashboard/Overview'))
const Applications = lazy(() => import('./pages/dashboard/Applications'))
const ApplicationDetail = lazy(() => import('./pages/dashboard/ApplicationDetail'))
const NewApplication = lazy(() => import('./pages/dashboard/NewApplication'))
const Notifications = lazy(() => import('./pages/dashboard/Notifications'))
const Documents = lazy(() => import('./pages/dashboard/Documents'))
const Profile = lazy(() => import('./pages/dashboard/Profile'))
const AdminLayout = lazy(() => import('./pages/admin/Layout'))
const AdminOverview = lazy(() => import('./pages/admin/Overview'))
const AdminApplications = lazy(() => import('./pages/admin/Applications'))
const AdminApplicationDetail = lazy(() => import('./pages/admin/ApplicationDetail'))
const AdminUsers = lazy(() => import('./pages/admin/Users'))
const AdminMotorcycles = lazy(() => import('./pages/admin/Motorcycles'))
const AdminContent = lazy(() => import('./pages/admin/Content'))
const AdminReports = lazy(() => import('./pages/admin/Reports'))
const Rent = lazy(() => import('./pages/rent/Rent'))
const RentDetail = lazy(() => import('./pages/rent/RentDetail'))
const HostLanding = lazy(() => import('./pages/rent/Host'))
const MyRentals = lazy(() => import('./pages/rentals/MyRentals'))
const RentalPayments = lazy(() => import('./pages/rentals/Payments'))
const BookingDetail = lazy(() => import('./pages/rentals/BookingDetail'))
const HostOverview = lazy(() => import('./pages/host/HostOverview'))
const HostBikes = lazy(() => import('./pages/host/HostBikes'))
const BikeEditor = lazy(() => import('./pages/host/BikeEditor'))
const HostBookings = lazy(() => import('./pages/host/HostBookings'))
const rentalsAdmin = () => import('./pages/admin/rentals/RentalsAdmin')
const AdminRentalsOverview = lazy(() => rentalsAdmin().then((m) => ({ default: m.RentalsOverview })))
const AdminRentalListings = lazy(() => rentalsAdmin().then((m) => ({ default: m.RentalListings })))
const AdminRentalBookings = lazy(() => rentalsAdmin().then((m) => ({ default: m.RentalBookings })))
const AdminRentalDisputes = lazy(() => rentalsAdmin().then((m) => ({ default: m.RentalDisputes })))
const AdminRentalHosts = lazy(() => rentalsAdmin().then((m) => ({ default: m.RentalHosts })))

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <ScrollManager />
          <SmoothScroll />
          <Cursor />
          <Preloader />
          <Suspense fallback={<div className="min-h-dvh flex items-center justify-center"><Loader /></div>}>
            <Routes>
              <Route element={<SiteLayout />}>
                <Route index element={<Home />} />
                <Route path="motorcycles" element={<Motorcycles />} />
                <Route path="motorcycles/:slug" element={<MotorcycleDetail />} />
                <Route path="track" element={<Track />} />
                <Route path="rent" element={<Rent />} />
                <Route path="rent/:id" element={<RentDetail />} />
                <Route path="host" element={<HostLanding />} />
                <Route path="*" element={<NotFound />} />
              </Route>
              <Route path="register" element={<GuestOnly><Register /></GuestOnly>} />
              <Route path="login" element={<GuestOnly><Login /></GuestOnly>} />
              <Route path="verify-email" element={<VerifyEmail />} />
              <Route path="forgot-password" element={<ForgotPassword />} />
              <Route path="reset-password" element={<ResetPassword />} />
              <Route path="dashboard" element={<RequireAuth role="user"><DashboardLayout /></RequireAuth>}>
                <Route index element={<Overview />} />
                <Route path="new" element={<NewApplication />} />
                <Route path="applications" element={<Applications />} />
                <Route path="applications/:id" element={<ApplicationDetail />} />
                <Route path="documents" element={<Documents />} />
                <Route path="notifications" element={<Notifications />} />
                <Route path="profile" element={<Profile />} />
                <Route path="rentals" element={<MyRentals />} />
                <Route path="rentals/:id" element={<BookingDetail />} />
                <Route path="payments" element={<RentalPayments />} />
                <Route path="host" element={<HostOverview />} />
                <Route path="host/bikes" element={<HostBikes />} />
                <Route path="host/bikes/new" element={<BikeEditor />} />
                <Route path="host/bikes/:id" element={<BikeEditor />} />
                <Route path="host/bookings" element={<HostBookings />} />
                <Route path="host/bookings/:id" element={<BookingDetail />} />
              </Route>
              <Route path="admin" element={<RequireAuth role="admin"><AdminLayout /></RequireAuth>}>
                <Route index element={<AdminOverview />} />
                <Route path="applications" element={<AdminApplications />} />
                <Route path="applications/:id" element={<AdminApplicationDetail />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="motorcycles" element={<AdminMotorcycles />} />
                <Route path="content" element={<AdminContent />} />
                <Route path="reports" element={<AdminReports />} />
                <Route path="rentals" element={<AdminRentalsOverview />} />
                <Route path="rentals/listings" element={<AdminRentalListings />} />
                <Route path="rentals/bookings" element={<AdminRentalBookings />} />
                <Route path="rentals/bookings/:id" element={<BookingDetail admin />} />
                <Route path="rentals/disputes" element={<AdminRentalDisputes />} />
                <Route path="rentals/hosts" element={<AdminRentalHosts />} />
                <Route path="fleet" element={<HostBaseContext.Provider value="/admin/fleet"><Outlet /></HostBaseContext.Provider>}>
                  <Route index element={<HostOverview />} />
                  <Route path="bikes" element={<HostBikes />} />
                  <Route path="bikes/new" element={<BikeEditor />} />
                  <Route path="bikes/:id" element={<BikeEditor />} />
                  <Route path="bookings" element={<HostBookings />} />
                  <Route path="bookings/:id" element={<BookingDetail />} />
                </Route>
              </Route>
            </Routes>
          </Suspense>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
