import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { ArrowLeft, CheckCircle2, Lock, Mail, Phone, ShieldCheck, User } from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { bookingService, paymentService } from '../../services/apiServices.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Breadcrumbs, StepIndicator } from '../../components/common/Breadcrumbs.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Card } from '../../components/common/Card.jsx';
import { EmptyState, ErrorAlert } from '../../components/common/UiFeedback.jsx';
import { FormField, TextInput } from '../../components/forms/FormControls.jsx';
import { formatMoney, formatUtcDateTime, makeIdempotencyKey } from '../../utils/formatCurrency.js';

const CHECKOUT_STEPS = [
  { title: 'Select Seats', subtitle: 'Seats chosen' },
  { title: 'Passenger Details', subtitle: 'Traveler info' },
  { title: 'Payment', subtitle: 'Secure checkout' },
  { title: 'Confirmation', subtitle: 'QR boarding pass' }
];

export function BookingCheckoutPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const [submitError, setSubmitError] = useState('');
  const [isConflictError, setIsConflictError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedDetails, setConfirmedDetails] = useState(true);

  const state = location.state || null;
  const bookingIdemKey = useMemo(() => makeIdempotencyKey('bk'), []);
  const paymentIdemKey = useMemo(() => makeIdempotencyKey('pay'), []);

  const {
    register,
    handleSubmit,
    formState: { errors }
  } = useForm({
    defaultValues: {
      passengerName: user?.fullName || '',
      passengerPhone: user?.phone || '',
      passengerEmail: user?.email || ''
    }
  });

  if (!state?.trip || !Array.isArray(state?.selectedSeats) || state.selectedSeats.length === 0) {
    return (
      <PublicLayout>
        <EmptyState
          title="No Seats Selected"
          description="Please choose a scheduled trip and select at least one available seat before checkout."
          action={
            <Button onClick={() => navigate(APP_ROUTES.SEARCH)}>
              Find Bus Trips
            </Button>
          }
        />
      </PublicLayout>
    );
  }

  const { trip, selectedSeats, estimatedTotalMinor } = state;

  async function onSubmit(formValues) {
    if (!confirmedDetails) {
      setSubmitError('Please confirm passenger details and the 10-minute seat hold terms before proceeding.');
      return;
    }
    setSubmitError('');
    setIsConflictError(false);
    setSubmitting(true);
    try {
      const bookingRes = await bookingService.createBooking({
        tripId: trip.id,
        seatIds: selectedSeats.map((s) => s.id),
        travelers: selectedSeats.length > 1 ? selectedSeats.map((s, i) => ({
          seatId: s.id, name: formValues.travelers[i].name, phone: formValues.travelers[i].phone
        })) : undefined,
        passengerName: formValues.passengerName,
        passengerPhone: formValues.passengerPhone,
        passengerEmail: formValues.passengerEmail,
        idempotencyKey: bookingIdemKey
      });

      const booking = bookingRes.booking;
      const paymentRes = await paymentService.initiatePayment({
        bookingId: booking.id,
        idempotencyKey: paymentIdemKey,
        simulateOutcome: 'PENDING'
      });

      toast.success('Seats locked for 10 minutes! Complete payment to issue your QR boarding pass.');
      navigate(
        `${APP_ROUTES.PAYMENT_STATUS}?bookingId=${encodeURIComponent(booking.id)}&paymentId=${encodeURIComponent(paymentRes.payment.id)}`,
        { replace: true }
      );
    } catch (err) {
      setSubmitError(err.message);
      if (err.status === 409 || err.code === 'SEAT_UNAVAILABLE') {
        setIsConflictError(true);
      }
      toast.error(err.message, 'Reservation Failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicLayout>
      <Breadcrumbs
        items={[
          { label: 'Home', to: APP_ROUTES.HOME },
          { label: 'Trip', to: `/trips/${trip.id}` },
          { label: 'Checkout' }
        ]}
      />

      <div className="mb-6">
        <StepIndicator steps={CHECKOUT_STEPS} currentStep={2} />
      </div>

      <div className="mb-4">
        <Link
          to={`/trips/${trip.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Change Seat Selection
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Card
            title="Passenger Information"
            subtitle="Enter the traveler contact details for boarding verification and digital ticket delivery."
          >
            <ErrorAlert
              message={submitError}
              title={isConflictError ? 'Seat availability changed' : 'Checkout could not proceed'}
              onRetry={isConflictError ? () => navigate(`/trips/${trip.id}`) : null}
            />

            <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4" noValidate>
              <FormField id="bk-name" label="Passenger Full Name" error={errors.passengerName?.message} required>
                <TextInput
                  id="bk-name"
                  type="text"
                  icon={User}
                  error={errors.passengerName?.message}
                  {...register('passengerName', {
                    required: 'Passenger full name is required',
                    minLength: { value: 2, message: 'Enter at least 2 characters' }
                  })}
                />
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="bk-phone" label="Mobile Phone" error={errors.passengerPhone?.message} required>
                  <TextInput
                    id="bk-phone"
                    type="tel"
                    icon={Phone}
                    error={errors.passengerPhone?.message}
                    {...register('passengerPhone', {
                      required: 'Phone number is required',
                      minLength: { value: 7, message: 'Enter a valid phone number' }
                    })}
                  />
                </FormField>

                <FormField id="bk-email" label="Email Address" error={errors.passengerEmail?.message} required>
                  <TextInput
                    id="bk-email"
                    type="email"
                    icon={Mail}
                    error={errors.passengerEmail?.message}
                    {...register('passengerEmail', { required: 'Email address is required' })}
                  />
                </FormField>
              </div>

              {selectedSeats.length > 1 && selectedSeats.map((seat, index) => (
                <fieldset key={seat.id} className="grid gap-3 rounded-xl border border-[#E2E8F0] p-4 sm:grid-cols-2">
                  <legend className="px-2 text-xs font-semibold text-[#0F172A]">Seat {seat.seatNumber}</legend>
                  {['name', 'phone'].map((field) => {
                    const fieldError = errors.travelers?.[index]?.[field]?.message;
                    const rules = field === 'name'
                      ? { required: 'Traveler name is required', minLength: { value: 2, message: 'At least 2 characters' } }
                      : { required: 'Traveler phone is required', minLength: { value: 7, message: 'Valid phone required' } };
                    return (
                      <div key={field} className="text-xs">
                        <label htmlFor={`traveler-${index}-${field}`} className="font-medium text-[#0F172A]">
                          {field === 'name' ? 'Traveler name' : 'Traveler phone'}
                        </label>
                        <input
                          id={`traveler-${index}-${field}`}
                          type={field === 'name' ? 'text' : 'tel'}
                          className={`mt-1 min-h-[40px] w-full rounded-lg border px-2.5 py-1.5 text-sm ${
                            fieldError ? 'border-[#DC2626]' : 'border-[#E2E8F0]'
                          }`}
                          maxLength={field === 'name' ? 150 : 32}
                          {...register(`travelers.${index}.${field}`, rules)}
                        />
                        {fieldError && (
                          <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626]">
                            {fieldError}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </fieldset>
              ))}
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                <label className="flex items-start gap-2.5 text-xs text-[#475569] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmedDetails}
                    onChange={(e) => setConfirmedDetails(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0F766E] focus:ring-[#0D9488]"
                  />
                  <span>
                    I confirm these passenger details and authorize BusGo Cloud to place a 10-minute seat hold and
                    calculate the authoritative fare total before payment.
                  </span>
                </label>
              </div>

              <Button type="submit" size="lg" loading={submitting} className="w-full">
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? 'Locking Seats & Initiating Payment...' : 'Confirm Hold & Proceed to Payment'}</span>
              </Button>
            </form>
          </Card>
        </div>

        <aside className="lg:col-span-5">
          <Card variant="elevated" title="Booking Summary" className="sticky top-24">
            <div className="space-y-4 text-xs sm:text-sm">
              <div className="rounded-xl bg-[#0F172A] p-4 text-white">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2DD4BF]">
                  {trip.operator?.name}
                </p>
                <p className="mt-1 font-heading text-base font-bold">
                  {trip.route?.originStation?.city} &rarr; {trip.route?.destinationStation?.city}
                </p>
                <p className="mt-1 text-xs text-slate-300">
                  Departs {formatUtcDateTime(trip.departureTime)}
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-[#64748B]">Selected Seats</span>
                  <span className="font-mono font-bold text-[#0F172A]">
                    {selectedSeats.map((s) => `${s.seatNumber} (${s.seatType})`).join(', ')}
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-[#64748B]">Passenger Count</span>
                  <span className="font-semibold text-[#0F172A]">{selectedSeats.length}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-[#64748B]">Reservation Hold Window</span>
                  <span className="font-semibold text-[#D97706]">10 Minutes</span>
                </div>
              </div>

              <div className="border-t border-[#E2E8F0] pt-3 flex items-center justify-between">
                <span className="font-heading font-bold text-[#0F172A]">Server Fare Estimate</span>
                <span className="font-heading text-xl font-extrabold text-[#0F766E]">
                  {formatMoney(estimatedTotalMinor)}
                </span>
              </div>

              <div className="space-y-2 rounded-xl bg-[#F0FDFA] p-3 text-[11px] text-[#0F766E] border border-[#CCFBF1]">
                <p className="flex items-start gap-1.5 font-medium">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Final base fare, discounts, and service fees are computed authoritatively in PostgreSQL.
                </p>
                <p className="flex items-start gap-1.5 font-medium">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Protected by an idempotency key to prevent duplicate bookings.
                </p>
              </div>
            </div>
          </Card>
        </aside>
      </div>
    </PublicLayout>
  );
}
