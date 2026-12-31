import { apiClient } from '../../services/apiClient.js';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  HelpCircle,
  Lock,
  Mail,
  QrCode,
  ShieldCheck,
  Smartphone
} from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import { TRANSIT_IMAGES } from '../../assets/index.js';
import { useToast } from '../../context/ToastContext.jsx';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Card } from '../../components/common/Card.jsx';
import { Button } from '../../components/common/Button.jsx';
import { Breadcrumbs } from '../../components/common/Breadcrumbs.jsx';
import { FaqAccordion, Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/common/RadixPrimitives.jsx';
import { FormField, SelectInput, TextInput } from '../../components/forms/FormControls.jsx';

export function AboutPage() {
  return (
    <PublicLayout>
      <Breadcrumbs items={[{ label: 'Home', to: APP_ROUTES.HOME }, { label: 'About Us' }]} />

      <div className="overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white shadow-soft">
        <div className="grid lg:grid-cols-12">
          <div className="p-6 sm:p-10 lg:col-span-7 flex flex-col justify-center">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#CCFBF1] px-3 py-1 text-xs font-bold text-[#0F766E]">
              About BusGo Cloud
            </span>
            <h1 className="text-page-heading font-heading mt-3 text-[#0F172A]">
              Modernizing Intercity Bus Travel &amp; Digital Transit Passes
            </h1>
            <p className="mt-3 text-sm sm:text-base text-[#64748B] leading-relaxed">
              BusGo Cloud is built to replace paper counter queues, lost receipts, and seat overbooking with a
              transparent, resilient digital booking platform for passengers, bus operators, and station inspectors.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to={APP_ROUTES.SEARCH}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0D9488]"
              >
                Book a Trip <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to={APP_ROUTES.PASSES}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                Explore Bus Passes
              </Link>
            </div>
          </div>
          <div className="lg:col-span-5">
            <img
              src={TRANSIT_IMAGES.aboutCorridor.src}
              alt={TRANSIT_IMAGES.aboutCorridor.alt}
              className="h-64 w-full object-cover lg:h-full"
            />
          </div>
        </div>
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <Card title="Our Mission" subtitle="Reliable, transparent mobility for every corridor">
          <p className="text-sm text-[#64748B] leading-relaxed">
            Deliver trustworthy seat reservations, clear pricing, and verifiable digital boarding passes so travelers
            can plan intercity journeys with confidence from any device.
          </p>
        </Card>
        <Card title="Our Vision" subtitle="Connected public and intercity transport">
          <p className="text-sm text-[#64748B] leading-relaxed">
            Empower regional bus operators and boarding staff with real-time fleet scheduling, manifests, and fraud-resistant
            QR validation tools that keep departures punctual and orderly.
          </p>
        </Card>
      </div>

      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            icon: Lock,
            title: 'Row-Locked Reservations',
            desc: 'Concurrent seat selection locks your seats exclusively during the checkout hold window.'
          },
          {
            icon: QrCode,
            title: 'Cryptographic QR Tickets',
            desc: 'Every boarding ticket is signed server-side and can be reissued if your device is lost.'
          },
          {
            icon: CreditCard,
            title: 'Commuter Bus Passes',
            desc: 'Daily, weekly, monthly, route-specific, and multi-ride passes validated at boarding.'
          },
          {
            icon: Smartphone,
            title: 'Accessible Anywhere',
            desc: 'Download ticket PDFs or present mobile QR boarding passes from any phone or desktop.'
          }
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-soft">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#CCFBF1] text-[#0F766E]">
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-3 font-heading text-base font-bold text-[#0F172A]">{item.title}</h3>
              <p className="mt-1 text-xs sm:text-sm text-[#64748B]">{item.desc}</p>
            </div>
          );
        })}
      </div>
    </PublicLayout>
  );
}

