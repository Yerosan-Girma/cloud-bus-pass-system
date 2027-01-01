import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { ArrowLeft, CheckCircle2, Mail, Send } from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import { authService } from '../../services/apiServices.js';
import { AuthLayout } from '../../components/layout/AuthLayout.jsx';
import { Button } from '../../components/common/Button.jsx';
import { ErrorAlert } from '../../components/common/UiFeedback.jsx';
import { FormField, TextInput } from '../../components/forms/FormControls.jsx';

export function ForgotPasswordPage() {
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(null);

  const {
    register,
    handleSubmit,
    formState: { errors }
  } = useForm();

  async function onSubmit({ email }) {
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await authService.forgotPassword(email);
      setSubmitted(res.data || { resetInitiated: true });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Forgot Password"
      subtitle="Enter the email linked to your account and we will issue reset instructions."
    >
      <ErrorAlert message={errorMsg} />

      {submitted ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" />
              <div>
                <p className="font-semibold">Reset Request Submitted</p>
                <p className="mt-1 text-xs leading-relaxed">
                  If your account exists and email is enabled, check your inbox for a reset link. Contact support if it does not arrive.
                </p>
                {submitted.resetTokenPreview && (
                  <p className="mt-2 rounded bg-white p-2 font-mono text-[11px] break-all border border-emerald-200">
                    Token: {submitted.resetTokenPreview}
                  </p>
                )}
              </div>
            </div>
          </div>
          <Link
            to={APP_ROUTES.RESET_PASSWORD}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0D9488]"
          >
            Enter Reset Token
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4" noValidate>
          <FormField id="forgot-email" label="Email Address" error={errors.email?.message} required>
            <TextInput
              id="forgot-email"
              type="email"
              icon={Mail}
              placeholder="you@example.com"
              error={errors.email?.message}
              {...register('email', { required: 'Email address is required' })}
            />
          </FormField>

          <Button type="submit" loading={submitting} className="w-full">
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'Sending...' : 'Send Reset Link'}</span>
          </Button>
        </form>
      )}

      <div className="mt-5 border-t border-[#E2E8F0] pt-4 text-center">
        <Link
          to={APP_ROUTES.LOGIN}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Return to Sign In
        </Link>
      </div>
    </AuthLayout>
  );
}
