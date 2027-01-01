import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Lock, LogIn, Mail } from 'lucide-react';
import { APP_ROUTES, USER_ROLES } from '../../constants/index.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { AuthLayout } from '../../components/layout/AuthLayout.jsx';
import { Button } from '../../components/common/Button.jsx';
import { ErrorAlert } from '../../components/common/UiFeedback.jsx';
import { FormField, PasswordInput, TextInput } from '../../components/forms/FormControls.jsx';

function defaultPortalForRole(role) {
  if (role === USER_ROLES.ADMIN) return APP_ROUTES.ADMIN;
  if (role === USER_ROLES.OPERATOR) return APP_ROUTES.OPERATOR;
  if (role === USER_ROLES.INSPECTOR) return APP_ROUTES.INSPECTOR;
  return APP_ROUTES.PASSENGER;
}

function resolveSafeNext(rawNext) {
  if (!rawNext || typeof rawNext !== 'string') return null;
  if (!rawNext.startsWith('/') || rawNext.startsWith('//')) return null;
  return rawNext;
}

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { login, user, isAuthenticated, loadingSession } = useAuth();
  const toast = useToast();
  const [authError, setAuthError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const safeNext = resolveSafeNext(searchParams.get('next'));

  const {
    register,
    handleSubmit,
    formState: { errors }
  } = useForm({
    defaultValues: { email: '', password: '' }
  });

  if (!loadingSession && isAuthenticated && user) {
    return <Navigate to={safeNext || defaultPortalForRole(user.role)} replace />;
  }

  async function onSubmit(values) {
    setAuthError('');
    setSubmitting(true);
    try {
      const signedInUser = await login({
        email: values.email.trim(),
        password: values.password
      });
      toast.success(`Signed in as ${signedInUser.fullName} (${signedInUser.role})`);
      navigate(safeNext || defaultPortalForRole(signedInUser.role), { replace: true });
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Welcome Back."
      subtitle="Sign in to manage your bookings, tickets and bus passes."
    >
      <ErrorAlert message={authError} title="Sign in unsuccessful" />

      <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4" noValidate>
        <FormField id="login-email" label="Email Address" error={errors.email?.message} required>
          <TextInput
            id="login-email"
            type="email"
            autoComplete="email"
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

        <FormField id="login-password" label="Password" error={errors.password?.message} required>
          <PasswordInput
            id="login-password"
            autoComplete="current-password"
            icon={Lock}
            placeholder="Enter your password"
            error={errors.password?.message}
            {...register('password', { required: 'Password is required' })}
          />
        </FormField>

        <div className="flex items-center justify-end text-xs">
          <Link to={APP_ROUTES.FORGOT_PASSWORD} className="font-semibold text-[#0F766E] hover:underline">
            Forgot password?
          </Link>
        </div>

        <Button type="submit" loading={submitting} className="w-full">
          <LogIn className="h-4 w-4" aria-hidden="true" />
          <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
        </Button>

        <p className="pt-2 text-center text-xs text-[#64748B]">
          New passenger?{' '}
          <Link to={APP_ROUTES.REGISTER} className="font-semibold text-[#0F766E] hover:underline">
            Create passenger account
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
