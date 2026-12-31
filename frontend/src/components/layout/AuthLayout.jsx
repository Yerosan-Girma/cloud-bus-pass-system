import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, QrCode, ShieldCheck } from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import { TRANSIT_IMAGES } from '../../assets/index.js';
import { BrandLogo } from '../common/BrandLogo.jsx';

export function AuthLayout({ children, title, subtitle }) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] lg:grid lg:grid-cols-12">
      {/* Desktop Visual Showcase Panel */}
      <aside className="relative hidden lg:col-span-5 lg:flex lg:flex-col lg:justify-between overflow-hidden bg-[#0F172A] p-10 text-white xl:col-span-6">
        <img
          src={TRANSIT_IMAGES.authPortrait.src}
          alt={TRANSIT_IMAGES.authPortrait.alt}
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div
          className="absolute inset-0 bg-gradient-to-br from-[#0F172A]/95 via-[#0F172A]/80 to-[#0F766E]/75"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center justify-between">
          <Link to={APP_ROUTES.HOME}>
            <BrandLogo variant="dark" showTagline />
          </Link>
          <Link
            to={APP_ROUTES.HOME}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back Home
          </Link>
        </div>

        <div className="relative z-10 max-w-lg space-y-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0D9488]/25 px-3 py-1 text-xs font-semibold text-[#CCFBF1] ring-1 ring-[#2DD4BF]/30">
            <ShieldCheck className="h-3.5 w-3.5" />
            Verified Digital Intercity Travel
          </span>
          <h2 className="font-heading text-3xl xl:text-4xl font-bold leading-tight text-white">
            Smart reservations, guaranteed seats, and instant digital boarding.
          </h2>
          <ul className="space-y-3 text-sm text-slate-200">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2DD4BF]" />
              <span>Real-time seat selection protected against double booking.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
              <span>Recoverable QR boarding passes and commuter passes on any device.</span>
            </li>
          </ul>
        </div>

        <p className="relative z-10 text-xs text-slate-400">
          BusGo Cloud &middot; Your journey. Simplified.
        </p>
      </aside>

      {/* Authentication Form Panel */}
      <div className="flex min-h-screen flex-col justify-between px-4 py-6 sm:px-8 lg:col-span-7 lg:px-12 xl:col-span-6">
        {/* Compact mobile header */}
        <div className="flex items-center justify-between lg:hidden">
          <Link to={APP_ROUTES.HOME}>
            <BrandLogo compact showTagline />
          </Link>
          <Link
            to={APP_ROUTES.HOME}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Home
          </Link>
        </div>

        <main className="mx-auto my-auto w-full max-w-md py-6">
          {(title || subtitle) && (
            <div className="mb-6">
              {title && <h1 className="text-page-heading font-heading text-[#0F172A]">{title}</h1>}
              {subtitle && <p className="mt-1.5 text-sm text-[#64748B]">{subtitle}</p>}
            </div>
          )}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-elevated sm:p-8">
            {children}
          </div>
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
          <span>BusGo Cloud Transit Platform</span>
          <div className="flex gap-4">
            <Link to={APP_ROUTES.TERMS} className="hover:text-[#0F172A]">Terms</Link>
            <Link to={APP_ROUTES.PRIVACY} className="hover:text-[#0F172A]">Privacy</Link>
            <Link to={APP_ROUTES.CONTACT} className="hover:text-[#0F172A]">Help</Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
