import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { APP_ROUTES, USER_ROLES } from '../constants/index.js';
import { ProtectedRoute } from './ProtectedRoute.jsx';
import { LoadingSpinner } from '../components/common/UiFeedback.jsx';

// Eagerly loaded landing page for instant first paint; secondary routes lazy-loaded
import { HomePage } from '../pages/public/HomePage.jsx';
import { LoginPage } from '../pages/auth/LoginPage.jsx';

const SupportPage = lazy(() => import('../pages/SupportPage.jsx'));
const SearchTripsPage = lazy(() =>
  import('../pages/public/SearchTripsPage.jsx').then((m) => ({ default: m.SearchTripsPage }))
);
const RoutesDirectoryPage = lazy(() =>
  import('../pages/public/RoutesDirectoryPage.jsx').then((m) => ({ default: m.RoutesDirectoryPage }))
);
const TripDetailsPage = lazy(() =>
  import('../pages/public/TripDetailsPage.jsx').then((m) => ({ default: m.TripDetailsPage }))
);
const BookingCheckoutPage = lazy(() =>
  import('../pages/public/BookingCheckoutPage.jsx').then((m) => ({ default: m.BookingCheckoutPage }))
);
const PassCheckoutPage = lazy(() =>
  import('../pages/public/PassCheckoutPage.jsx').then((m) => ({ default: m.PassCheckoutPage }))
);
const PaymentStatusPage = lazy(() =>
  import('../pages/public/PaymentStatusPage.jsx').then((m) => ({ default: m.PaymentStatusPage }))
);
const BookingConfirmationPage = lazy(() =>
  import('../pages/public/BookingConfirmationPage.jsx').then((m) => ({ default: m.BookingConfirmationPage }))
);
const PassPlansPage = lazy(() =>
  import('../pages/public/PassPlansPage.jsx').then((m) => ({ default: m.PassPlansPage }))
);
const PassDetailsPage = lazy(() =>
  import('../pages/public/PassDetailsPage.jsx').then((m) => ({ default: m.PassDetailsPage }))
);
const AboutPage = lazy(() =>
  import('../pages/public/StaticPages.jsx').then((m) => ({ default: m.AboutPage }))
);
const ContactPage = lazy(() =>
  import('../pages/public/StaticPages.jsx').then((m) => ({ default: m.ContactPage }))
);
const FaqPage = lazy(() =>
  import('../pages/public/StaticPages.jsx').then((m) => ({ default: m.FaqPage }))
);
const TermsPage = lazy(() =>
  import('../pages/public/StaticPages.jsx').then((m) => ({ default: m.TermsPage }))
);
const PrivacyPage = lazy(() =>
  import('../pages/public/StaticPages.jsx').then((m) => ({ default: m.PrivacyPage }))
);

const NotFoundPage = lazy(() =>
  import('../pages/public/SystemStatePages.jsx').then((m) => ({ default: m.NotFoundPage }))
);
const UnauthorizedPage = lazy(() =>
  import('../pages/public/SystemStatePages.jsx').then((m) => ({ default: m.UnauthorizedPage }))
);
const ServerErrorPage = lazy(() =>
  import('../pages/public/SystemStatePages.jsx').then((m) => ({ default: m.ServerErrorPage }))
);
const MaintenancePage = lazy(() =>
  import('../pages/public/SystemStatePages.jsx').then((m) => ({ default: m.MaintenancePage }))
);
const SessionExpiredPage = lazy(() =>
  import('../pages/public/SystemStatePages.jsx').then((m) => ({ default: m.SessionExpiredPage }))
);

