import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Lock, Mail, Phone, User, UserPlus } from 'lucide-react';
import { APP_ROUTES } from '../../constants/index.js';
import { useAuth } from '../../context/AuthContext.jsx';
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

export function RegisterPage() {
  const navigate = useNavigate();
  const { register: registerUser, isAuthenticated, loadingSession } = useAuth();
  const toast = useToast();
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    watch,
    handleSubmit,
    formState: { errors }
  } = useForm({
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
      acceptTerms: false
    }
  });

  if (!loadingSession && isAuthenticated) {
    return <Navigate to={APP_ROUTES.PASSENGER} replace />;
  }

  const passwordVal = watch('password', '');

  async function onSubmit(values) {
    setSubmitError('');
    setSubmitting(true);
    try {
      await registerUser({
        fullName: values.fullName.trim(),
        email: values.email.trim(),
        ...(values.phone?.trim() ? { phone: values.phone.trim() } : {}),
        password: values.password
      });
      toast.success('Passenger account created! Welcome to BusGo Cloud.');
      navigate(APP_ROUTES.PASSENGER, { replace: true });
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Create Account."
      subtitle="Join BusGo Cloud to book intercity bus seats and manage digital commuter passes."
    >
      <ErrorAlert message={submitError} title="Registration could not be completed" />

      <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4" noValidate>
        <FormField id="reg-name" label="Full Name" error={errors.fullName?.message} required>
          <TextInput
            id="reg-name"
            type="text"
            icon={User}
            placeholder="e.g. Abebe Bikila"
            error={errors.fullName?.message}
            {...register('fullName', {
              required: 'Full name is required',
              minLength: { value: 2, message: 'Full name must be at least 2 characters' }
            })}
          />
        </FormField>

        <FormField id="reg-email" label="Email Address" error={errors.email?.message} required>
          <TextInput
            id="reg-email"
            type="email"
            icon={Mail}
            placeholder="you@example.com"
            error={errors.email?.message}
            {...register('email', {
              required: 'Email address is required',
              pattern: {
                value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                message: 'Enter a valid email address'
              }
            })}
          />
        </FormField>

        <FormField
          id="reg-phone"
          label="Phone Number (Optional)"
          hint="Use 7 to 15 digits (e.g. +251911000000)"
          error={errors.phone?.message}
        >
          <TextInput
            id="reg-phone"
            type="tel"
            icon={Phone}
            placeholder="+251911000000"
            error={errors.phone?.message}
            {...register('phone', {
              validate: (val) => {
                const v = (val || '').trim();
                if (!v) return true;
                return /^\+?[0-9]{7,15}$/.test(v) || 'Phone number must be 7-15 digits (optional leading +)';
              }
            })}
          />
        </FormField>

        <FormField id="reg-password" label="Password" error={errors.password?.message} required>
          <PasswordInput
            id="reg-password"
            icon={Lock}
            placeholder="Create a strong password"
            error={errors.password?.message}
            {...register('password', {
              required: 'Password is required',
              minLength: { value: 8, message: 'Minimum 8 characters required' },
              pattern: {
                value: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/,
                message: 'Include uppercase, lowercase, and at least one number'
              }
            })}
          />
          <PasswordStrengthMeter password={passwordVal} />
        </FormField>

        <FormField
          id="reg-confirm"
          label="Confirm Password"
          error={errors.confirmPassword?.message}
          required
        >
          <PasswordInput
            id="reg-confirm"
            icon={Lock}
            placeholder="Re-enter your password"
            error={errors.confirmPassword?.message}
            {...register('confirmPassword', {
              required: 'Please confirm your password',
              validate: (val) => val === passwordVal || 'Passwords do not match'
            })}
          />
        </FormField>

        <div>
          <label className="flex items-start gap-2.5 text-xs text-[#475569] cursor-pointer">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0F766E] focus:ring-[#0D9488]"
              {...register('acceptTerms', {
                required: 'Please accept the Terms and Privacy Policy to continue'
              })}
            />
            <span>
              I agree to the{' '}
              <Link to={APP_ROUTES.TERMS} className="font-semibold text-[#0F766E] hover:underline">
                Terms &amp; Conditions
              </Link>{' '}
              and{' '}
              <Link to={APP_ROUTES.PRIVACY} className="font-semibold text-[#0F766E] hover:underline">
                Privacy Policy
              </Link>
              .
            </span>
          </label>
          {errors.acceptTerms && (
            <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626]">
              {errors.acceptTerms.message}
            </p>
          )}
        </div>

        <Button type="submit" loading={submitting} className="w-full">
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span>{submitting ? 'Creating Account...' : 'Create Account'}</span>
        </Button>

        <p className="pt-2 text-center text-xs text-[#64748B]">
          Already have an account?{' '}
          <Link to={APP_ROUTES.LOGIN} className="font-semibold text-[#0F766E] hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
