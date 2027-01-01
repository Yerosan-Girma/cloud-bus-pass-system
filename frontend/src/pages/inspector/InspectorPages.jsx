import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Bus,
  Camera,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  Flashlight,
  History,
  Lock,
  QrCode,
  RefreshCw,
  ScanLine,
  ShieldAlert,
  StopCircle,
  User,
  XCircle
} from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import { authService, inspectorService, operatorService, passService, ticketService } from '../../services/apiServices.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { InspectorLayout } from '../../components/layout/RoleLayouts.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Card } from '../../components/common/Card.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { EmptyState, ErrorAlert, SkeletonBlock } from '../../components/common/UiFeedback.jsx';
import { FormField, PasswordInput, SearchInput, TextInput } from '../../components/forms/FormControls.jsx';
import { formatUtcDateTime, makeIdempotencyKey } from '../../utils/formatCurrency.js';

function VerdictPanel({ verdict, onReset }) {
  if (!verdict) return null;

  const isSuccess = verdict.ok;
  const isDuplicate = !isSuccess && verdict.status === 'ALREADY_USED';

  const boxStyle = isSuccess
    ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
    : isDuplicate
      ? 'border-amber-300 bg-amber-50 text-amber-950'
      : 'border-red-300 bg-red-50 text-red-950';

  const Icon = isSuccess ? CheckCircle2 : isDuplicate ? AlertTriangle : XCircle;
  const iconColor = isSuccess ? 'text-[#16A34A]' : isDuplicate ? 'text-[#D97706]' : 'text-[#DC2626]';

  return (
    <div role="status" aria-live="assertive" className={`rounded-2xl border-2 p-5 shadow-soft ${boxStyle}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Icon className={`mt-0.5 h-7 w-7 shrink-0 ${iconColor}`} />
          <div>
            <p className="font-heading text-base font-extrabold uppercase tracking-wide">
              {isSuccess ? 'Valid — Boarding Approved' : isDuplicate ? 'Already Used — Reject Replay' : `Rejected (${verdict.status})`}
            </p>
            <p className="mt-1 text-sm font-medium">{verdict.message}</p>
          </div>
        </div>
        {onReset && (
          <Button size="sm" variant="outline" onClick={onReset}>
            Next Scan
          </Button>
        )}
      </div>

      {verdict.details && (
        <div className="mt-4 grid gap-2 rounded-xl bg-white/80 p-3 text-xs sm:grid-cols-3 border border-black/5">
          {verdict.details.passengerName && (
            <div>
              <span className="text-[#64748B]">Passenger</span>
              <p className="font-bold text-[#0F172A]">{verdict.details.passengerName}</p>
            </div>
          )}
          {verdict.details.seatNumber && (
            <div>
              <span className="text-[#64748B]">Seat</span>
              <p className="font-mono font-bold text-[#0F766E]">{verdict.details.seatNumber}</p>
            </div>
          )}
          {verdict.details.trip?.route && (
            <div>
              <span className="text-[#64748B]">Route</span>
              <p className="font-semibold text-[#0F172A]">
                {verdict.details.trip.route.originStation?.city} &rarr;{' '}
                {verdict.details.trip.route.destinationStation?.city}
              </p>
            </div>
          )}
          {verdict.details.passReference && (
            <div>
              <span className="text-[#64748B]">Pass Reference</span>
              <p className="font-mono font-bold text-[#0F172A]">{verdict.details.passReference}</p>
            </div>
          )}
          {verdict.details.remainingRides !== undefined && (
            <div>
              <span className="text-[#64748B]">Remaining Rides</span>
              <p className="font-bold text-[#0F172A]">
                {verdict.details.remainingRides == null ? 'Unlimited' : verdict.details.remainingRides}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function QrScannerCore({ mode = 'TICKET' }) {
  const [selectedTripId, setSelectedTripId] = useState('');
  const [qrInput, setQrInput] = useState('');
  const [refInput, setRefInput] = useState('');
  const [verdict, setVerdict] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);

  const toast = useToast();
  const qc = useQueryClient();

  const tripsQ = useQuery({ queryKey: ['inspector-trips'], queryFn: inspectorService.listAssignedTrips });
  const assignedTrips = tripsQ.data || [];

  function stopCamera() {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setTorchOn(false);
    setTorchSupported(false);
  }

  useEffect(() => () => stopCamera(), []);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track || !torchSupported) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {
      toast.info('Flashlight control is not supported on this device.');
    }
  }

  async function submitVerification(tokenValue, referenceValue) {
    if (!tokenValue && !referenceValue) return;
    if (mode !== 'TICKET' && !selectedTripId) {
      toast.error('Select an assigned trip before validating this pass.');
      return;
    }
    setSubmitting(true);
    setVerdict(null);
    try {
      if (mode === 'TICKET') {
        const data = await ticketService.validateTicket({
          ...(tokenValue ? { qrToken: tokenValue } : { ticketReference: referenceValue }),
          ...(selectedTripId ? { tripId: selectedTripId } : {}),
          deviceInfo: 'BusGo Inspector Mobile Scanner'
        });
        setVerdict({
          ok: true,
          status: data.validationResult,
          message: `Ticket ${data.ticket?.ticketReference} verified and marked USED for boarding.`,
          details: data.ticket
        });
        toast.success('Ticket verified for boarding!');
      } else {
        const data = await passService.validatePass({
          ...(tokenValue ? { qrToken: tokenValue } : { passReference: referenceValue }),
          ...(selectedTripId ? { tripId: selectedTripId } : {}),
          idempotencyKey: makeIdempotencyKey('passscan')
        });
        setVerdict({
          ok: true,
          status: 'VALID',
          message: `Bus pass ${data.busPass?.passReference} verified.`,
          details: data.busPass
        });
        toast.success('Bus pass verified!');
      }
      await qc.invalidateQueries({ queryKey: ['inspector-history'] });
    } catch (err) {
      const codeStatus = err?.errors?.[0]?.validationResult || err.code || 'INVALID';
      setVerdict({
        ok: false,
        status: codeStatus,
        message: err.message
      });
      await qc.invalidateQueries({ queryKey: ['inspector-history'] });
    } finally {
      setSubmitting(false);
    }
  }

  async function startCameraScanner() {
    setCameraError('');
    if (!navigator?.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not available in this browser context. Enter the QR payload or reference manually below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);

      const track = stream.getVideoTracks()[0];
      const capabilities = track?.getCapabilities?.();
      if (capabilities && 'torch' in capabilities) {
        setTorchSupported(true);
      }

      const scanLoop = () => {
        if (!streamRef.current || !videoRef.current || !canvasRef.current) return;
        const video = videoRef.current;
        if (video.readyState === video.HAVE_ENOUGH_DATA) {
          const canvas = canvasRef.current;
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'dontInvert'
          });
          if (decoded?.data) {
            setQrInput(decoded.data);
            stopCamera();
            toast.success('QR code captured! Verifying with server...');
            submitVerification(decoded.data, '');
            return;
          }
        }
        rafRef.current = requestAnimationFrame(scanLoop);
      };
      rafRef.current = requestAnimationFrame(scanLoop);
    } catch (err) {
      setCameraError(`Camera permission or hardware error: ${err.message}`);
    }
  }

  return (
    <div className="space-y-5">
      {/* Camera Scanner Card */}
      <Card
        title={mode === 'TICKET' ? 'Scan Boarding Ticket QR' : 'Validate Commuter Bus Pass QR'}
        subtitle="Server-authoritative validation prevents duplicate boarding and forged tokens."
        actions={
          !cameraActive ? (
            <Button size="sm" onClick={startCameraScanner}>
              <Camera className="h-4 w-4" /> Open Camera Scanner
            </Button>
          ) : (
            <div className="flex gap-2">
              {torchSupported && (
                <Button size="sm" variant="outline" onClick={toggleTorch}>
                  <Flashlight className="h-4 w-4" /> {torchOn ? 'Flash Off' : 'Flash On'}
                </Button>
              )}
              <Button size="sm" variant="danger" onClick={stopCamera}>
                <StopCircle className="h-4 w-4" /> Stop Camera
              </Button>
            </div>
          )
        }
      >
        {cameraError && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <p className="font-semibold">Camera unavailable</p>
            <p className="mt-0.5">{cameraError}</p>
          </div>
        )}

        {cameraActive && (
          <div className="relative mb-5 overflow-hidden rounded-2xl border-2 border-[#0D9488] bg-[#0F172A]">
            <video ref={videoRef} autoPlay playsInline muted className="h-64 w-full object-cover sm:h-80" />
            <canvas ref={canvasRef} className="hidden" />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-44 w-44 rounded-2xl border-2 border-[#2DD4BF] shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]" />
            </div>
            <p className="absolute bottom-3 inset-x-0 text-center text-xs font-semibold text-white">
              Align QR code inside frame
            </p>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitVerification(qrInput.trim(), refInput.trim());
          }}
          className="space-y-4"
        >
          <FormField id="insp-trip" label={mode === 'TICKET' ? 'Assigned trip (optional)' : 'Assigned trip (required)'}>
            <select
              id="insp-trip"
              value={selectedTripId}
              onChange={(e) => setSelectedTripId(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-[#0F172A]"
            >
              <option value="">{mode === 'TICKET' ? 'Any authorized trip' : 'Choose a trip'}</option>
              {assignedTrips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.route?.originStation?.city} &rarr; {t.route?.destinationStation?.city} (
                  {formatUtcDateTime(t.departureTime)})
                </option>
              ))}
            </select>
          </FormField>

          <FormField id="insp-qr" label="Signed QR Token Payload">
            <textarea
              id="insp-qr"
              rows={2}
              placeholder="Scanned or pasted signed QR payload..."
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              className="w-full rounded-xl border border-[#E2E8F0] bg-white p-3 font-mono text-xs text-[#0F172A] focus:border-[#0D9488] focus:outline-none"
            />
          </FormField>

          <FormField
            id="insp-ref"
            label={mode === 'TICKET' ? 'Or Manual Ticket Reference' : 'Or Manual Pass Reference'}
          >
            <TextInput
              id="insp-ref"
              className="font-mono"
              placeholder={mode === 'TICKET' ? 'e.g. tkt_...' : 'e.g. pas_...'}
              value={refInput}
              onChange={(e) => setRefInput(e.target.value)}
            />
          </FormField>

          <Button
            type="submit"
            size="lg"
            loading={submitting}
            disabled={(!qrInput.trim() && !refInput.trim()) || submitting}
            className="w-full min-h-[52px] text-base"
          >
            <QrCode className="h-5 w-5" />
            <span>{mode === 'TICKET' ? 'Verify & Board Ticket' : 'Verify Bus Pass'}</span>
          </Button>
        </form>
      </Card>

      <VerdictPanel
        verdict={verdict}
        onReset={() => {
          setVerdict(null);
          setQrInput('');
          setRefInput('');
        }}
      />
    </div>
  );
}

export function InspectorAssignedTripsPage() {
  const tripsQ = useQuery({ queryKey: ['inspector-trips'], queryFn: inspectorService.listAssignedTrips });
  const trips = tripsQ.data || [];

  return (
    <InspectorLayout>
      <div className="space-y-6">
        {/* Mobile-first primary scanner CTA */}
        <div className="rounded-3xl bg-[#0F172A] p-6 text-white shadow-elevated">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0D9488]/30 px-3 py-1 text-xs font-semibold text-[#CCFBF1]">
                <ScanLine className="h-3.5 w-3.5" /> Station Boarding Gate
              </span>
              <h1 className="mt-2 font-heading text-2xl font-bold">Inspector Boarding Desk</h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-300">
                Scan passenger QR tickets or validate commuter passes before departure.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 w-full sm:w-auto">
              <Link to={APP_ROUTES.INSPECTOR_SCAN} className="flex-1 sm:flex-initial">
                <Button size="lg" className="w-full min-h-[50px]">
                  <QrCode className="h-5 w-5" /> Scan Ticket QR
                </Button>
              </Link>
              <Link to={APP_ROUTES.INSPECTOR_VALIDATE_PASS} className="flex-1 sm:flex-initial">
                <Button size="lg" variant="amber" className="w-full min-h-[50px]">
                  <CreditCard className="h-5 w-5" /> Validate Pass
                </Button>
              </Link>
            </div>
          </div>
        </div>

        <Card title="Assigned Bus Trips" subtitle="Departures assigned to your inspector account.">
          {tripsQ.isLoading && <SkeletonBlock rows={3} />}
          {tripsQ.isError && <ErrorAlert message={tripsQ.error?.message} onRetry={tripsQ.refetch} />}
          {!tripsQ.isLoading && trips.length === 0 && (
            <EmptyState icon={Bus} title="No assigned departures found" />
          )}
          <div className="space-y-3">
            {trips.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] p-4"
              >
                <div className="space-y-1 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-heading text-base font-bold text-[#0F172A]">
                      {t.route?.originStation?.city} &rarr; {t.route?.destinationStation?.city}
                    </span>
                    <StatusBadge status={t.status} />
                  </div>
                  <p className="text-[#64748B]">
                    {t.operator?.name} &middot; Coach {t.bus?.plateNumber} ({t.bus?.model}) &middot; Departs{' '}
                    <strong className="text-[#0F172A]">{formatUtcDateTime(t.departureTime)}</strong>
                  </p>
                </div>
                <div className="flex gap-2">
                  <Link to={`${APP_ROUTES.INSPECTOR_BOARDING}?tripId=${encodeURIComponent(t.id)}`}>
                    <Button size="sm" variant="outline">
                      <FileCheck2 className="h-4 w-4" /> Boarding List
                    </Button>
                  </Link>
                  <Link to={APP_ROUTES.INSPECTOR_SCAN}>
                    <Button size="sm">Scan</Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </InspectorLayout>
  );
}

export function InspectorScanTicketPage() {
  return (
    <InspectorLayout>
      <div className="mx-auto max-w-2xl">
        <QrScannerCore mode="TICKET" />
      </div>
    </InspectorLayout>
  );
}

export function InspectorValidatePassPage() {
  return (
    <InspectorLayout>
      <div className="mx-auto max-w-2xl">
        <QrScannerCore mode="PASS" />
      </div>
    </InspectorLayout>
  );
}

export function InspectorBoardingListPage() {
  const [params] = useSearchParams();
  const [selectedTripId, setSelectedTripId] = useState(params.get('tripId') || '');
  const [search, setSearch] = useState('');

  const tripsQ = useQuery({ queryKey: ['inspector-trips'], queryFn: inspectorService.listAssignedTrips });
  const trips = tripsQ.data || [];
  const effectiveTripId = selectedTripId || trips[0]?.id || '';

  const manifestQ = useQuery({
    queryKey: ['inspector-manifest', effectiveTripId],
    queryFn: () => operatorService.getManifest(effectiveTripId),
    refetchInterval: 10000,
    enabled: Boolean(effectiveTripId)
  });

  const bookings = manifestQ.data?.passengerBookings || [];
  const boarding = bookings.flatMap(b => b.tickets || []);
  const boarded = boarding.filter(t => t.status === 'USED').length;
  const filtered = bookings.filter((b) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      b.passengerName?.toLowerCase().includes(q) ||
      b.bookingReference?.toLowerCase().includes(q) ||
      (b.bookingSeats || []).some((s) => s.seatNumber.toLowerCase().includes(q))
    );
  });

  return (
    <InspectorLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-page-heading font-heading text-[#0F172A]">Boarding Manifest</h1>
          <p className="text-sm text-[#64748B]">{boarded} boarded · {boarding.length - boarded} remaining · {boarding.length} tickets</p>
        </div>

        <Card padding="sm">
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              aria-label="Select trip manifest"
              value={effectiveTripId}
              onChange={(e) => setSelectedTripId(e.target.value)}
              className="min-h-[44px] rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A]"
            >
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.route?.originStation?.city} &rarr; {t.route?.destinationStation?.city} ({formatUtcDateTime(t.departureTime)})
                </option>
              ))}
            </select>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search passenger name, ref, or seat..."
            />
          </div>
        </Card>

        <Card
          title="Confirmed Passengers"
          actions={
            <Button size="sm" variant="outline" onClick={() => manifestQ.refetch()}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
          }
        >
          {manifestQ.isLoading && <SkeletonBlock rows={3} />}
          {manifestQ.isError && <ErrorAlert message={manifestQ.error?.message} />}
          {!manifestQ.isLoading && filtered.length === 0 && (
            <EmptyState icon={FileCheck2} title="No confirmed passengers on this trip yet" />
          )}
          <div className="space-y-2.5">
            {filtered.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] p-3.5 text-xs"
              >
                <div>
                  <p className="font-heading text-sm font-bold text-[#0F172A]">{b.passengerName}</p>
                  <p className="text-[#64748B]">
                    Ref <span className="font-mono">{b.bookingReference}</span> &middot; Seats:{' '}
                    <strong className="font-mono text-[#0F766E]">
                      {(b.bookingSeats || []).map((s) => s.seatNumber).join(', ')}
                    </strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(b.tickets || []).map((tk) => (
                    <div key={tk.id} className="inline-flex items-center gap-1.5 rounded-lg bg-[#F8FAFC] px-2.5 py-1 border border-[#E2E8F0]">
                      <span className="font-mono font-semibold">{tk.seatNumber}</span>
                      <StatusBadge status={tk.status} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </InspectorLayout>
  );
}

export function InspectorHistoryPage() {
  const [tripFilter, setTripFilter] = useState('');
  const tripsQ = useQuery({ queryKey: ['inspector-trips'], queryFn: inspectorService.listAssignedTrips });
  const historyQ = useQuery({
    queryKey: ['inspector-history', tripFilter],
    queryFn: () => inspectorService.listValidationHistory(tripFilter ? { tripId: tripFilter } : {})
  });

  const history = historyQ.data || [];

  return (
    <InspectorLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">Scan History</h1>
            <p className="text-sm text-[#64748B]">Audit trail of boarding validations and duplicate scan rejections.</p>
          </div>
          <select
            aria-label="Filter scan history by trip"
            value={tripFilter}
            onChange={(e) => setTripFilter(e.target.value)}
            className="min-h-[42px] rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A]"
          >
            <option value="">All scanned trips</option>
            {(tripsQ.data || []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.route?.originStation?.city} &rarr; {t.route?.destinationStation?.city}
              </option>
            ))}
          </select>
        </div>

        <Card>
          {historyQ.isLoading && <SkeletonBlock rows={3} />}
          {!historyQ.isLoading && history.length === 0 && (
            <EmptyState icon={History} title="No validation scans recorded yet" />
          )}
          <div className="space-y-2.5">
            {history.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] p-3.5 text-xs"
              >
                <div>
                  <p className="font-mono font-bold text-[#0F172A]">
                    {item.ticket?.ticketReference || item.tokenIdPresented || 'Unknown Token'}
                  </p>
                  {item.ticket?.passengerName && (
                    <p className="text-[#475569]">
                      {item.ticket.passengerName} &middot; Seat {item.ticket.seatNumber}
                    </p>
                  )}
                  {item.failureReason && (
                    <p className="mt-1 inline-flex items-center gap-1 font-medium text-[#DC2626]">
                      <ShieldAlert className="h-3.5 w-3.5" /> {item.failureReason}
                    </p>
                  )}
                </div>
                <div className="text-right space-y-1">
                  <StatusBadge status={item.validationResult} />
                  <p className="text-[11px] text-[#64748B]">{formatUtcDateTime(item.validatedAt)}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </InspectorLayout>
  );
}

export function InspectorProfilePage() {
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  async function saveProfile(e) {
    e.preventDefault();
    try {
      const updated = await authService.updateMe({ fullName, phone });
      setUser(updated);
      toast.success('Inspector profile updated');
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function changePass(e) {
    e.preventDefault();
    try {
      await authService.updateMe({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      toast.success('Password updated');
    } catch (err) {
      toast.error(err.message);
    }
  }

  return (
    <InspectorLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-page-heading font-heading text-[#0F172A]">Inspector Profile</h1>
            <p className="text-sm text-[#64748B]">Manage inspector profile and password security.</p>
          </div>
          <Button variant="danger" size="sm" onClick={() => logout()}>
            Sign Out
          </Button>
        </div>
        <div className="grid gap-6 md:grid-cols-2">
        <Card title="Inspector Profile">
          <form onSubmit={saveProfile} className="space-y-4">
            <FormField id="ip-name" label="Full Name">
              <TextInput id="ip-name" icon={User} value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </FormField>
            <FormField id="ip-phone" label="Phone">
              <TextInput id="ip-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </FormField>
            <Button type="submit">Save Profile</Button>
          </form>
        </Card>

        <Card title="Change Password">
          <form onSubmit={changePass} className="space-y-4">
            <FormField id="ip-cp" label="Current Password">
              <PasswordInput id="ip-cp" icon={Lock} value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            </FormField>
            <FormField id="ip-np" label="New Password">
              <PasswordInput id="ip-np" icon={Lock} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </FormField>
            <Button type="submit" variant="secondary">Update Password</Button>
          </form>
        </Card>
      </div>
      </div>
    </InspectorLayout>
  );
}