const RegisterPage = lazy(() =>
  import('../pages/auth/RegisterPage.jsx').then((m) => ({ default: m.RegisterPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('../pages/auth/ForgotPasswordPage.jsx').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import('../pages/auth/ResetPasswordPage.jsx').then((m) => ({ default: m.ResetPasswordPage }))
);

// Passenger Pages
const PassengerDashboardPage = lazy(() =>
  import('../pages/passenger/PassengerDashboardPage.jsx').then((m) => ({ default: m.PassengerDashboardPage }))
);
const PassengerBookingsPage = lazy(() =>
  import('../pages/passenger/PassengerDashboardPage.jsx').then((m) => ({ default: m.PassengerBookingsPage }))
);
const PassengerTicketsPage = lazy(() =>
  import('../pages/passenger/PassengerDashboardPage.jsx').then((m) => ({ default: m.PassengerTicketsPage }))
);
const DigitalTicketDetailPage = lazy(() =>
  import('../pages/passenger/PassengerDashboardPage.jsx').then((m) => ({ default: m.DigitalTicketDetailPage }))
);
const PassengerPassesPage = lazy(() =>
  import('../pages/passenger/PassengerDashboardPage.jsx').then((m) => ({ default: m.PassengerPassesPage }))
);
const PassengerPaymentsPage = lazy(() =>
  import('../pages/passenger/PassengerDashboardPage.jsx').then((m) => ({ default: m.PassengerPaymentsPage }))
);
const PassengerRefundsPage = lazy(() =>
  import('../pages/passenger/PassengerDashboardPage.jsx').then((m) => ({ default: m.PassengerRefundsPage }))
);
const PassengerNotificationsPage = lazy(() =>
  import('../pages/passenger/PassengerDashboardPage.jsx').then((m) => ({ default: m.PassengerNotificationsPage }))
);
const PassengerProfilePage = lazy(() =>
  import('../pages/passenger/PassengerDashboardPage.jsx').then((m) => ({ default: m.PassengerProfilePage }))
);

// Operator Pages
const OperatorDashboardPage = lazy(() =>
  import('../pages/operator/OperatorDashboardPage.jsx').then((m) => ({ default: m.OperatorDashboardPage }))
);
const OperatorBusesPage = lazy(() =>
  import('../pages/operator/OperatorDashboardPage.jsx').then((m) => ({ default: m.OperatorBusesPage }))
);
const OperatorSeatLayoutsPage = lazy(() =>
  import('../pages/operator/OperatorDashboardPage.jsx').then((m) => ({ default: m.OperatorSeatLayoutsPage }))
);
const OperatorStationsPage = lazy(() =>
  import('../pages/operator/OperatorDashboardPage.jsx').then((m) => ({ default: m.OperatorStationsPage }))
);
const OperatorRoutesPage = lazy(() =>
  import('../pages/operator/OperatorDashboardPage.jsx').then((m) => ({ default: m.OperatorRoutesPage }))
);
const OperatorTripsPage = lazy(() =>
  import('../pages/operator/OperatorDashboardPage.jsx').then((m) => ({ default: m.OperatorTripsPage }))
);
const OperatorFaresPage = lazy(() =>
  import('../pages/operator/OperatorDashboardPage.jsx').then((m) => ({ default: m.OperatorFaresPage }))
);
const OperatorBookingsPage = lazy(() =>
  import('../pages/operator/OperatorPages.jsx').then(m => ({ default: m.OperatorBookingsPage }))
);
const OperatorManifestsPage = lazy(() =>
  import('../pages/operator/OperatorDashboardPage.jsx').then((m) => ({ default: m.OperatorManifestsPage }))
);
const OperatorStaffPage = lazy(() =>
  import('../pages/operator/OperatorDashboardPage.jsx').then((m) => ({ default: m.OperatorStaffPage }))
);
const OperatorReportsPage = lazy(() =>
  import('../pages/operator/OperatorDashboardPage.jsx').then((m) => ({ default: m.OperatorReportsPage }))
);
const OperatorNotificationsPage = lazy(() =>
  import('../pages/operator/OperatorDashboardPage.jsx').then((m) => ({ default: m.OperatorNotificationsPage }))
);
const OperatorSettingsPage = lazy(() =>
  import('../pages/operator/OperatorDashboardPage.jsx').then((m) => ({ default: m.OperatorSettingsPage }))
);

// Inspector Pages
const InspectorAssignedTripsPage = lazy(() =>
  import('../pages/inspector/InspectorScannerPage.jsx').then((m) => ({ default: m.InspectorAssignedTripsPage }))
);
const InspectorScannerPage = lazy(() =>
  import('../pages/inspector/InspectorScannerPage.jsx').then((m) => ({ default: m.InspectorScannerPage }))
);
const InspectorValidatePassPage = lazy(() =>
  import('../pages/inspector/InspectorScannerPage.jsx').then((m) => ({ default: m.InspectorValidatePassPage }))
);
const InspectorBoardingListPage = lazy(() =>
  import('../pages/inspector/InspectorScannerPage.jsx').then((m) => ({ default: m.InspectorBoardingListPage }))
);
const InspectorHistoryPage = lazy(() =>
  import('../pages/inspector/InspectorScannerPage.jsx').then((m) => ({ default: m.InspectorHistoryPage }))
);
const InspectorProfilePage = lazy(() =>
  import('../pages/inspector/InspectorScannerPage.jsx').then((m) => ({ default: m.InspectorProfilePage }))
);

// Admin Pages
const AdminOverviewPage = lazy(() =>
  import('../pages/admin/AdminOverviewPage.jsx').then((m) => ({ default: m.AdminOverviewPage }))
);
const AdminUsersPage = lazy(() =>
  import('../pages/admin/AdminOverviewPage.jsx').then((m) => ({ default: m.AdminUsersPage }))
);
const AdminOperatorsPage = lazy(() =>
  import('../pages/admin/AdminOverviewPage.jsx').then((m) => ({ default: m.AdminOperatorsPage }))
);
const AdminStationsPage = lazy(() =>
  import('../pages/admin/AdminOverviewPage.jsx').then((m) => ({ default: m.AdminStationsPage }))
);
const AdminGlobalResourcesPage = lazy(() =>
  import('../pages/admin/AdminOverviewPage.jsx').then((m) => ({ default: m.AdminGlobalResourcesPage }))
);
const AdminBookingsPage = lazy(() =>
  import('../pages/admin/AdminOverviewPage.jsx').then((m) => ({ default: m.AdminBookingsPage }))
);
const AdminTicketsPage = lazy(() =>
  import('../pages/admin/AdminOverviewPage.jsx').then((m) => ({ default: m.AdminTicketsPage }))
);
const AdminPaymentsPage = lazy(() =>
  import('../pages/admin/AdminOverviewPage.jsx').then((m) => ({ default: m.AdminPaymentsPage }))
);
const AdminPassesPage = lazy(() =>
  import('../pages/admin/AdminOverviewPage.jsx').then((m) => ({ default: m.AdminPassesPage }))
);
const AdminRefundsPage = lazy(() =>
  import('../pages/admin/AdminOverviewPage.jsx').then((m) => ({ default: m.AdminRefundsPage }))
);
const AdminFaresPage = lazy(() =>
  import('../pages/admin/AdminOverviewPage.jsx').then((m) => ({ default: m.AdminFaresPage }))
);
const AdminReportsPage = lazy(() =>
  import('../pages/admin/AdminOverviewPage.jsx').then((m) => ({ default: m.AdminReportsPage }))
);
const AdminAuditLogsPage = lazy(() =>
  import('../pages/admin/AdminOverviewPage.jsx').then((m) => ({ default: m.AdminAuditLogsPage }))
);
const AdminMonitoringPage = lazy(() =>
  import('../pages/admin/AdminOverviewPage.jsx').then((m) => ({ default: m.AdminMonitoringPage }))
);
const AdminSettingsPage = lazy(() =>
  import('../pages/admin/AdminOverviewPage.jsx').then((m) => ({ default: m.AdminSettingsPage }))
);

function RouteFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center bg-[#F8FAFC]">
      <LoadingSpinner label="Loading BusGo Cloud..." />
    </div>
  );
}

const PASSENGER_ROLES = [USER_ROLES.PASSENGER, USER_ROLES.ADMIN];
const OPERATOR_ROLES = [USER_ROLES.OPERATOR, USER_ROLES.ADMIN];
const INSPECTOR_ROLES = [USER_ROLES.INSPECTOR, USER_ROLES.OPERATOR, USER_ROLES.ADMIN];
const ADMIN_ROLES = [USER_ROLES.ADMIN];

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        {/* Public Routes */}
        <Route path={APP_ROUTES.HOME} element={<HomePage />} />
        <Route path={APP_ROUTES.SEARCH} element={<SearchTripsPage />} />
        <Route path={APP_ROUTES.ROUTES} element={<RoutesDirectoryPage />} />
        <Route path={APP_ROUTES.TRIP_DETAILS} element={<TripDetailsPage />} />
        <Route path={APP_ROUTES.TRIP_SEATS} element={<TripDetailsPage />} />
        <Route path={APP_ROUTES.PASSES} element={<PassPlansPage />} />
        <Route path={APP_ROUTES.PASS_CHECKOUT} element={<ProtectedRoute><PassCheckoutPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.PASS_DETAILS} element={<PassDetailsPage />} />
        <Route path={APP_ROUTES.ABOUT} element={<AboutPage />} />
        <Route path={APP_ROUTES.CONTACT} element={<ContactPage />} />
        <Route path={APP_ROUTES.FAQ} element={<FaqPage />} />
        <Route path={APP_ROUTES.TERMS} element={<TermsPage />} />
        <Route path={APP_ROUTES.PRIVACY} element={<PrivacyPage />} />

        {/* Auth Routes */}
        <Route path={APP_ROUTES.LOGIN} element={<LoginPage />} />
        <Route path={APP_ROUTES.REGISTER} element={<RegisterPage />} />
        <Route path={APP_ROUTES.FORGOT_PASSWORD} element={<ForgotPasswordPage />} />
        <Route path={APP_ROUTES.RESET_PASSWORD} element={<ResetPasswordPage />} />

        {/* Checkout & Payment */}
        <Route path={APP_ROUTES.CHECKOUT} element={<ProtectedRoute><BookingCheckoutPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.PAYMENT_STATUS} element={<ProtectedRoute><PaymentStatusPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.BOOKING_CONFIRMATION} element={<ProtectedRoute><BookingConfirmationPage /></ProtectedRoute>} />

        {/* Passenger Portal */}
        <Route path="/passenger/support" element={<ProtectedRoute allowedRoles={PASSENGER_ROLES}><SupportPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.PASSENGER} element={<ProtectedRoute allowedRoles={PASSENGER_ROLES}><PassengerDashboardPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.PASSENGER_BOOKINGS} element={<ProtectedRoute allowedRoles={PASSENGER_ROLES}><PassengerBookingsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.PASSENGER_TICKETS} element={<ProtectedRoute allowedRoles={PASSENGER_ROLES}><PassengerTicketsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.PASSENGER_TICKET_VIEW} element={<ProtectedRoute allowedRoles={PASSENGER_ROLES}><DigitalTicketDetailPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.PASSENGER_PASSES} element={<ProtectedRoute allowedRoles={PASSENGER_ROLES}><PassengerPassesPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.PASSENGER_PASS_VIEW} element={<ProtectedRoute allowedRoles={PASSENGER_ROLES}><PassengerPassesPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.PASSENGER_PAYMENTS} element={<ProtectedRoute allowedRoles={PASSENGER_ROLES}><PassengerPaymentsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.PASSENGER_REFUNDS} element={<ProtectedRoute allowedRoles={PASSENGER_ROLES}><PassengerRefundsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.PASSENGER_NOTIFICATIONS} element={<ProtectedRoute allowedRoles={PASSENGER_ROLES}><PassengerNotificationsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.PASSENGER_PROFILE} element={<ProtectedRoute allowedRoles={PASSENGER_ROLES}><PassengerProfilePage /></ProtectedRoute>} />

        {/* Operator Portal */}
        <Route path={APP_ROUTES.OPERATOR} element={<ProtectedRoute allowedRoles={OPERATOR_ROLES}><OperatorDashboardPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.OPERATOR_BUSES} element={<ProtectedRoute allowedRoles={OPERATOR_ROLES}><OperatorBusesPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.OPERATOR_SEAT_LAYOUTS} element={<ProtectedRoute allowedRoles={OPERATOR_ROLES}><OperatorSeatLayoutsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.OPERATOR_STATIONS} element={<ProtectedRoute allowedRoles={OPERATOR_ROLES}><OperatorStationsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.OPERATOR_ROUTES} element={<ProtectedRoute allowedRoles={OPERATOR_ROLES}><OperatorRoutesPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.OPERATOR_TRIPS} element={<ProtectedRoute allowedRoles={OPERATOR_ROLES}><OperatorTripsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.OPERATOR_FARES} element={<ProtectedRoute allowedRoles={OPERATOR_ROLES}><OperatorFaresPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.OPERATOR_BOOKINGS} element={<ProtectedRoute allowedRoles={OPERATOR_ROLES}><OperatorBookingsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.OPERATOR_MANIFESTS} element={<ProtectedRoute allowedRoles={OPERATOR_ROLES}><OperatorManifestsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.OPERATOR_STAFF} element={<ProtectedRoute allowedRoles={OPERATOR_ROLES}><OperatorStaffPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.OPERATOR_REPORTS} element={<ProtectedRoute allowedRoles={OPERATOR_ROLES}><OperatorReportsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.OPERATOR_NOTIFICATIONS} element={<ProtectedRoute allowedRoles={OPERATOR_ROLES}><OperatorNotificationsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.OPERATOR_SETTINGS} element={<ProtectedRoute allowedRoles={OPERATOR_ROLES}><OperatorSettingsPage /></ProtectedRoute>} />

        {/* Inspector Portal */}
        <Route path={APP_ROUTES.INSPECTOR} element={<ProtectedRoute allowedRoles={INSPECTOR_ROLES}><InspectorAssignedTripsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.INSPECTOR_SCAN} element={<ProtectedRoute allowedRoles={INSPECTOR_ROLES}><InspectorScannerPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.INSPECTOR_VALIDATE_PASS} element={<ProtectedRoute allowedRoles={INSPECTOR_ROLES}><InspectorValidatePassPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.INSPECTOR_BOARDING} element={<ProtectedRoute allowedRoles={INSPECTOR_ROLES}><InspectorBoardingListPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.INSPECTOR_HISTORY} element={<ProtectedRoute allowedRoles={INSPECTOR_ROLES}><InspectorHistoryPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.INSPECTOR_PROFILE} element={<ProtectedRoute allowedRoles={INSPECTOR_ROLES}><InspectorProfilePage /></ProtectedRoute>} />

        {/* Admin Console */}
        <Route path="/admin/support" element={<ProtectedRoute allowedRoles={ADMIN_ROLES}><SupportPage admin/></ProtectedRoute>} />
        <Route path={APP_ROUTES.ADMIN} element={<ProtectedRoute allowedRoles={ADMIN_ROLES}><AdminOverviewPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.ADMIN_USERS} element={<ProtectedRoute allowedRoles={ADMIN_ROLES}><AdminUsersPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.ADMIN_OPERATORS} element={<ProtectedRoute allowedRoles={ADMIN_ROLES}><AdminOperatorsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.ADMIN_BUSES} element={<ProtectedRoute allowedRoles={ADMIN_ROLES}><AdminGlobalResourcesPage resource="buses" /></ProtectedRoute>} />
        <Route path={APP_ROUTES.ADMIN_STATIONS} element={<ProtectedRoute allowedRoles={ADMIN_ROLES}><AdminStationsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.ADMIN_ROUTES} element={<ProtectedRoute allowedRoles={ADMIN_ROLES}><AdminGlobalResourcesPage resource="routes" /></ProtectedRoute>} />
        <Route path={APP_ROUTES.ADMIN_TRIPS} element={<ProtectedRoute allowedRoles={ADMIN_ROLES}><AdminGlobalResourcesPage resource="trips" /></ProtectedRoute>} />
        <Route path={APP_ROUTES.ADMIN_BOOKINGS} element={<ProtectedRoute allowedRoles={ADMIN_ROLES}><AdminBookingsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.ADMIN_TICKETS} element={<ProtectedRoute allowedRoles={ADMIN_ROLES}><AdminTicketsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.ADMIN_PASSES} element={<ProtectedRoute allowedRoles={ADMIN_ROLES}><AdminPassesPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.ADMIN_PAYMENTS} element={<ProtectedRoute allowedRoles={ADMIN_ROLES}><AdminPaymentsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.ADMIN_REFUNDS} element={<ProtectedRoute allowedRoles={ADMIN_ROLES}><AdminRefundsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.ADMIN_FARES} element={<ProtectedRoute allowedRoles={ADMIN_ROLES}><AdminFaresPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.ADMIN_REPORTS} element={<ProtectedRoute allowedRoles={ADMIN_ROLES}><AdminReportsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.ADMIN_AUDIT_LOGS} element={<ProtectedRoute allowedRoles={ADMIN_ROLES}><AdminAuditLogsPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.ADMIN_MONITORING} element={<ProtectedRoute allowedRoles={ADMIN_ROLES}><AdminMonitoringPage /></ProtectedRoute>} />
        <Route path={APP_ROUTES.ADMIN_SETTINGS} element={<ProtectedRoute allowedRoles={ADMIN_ROLES}><AdminSettingsPage /></ProtectedRoute>} />

        {/* System / Error State Routes */}
        <Route path={APP_ROUTES.UNAUTHORIZED} element={<UnauthorizedPage />} />
        <Route path={APP_ROUTES.SERVER_ERROR} element={<ServerErrorPage />} />
        <Route path={APP_ROUTES.MAINTENANCE} element={<MaintenancePage />} />
        <Route path={APP_ROUTES.SESSION_EXPIRED} element={<SessionExpiredPage />} />

        {/* 404 Fallback */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
