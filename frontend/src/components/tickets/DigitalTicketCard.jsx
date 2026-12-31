import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Bus, Calendar, Download, ExternalLink, RefreshCw, ShieldCheck, Ticket } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo.jsx';
import { StatusBadge } from '../common/StatusBadge.jsx';
import { Button } from '../common/Button.jsx';
import { formatMoney, formatUtcDateTime } from '../../utils/formatCurrency.js';

export function DigitalTicketCard({
  ticket,
  qrToken = null,
  qrDataUrl = null,
  onDownloadPdf,
  onReissue,
  showDetailsLink = true,
  compact = false
}) {
  if (!ticket) return null;

  const trip = ticket.trip;
  const booking = ticket.booking;
  const origin = trip?.route?.originStation?.city || 'Origin';
  const originStation = trip?.route?.originStation?.name || '';
  const destination = trip?.route?.destinationStation?.city || 'Destination';
  const destStation = trip?.route?.destinationStation?.name || '';
  const tokenValue = qrToken || ticket.qrToken;
  const imageSrc = qrDataUrl || ticket.qrDataUrl;
  const canReissue = ['ACTIVE', 'PENDING_GENERATION'].includes(ticket.status);
  const canDownload = ticket.status !== 'REVOKED';

  return (
    <article className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-ticket">
      {/* Boarding Pass Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0F172A] px-5 py-4 text-white">
        <div className="flex items-center gap-3">
          <BrandLogo variant="dark" compact />
          <span className="hidden sm:inline-block h-4 w-px bg-slate-700" aria-hidden="true" />
          <span className="text-xs font-medium text-slate-300">Digital Boarding Pass</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-semibold text-[#CCFBF1]">{ticket.ticketReference}</span>
          <StatusBadge status={ticket.status} />
        </div>
      </div>

      {/* Main Ticket Body + Perforated QR Section */}
      <div className={`grid ${compact ? 'lg:grid-cols-5' : 'md:grid-cols-12'}`}>
        {/* Trip & Passenger Info */}
        <div className={`${compact ? 'lg:col-span-3' : 'md:col-span-8'} p-5 sm:p-6`}>
          {/* Route Banner */}
          <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] pb-4">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">From</span>
              <p className="font-heading text-lg sm:text-xl font-bold text-[#0F172A]">{origin}</p>
              {originStation && <p className="text-xs text-[#64748B]">{originStation}</p>}
            </div>

            <div className="flex flex-col items-center px-2 text-[#0D9488]">
              <Bus className="h-5 w-5" aria-hidden="true" />
              <div className="mt-1 h-0.5 w-12 sm:w-20 bg-[#CCFBF1]" />
            </div>

            <div className="text-right">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">To</span>
              <p className="font-heading text-lg sm:text-xl font-bold text-[#0F172A]">{destination}</p>
              {destStation && <p className="text-xs text-[#64748B]">{destStation}</p>}
            </div>
          </div>

          {/* Metadata Grid */}
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-xs sm:grid-cols-3">
            <div>
              <dt className="text-[#64748B]">Passenger</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">{ticket.passengerName}</dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Seat Number</dt>
              <dd className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-[#CCFBF1] px-2 py-0.5 font-mono text-sm font-bold text-[#0F766E]">
                {ticket.seatNumber}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Operator</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">{trip?.operator?.name || '-'}</dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Departure</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A] inline-flex items-center gap-1">
                <Calendar className="h-3 w-3 text-[#0D9488]" aria-hidden="true" />
                {formatUtcDateTime(trip?.departureTime)}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Coach Plate</dt>
              <dd className="mt-0.5 font-mono font-semibold text-[#0F172A]">{trip?.bus?.plateNumber || '-'}</dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Booking / Fare</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {booking?.totalAmountMinor
                  ? formatMoney(booking.totalAmountMinor, booking.currency)
                  : booking?.bookingReference || '-'}
              </dd>
            </div>
          </dl>

          {/* Actions */}
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-4 no-print">
            {canDownload && onDownloadPdf && (
              <Button size="sm" onClick={() => onDownloadPdf(ticket)}>
                <Download className="h-3.5 w-3.5" />
                Download PDF
              </Button>
            )}
            {showDetailsLink && (
              <Link
                to={`/passenger/tickets/${ticket.id}`}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                <Ticket className="h-3.5 w-3.5 text-[#0D9488]" />
                View Boarding Pass
                <ExternalLink className="h-3 w-3 text-[#64748B]" />
              </Link>
            )}
            {canReissue && onReissue && (
              <Button size="sm" variant="outline" onClick={() => onReissue(ticket)}>
                <RefreshCw className="h-3.5 w-3.5" />
                Reissue QR ({ticket.reissueCount || 0})
              </Button>
            )}
          </div>
        </div>

        {/* Perforated QR Zone */}
        <div
          className={`${compact ? 'lg:col-span-2' : 'md:col-span-4'} relative flex flex-col items-center justify-center border-t-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 text-center md:border-l-2 md:border-t-0`}
        >
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-soft">
            {tokenValue ? (
              <QRCodeSVG
                value={tokenValue}
                size={148}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#0F172A"
              />
            ) : imageSrc ? (
              <img
                src={imageSrc}
                alt={`Boarding QR for ${ticket.ticketReference}`}
                className="h-36 w-36 object-contain"
              />
            ) : (
              <div className="flex h-36 w-36 items-center justify-center text-xs text-[#64748B]">
                QR pending
              </div>
            )}
          </div>
          <p className="mt-3 font-mono text-[11px] font-bold text-[#0F172A]">{ticket.ticketReference}</p>
          <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#64748B]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#0D9488]" aria-hidden="true" />
            Present at coach boarding gate
          </p>
        </div>
      </div>
    </article>
  );
}