export function ContactPage() {
  const toast = useToast();
  const [sent, setSent] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    category: 'Booking Assistance',
    subject: '',
    message: ''
  });

  const [sending, setSending] = useState(false);
  async function submitContact(e) {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    try {
      const { data } = await apiClient.post('/support', form);
      setSent(data.data.id);
      toast.success('Your inquiry was saved.');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <PublicLayout>
      <Breadcrumbs items={[{ label: 'Home', to: APP_ROUTES.HOME }, { label: 'Contact Support' }]} />

      <div className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-5">
          <h1 className="text-page-heading font-heading text-[#0F172A]">Contact &amp; Support</h1>
          <p className="text-sm text-[#64748B] leading-relaxed">
            Need assistance with a seat reservation, ticket PDF reissue, commuter bus pass, or refund status? Send our
            support team your booking or ticket reference.
          </p>

          <Card variant="teal" padding="md">
            <h2 className="font-heading text-sm font-bold text-[#0F766E]">Quick Self-Service Tools</h2>
            <ul className="mt-3 space-y-2.5 text-xs text-[#0F172A]">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
                <span>Sign in to your Passenger Dashboard to download PDFs or rotate a lost ticket QR code.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
                <span>Track refund approvals directly under Passenger &rarr; Refunds.</span>
              </li>
            </ul>
            <Link
              to={APP_ROUTES.FAQ}
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline"
            >
              <HelpCircle className="h-3.5 w-3.5" /> Browse Frequently Asked Questions
            </Link>
          </Card>
        </div>

        <div className="lg:col-span-7">
          <Card title="Send a Support Inquiry" subtitle="Include your booking or ticket reference when available.">
            {sent ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-[#16A34A]" />
                <h3 className="mt-3 font-heading text-lg font-bold text-[#0F172A]">Inquiry Recorded</h3>
                <p className="mt-1 text-sm text-[#64748B]">
                  Thank you, {form.name}. Keep your support reference <strong className="break-all">{sent}</strong> for follow-up.
                </p>
                <Button
                  className="mt-4"
                  variant="outline"
                  onClick={() => {
                    setSent(false);
                    setForm({ name: '', email: '', category: 'Booking Assistance', subject: '', message: '' });
                  }}
                >
                  Submit Another Message
                </Button>
              </div>
            ) : (
              <form onSubmit={submitContact} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="contact-name" label="Full Name" required>
                    <TextInput
                      id="contact-name"
                      required
                      placeholder="Your full name"
                      value={form.name}
                      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    />
                  </FormField>
                  <FormField id="contact-email" label="Email Address" required>
                    <TextInput
                      id="contact-email"
                      type="email"
                      icon={Mail}
                      required
                      placeholder="you@example.com"
                      value={form.email}
                      onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    />
                  </FormField>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="contact-cat" label="Support Category" required>
                    <SelectInput
                      id="contact-cat"
                      value={form.category}
                      onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    >
                      <option value="Booking Assistance">Booking Assistance</option>
                      <option value="Payment & Refunds">Payment &amp; Refunds</option>
                      <option value="Digital Tickets & QR">Digital Tickets &amp; QR</option>
                      <option value="Bus Passes">Bus Passes</option>
                      <option value="Operator Inquiry">Operator Inquiry</option>
                    </SelectInput>
                  </FormField>
                  <FormField id="contact-subject" label="Subject" required>
                    <TextInput
                      id="contact-subject"
                      required
                      placeholder="e.g. Booking bk_123..."
                      value={form.subject}
                      onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                    />
                  </FormField>
                </div>

                <FormField id="contact-msg" label="Message" required>
                  <textarea
                    id="contact-msg"
                    required
                    rows={4}
                    placeholder="Describe your request or include your booking/ticket reference..."
                    value={form.message}
                    onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white p-3.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#CCFBF1]"
                  />
                </FormField>

                <Button type="submit" loading={sending} className="w-full sm:w-auto">
                  Submit Support Inquiry
                </Button>
              </form>
            )}
          </Card>
        </div>
      </div>
    </PublicLayout>
  );
}

const FAQ_CATEGORIES = {
  booking: {
    label: 'Booking',
    items: [
      {
        id: 'b1',
        question: 'How does BusGo Cloud prevent double booking of seats?',
        answer:
          'When you confirm checkout, PostgreSQL acquires row-level seat locks in deterministic order and enforces a partial unique constraint on active seat holds so two travelers cannot reserve the same seat simultaneously.'
      },
      {
        id: 'b2',
        question: 'How long are my selected seats held before payment?',
        answer:
          'Pending seat reservations are held for 10 minutes. If payment is not completed within that window, the seats automatically return to available inventory.'
      }
    ]
  },
  payments: {
    label: 'Payments',
    items: [
      {
        id: 'p1',
        question: 'How are ticket prices calculated?',
        answer:
          'All booking totals (base fare, applicable discounts, and service fees) are computed authoritatively on the server from versioned operator fare policies and locked to your booking snapshot.'
      },
      {
        id: 'p2',
        question: 'What happens if a payment settles after my 10-minute seat hold expired?',
        answer:
          'Late payments never force overbooking. The platform automatically routes late settlements into refund reconciliation and notifies you in your Passenger Dashboard.'
      }
    ]
  },
  tickets: {
    label: 'Digital Tickets',
    items: [
      {
        id: 't1',
        question: 'What if I lose my phone or ticket PDF before boarding?',
        answer:
          'Sign in from any browser to access your ticket and download a fresh PDF, or click Reissue QR to rotate your cryptographic token and permanently invalidate any old copy.'
      },
      {
        id: 't2',
        question: 'Can a single-use ticket be scanned twice?',
        answer:
          'No. Inspector scans atomically mark an ACTIVE ticket as USED in PostgreSQL. Subsequent scans are immediately rejected and flagged.'
      }
    ]
  },
  passes: {
    label: 'Bus Passes',
    items: [
      {
        id: 'bp1',
        question: 'Does a commuter bus pass automatically reserve a seat on intercity coaches?',
        answer:
          'No. A bus pass covers transit fare eligibility under your plan rules (Daily, Weekly, Monthly, Route-Specific, or Multi-Ride). Specific intercity trips may still require seat reservation.'
      },
      {
        id: 'bp2',
        question: 'When does an ON_FIRST_USE bus pass start counting validity days?',
        answer:
          'Passes marked ON_FIRST_USE stay INACTIVE until you click Activate Pass in your Passenger Dashboard, at which point their validity period begins.'
      }
    ]
  },
  cancellations: {
    label: 'Cancellations & Refunds',
    items: [
      {
        id: 'c1',
        question: 'Can I cancel a booking or request a refund?',
        answer:
          'Yes. Pending bookings can be cancelled immediately to release seats. Confirmed paid bookings prior to departure can be submitted for refund review in My Bookings.'
      }
    ]
  },
  security: {
    label: 'Account Security',
    items: [
      {
        id: 's1',
        question: 'Does my QR ticket expose personal phone or payment details?',
        answer:
          'No. QR codes store only an opaque HMAC-signed validation payload. Personal information and payment records remain protected on the server.'
      }
    ]
  }
};

