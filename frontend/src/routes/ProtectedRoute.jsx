import { Suspense, lazy } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { APP_ROUTES } from '../constants/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import { LoadingSpinner } from '../components/common/UiFeedback.jsx';

const UnauthorizedPage = lazy(() =>
  import('../pages/public/SystemStatePages.jsx').then((m) => ({ default: m.UnauthorizedPage }))
);

export function ProtectedRoute({ children, allowedRoles = null }) {
  const { user, isAuthenticated, loadingSession, justLoggedOut } = useAuth();
  const location = useLocation();

  if (loadingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <LoadingSpinner label="Verifying authenticated session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    if (justLoggedOut) {
      return <Navigate to={APP_ROUTES.HOME} replace />;
    }
    const nextUrl = `${location.pathname}${location.search}`;
    return <Navigate to={`${APP_ROUTES.LOGIN}?next=${encodeURIComponent(nextUrl)}`} replace />;
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(user?.role)) {
    return (
      <Suspense fallback={<LoadingSpinner label="Loading..." />}>
        <UnauthorizedPage role={user?.role} />
      </Suspense>
    );
  }

  return children;
}
