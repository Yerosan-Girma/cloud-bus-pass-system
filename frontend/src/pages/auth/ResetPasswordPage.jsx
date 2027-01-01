import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { ArrowLeft, CheckCircle2, KeyRound, Lock } from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import { authService } from '../../services/apiServices.js';
import { useToast } from '../../context/ToastContext.jsx';
import { AuthLayout } from '../../components/layout/AuthLayout.jsx';
import { Button } from '../../components/common/Button.jsx';
import { ErrorAlert } from '../../components/common/UiFeedback.jsx';
import {
  FormField,
  PasswordInput,
  PasswordStrengthMeter,
  TextInput
} from '../../components/forms/FormControls.jsx';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const initialToken = new URLSearchParams(window.location.hash.slice(1)).get('token') || searchParams.get('token') || '';
  const toast = useToast();
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  const {
    register,
    watch,
    handleSubmit,
    formState: { errors }
  } = useForm({
    defaultValues: {
      token: initialToken,
      newPassword: '',
      confirmPassword: ''
    }
  });

  const newPass = watch('newPassword', '');

  async function onSubmit(values) {
    setErrorMsg('');
    setSubmitting(true);
    try {
      await authService.resetPassword({
        token: values.token.trim(),
        newPassword: values.newPassword
      });
      setResetDone(true);
      toast.success('Your password has been updated.');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Reset Password"
      subtitle="Enter your single-use reset token and choose a new secure password."
    >
      <ErrorAlert message={errorMsg} title="Reset failed" />

      {resetDone ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" />
              <div>
                <p className="font-semibold">Password Updated</p>
                <p className="mt-1 text-xs">
                  Your password has been changed and previous sessions revoked. You can now sign in.
                </p>
              </div>
            </div>
          </div>
          <Link
            to={APP_ROUTES.LOGIN}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0D9488]"
          >
            Sign In with New Password
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4" noValidate>
          <FormField id="reset-token" label="Reset Token" error={errors.token?.message} required>
            <TextInput
              id="reset-token"
              type="text"
              icon={KeyRound}
              className="font-mono text-xs"
              placeholder="Paste single-use reset token"
              error={errors.token?.message}
              {...register('token', {
                required: 'Reset token is required',
                minLength: { value: 16, message: 'Token appears incomplete or invalid' }
              })}
            />
          </FormField>

          <FormField id="reset-password" label="New Password" error={errors.newPassword?.message} required>
            <PasswordInput
              id="reset-password"
              icon={Lock}
              placeholder="Choose a strong new password"
              error={errors.newPassword?.message}
              {...register('newPassword', {
                required: 'New password is required',
                minLength: { value: 8, message: 'Minimum 8 characters required' },
                pattern: {
                  value: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/,
                  message: 'Include uppercase, lowercase, and at least one number'
                }
              })}
            />
            <PasswordStrengthMeter password={newPass} />
          </FormField>

          <FormField
            id="reset-confirm"
            label="Confirm New Password"
            error={errors.confirmPassword?.message}
            required
          >
            <PasswordInput
              id="reset-confirm"
              icon={Lock}
              placeholder="Re-enter your new password"
              error={errors.confirmPassword?.message}
              {...register('confirmPassword', {
                required: 'Please confirm your password',
                validate: (val) => val === newPass || 'Passwords do not match'
              })}
            />
          </FormField>

          <Button type="submit" loading={submitting} className="w-full">
            {submitting ? 'Updating Password...' : 'Reset Password'}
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