export function FaqPage() {
  return (
    <PublicLayout>
      <Breadcrumbs items={[{ label: 'Home', to: APP_ROUTES.HOME }, { label: 'FAQ' }]} />

      <div className="mx-auto max-w-4xl">
        <div className="mb-8">
          <h1 className="text-page-heading font-heading text-[#0F172A]">Frequently Asked Questions</h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Answers covering seat reservations, ETB payments, QR boarding tickets, bus passes, refunds, and security.
          </p>
        </div>

        <Tabs defaultValue="booking">
          <TabsList className="mb-6 w-full justify-start">
            {Object.entries(FAQ_CATEGORIES).map(([key, group]) => (
              <TabsTrigger key={key} value={key}>
                {group.label}
              </TabsTrigger>
            ))}
          </TabsList>

          {Object.entries(FAQ_CATEGORIES).map(([key, group]) => (
            <TabsContent key={key} value={key}>
              <FaqAccordion items={group.items} />
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </PublicLayout>
  );
}

export function TermsPage() {
  return (
    <PublicLayout>
      <Breadcrumbs items={[{ label: 'Home', to: APP_ROUTES.HOME }, { label: 'Terms & Conditions' }]} />
      <div className="mx-auto max-w-3xl">
        <Card
          title="Terms & Conditions"
          subtitle="Platform Operational Policy Draft — Subject to final operator legal endorsement"
        >
          <div className="space-y-4 text-sm text-[#475569] leading-relaxed">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900">
              Notice: This document reflects current BusGo Cloud operational rules and is presented as a policy draft pending final regional transit authority legal review.
            </div>
            <p>
              <strong>1. Seat Holds:</strong> Unpaid seat reservations remain held for 10 minutes awaiting verified
              payment confirmation, after which seats are automatically released.
            </p>
            <p>
              <strong>2. Late Settlements:</strong> Payments confirmed after hold expiration are automatically routed
              to refund reconciliation and do not override occupied seats.
            </p>
            <p>
              <strong>3. Digital Tickets &amp; Reissue:</strong> Single-use tickets are valid only for the scheduled
              trip and seat specified. Reissuing a ticket invalidates all previously issued QR tokens.
            </p>
            <p>
              <strong>4. Commuter Bus Passes:</strong> Bus passes are non-transferable and subject to operator, route,
              validity window, and ride-allowance constraints defined by the purchased plan.
            </p>
          </div>
        </Card>
      </div>
    </PublicLayout>
  );
}

export function PrivacyPage() {
  return (
    <PublicLayout>
      <Breadcrumbs items={[{ label: 'Home', to: APP_ROUTES.HOME }, { label: 'Privacy Policy' }]} />
      <div className="mx-auto max-w-3xl">
        <Card
          title="Privacy Policy"
          subtitle="Platform Privacy Notice Draft — Data protection & QR security standards"
        >
          <div className="space-y-4 text-sm text-[#475569] leading-relaxed">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900">
              Notice: This privacy statement outlines current technical safeguards and serves as an operational draft prior to final legal publication.
            </div>
            <p className="flex items-start gap-2">
              <ShieldCheck className="mt-1 h-4 w-4 shrink-0 text-[#0F766E]" />
              <span>
                <strong>Zero-PII QR Payloads:</strong> Digital ticket and pass QR codes contain only signed opaque
                validation references and never encode phone numbers, email addresses, or card details.
              </span>
            </p>
            <p>
              <strong>Private Ticket Storage:</strong> PDF boarding tickets and receipts are stored privately and
              delivered solely via authenticated, time-limited download links.
            </p>
            <p>
              <strong>Session Protection:</strong> Refresh tokens are rotated and stored in HttpOnly cookies with
              reuse-family revocation and account lockout protection.
            </p>
          </div>
        </Card>
      </div>
    </PublicLayout>
  );
}
