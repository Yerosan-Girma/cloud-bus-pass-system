import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Home,
  LogIn,
  RefreshCw,
  ShieldAlert,
  WifiOff,
  Wrench
} from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Button } from '../../components/common/Button.jsx';

function SystemStateFrame({ code, icon: Icon, tone = 'teal', title, description, actions }) {
  const toneRing =
    tone === 'error'
      ? 'bg-red-50 text-[#DC2626] border-red-200'
      : tone === 'warning'
        ? 'bg-amber-50 text-[#D97706] border-amber-200'
        : 'bg-[#F0FDFA] text-[#0F766E] border-[#CCFBF1]';

  return (
    <PublicLayout>
      <div className="mx-auto my-8 max-w-xl rounded-3xl border border-[#E2E8F0] bg-white p-8 text-center shadow-elevated sm:p-10">
        <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border ${toneRing}`}>
          <Icon className="h-8 w-8" aria-hidden="true" />
        </div>
        {code && (
          <p className="mt-4 font-mono text-xs font-bold uppercase tracking-widest text-[#64748B]">
            Status {code}
          </p>
        )}
        <h1 className="text-page-heading font-heading mt-2 text-[#0F172A]">{title}</h1>
        <p className="mt-2 text-sm text-[#64748B] leading-relaxed">{description}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">{actions}</div>
      </div>
    </PublicLayout>
  );
}

export function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <SystemStateFrame
      code="404 · Not Found"
      icon={AlertTriangle}
      tone="warning"
      title="Route or Page Not Found"
      description="The page you requested does not exist or may have moved. Return home or browse live bus schedules."
      actions={
        <>
          <Button variant="outline" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4" /> Go Back
          </Button>
          <Link to={APP_ROUTES.HOME}>
            <Button>
              <Home className="h-4 w-4" /> Return Home
            </Button>
          </Link>
        </>
      }
    />
  );
}

export function UnauthorizedPage({ role = null }) {
  const navigate = useNavigate();
  return (
    <SystemStateFrame
      code="403 · Unauthorized"
      icon={ShieldAlert}
      tone="error"
      title="Access Restricted"
      description={
        role
          ? `Your account role (${role}) does not have permission to open this portal.`
          : 'You do not have permission to view this section. Please sign in with an authorized account.'
      }
      actions={
        <>
          <Button variant="outline" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4" /> Go Back
          </Button>
          <Link to={APP_ROUTES.HOME}>
            <Button>
              <Home className="h-4 w-4" /> Return Home
            </Button>
          </Link>
        </>
      }
    />
  );
}

export function ServerErrorPage() {
  return (
    <SystemStateFrame
      code="500 · Server Error"
      icon={AlertTriangle}
      tone="error"
      title="Something Went Wrong"
      description="Our service encountered an unexpected error while processing your request. Please retry in a moment."
      actions={
        <>
          <Button variant="outline" onClick={() => window.location.reload()}>
            <RefreshCw className="h-4 w-4" /> Retry
          </Button>
          <Link to={APP_ROUTES.HOME}>
            <Button>
              <Home className="h-4 w-4" /> Return Home
            </Button>
          </Link>
        </>
      }
    />
  );
}

export function NetworkUnavailablePage() {
  return (
    <SystemStateFrame
      code="Offline"
      icon={WifiOff}
      tone="warning"
      title="Network Unavailable"
      description="Unable to reach BusGo Cloud servers. Verify your internet connection and retry."
      actions={
        <Button onClick={() => window.location.reload()}>
          <RefreshCw className="h-4 w-4" /> Retry Connection
        </Button>
      }
    />
  );
}

export function MaintenancePage() {
  return (
    <SystemStateFrame
      code="503 · Maintenance"
      icon={Wrench}
      tone="teal"
      title="Scheduled Maintenance"
      description="BusGo Cloud is undergoing brief scheduled infrastructure maintenance. Active trips and tickets remain valid."
      actions={
        <Link to={APP_ROUTES.HOME}>
          <Button variant="outline">
            <RefreshCw className="h-4 w-4" /> Check Availability
          </Button>
        </Link>
      }
    />
  );
}

export function SessionExpiredPage() {
  return (
    <SystemStateFrame
      code="401 · Session Expired"
      icon={Clock}
      tone="warning"
      title="Your Session Has Expired"
      description="For your account security, please sign in again to continue managing your bookings and tickets."
      actions={
        <>
          <Link to={APP_ROUTES.LOGIN}>
            <Button>
              <LogIn className="h-4 w-4" /> Sign In Again
            </Button>
          </Link>
          <Link to={APP_ROUTES.HOME}>
            <Button variant="outline">Return Home</Button>
          </Link>
        </>
      }
    />
  );
}
