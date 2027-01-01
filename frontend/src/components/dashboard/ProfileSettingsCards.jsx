import { useEffect, useState } from 'react';
import { CheckCircle2, Lock, Mail, Phone, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { authService } from '../../services/apiServices.js';
import { Button } from '../common/Button.jsx';
import { Card } from '../common/Card.jsx';
import { StatusBadge } from '../common/StatusBadge.jsx';
import { FormField, PasswordInput, PasswordStrengthMeter, TextInput } from '../forms/FormControls.jsx';

export function ProfileSettingsCards({ idPrefix = 'prof', roleLabel = 'Account' }) {
  const { user, setUser } = useAuth();
  const toast = useToast();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [code, setCode] = useState('');
  const [verifyingEmail, setVerifyingEmail] = useState(false);

  useEffect(() => {
    setFullName(user?.fullName || '');
    setPhone(user?.phone || '');
  }, [user?.fullName, user?.phone]);

  const initials = (user?.fullName || 'U')
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  async function saveProfile(e) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await authService.updateMe({
        fullName: fullName.trim(),
        phone: phone.trim() || null
      });
      setUser(updated);
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingProfile(false);
    }
  }

  async function updatePassword(e) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirmation do not match');
      return;
    }
    setSavingPassword(true);
    try {
      await authService.updateMe({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated successfully');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleEmailVerification(confirm) {
    setVerifyingEmail(true);
    try {
      await authService.verifyEmail(confirm ? code.trim() : null);
      if (confirm) {
        setUser(await authService.getMe());
        setCode('');
        toast.success('Email address verified');
      } else {
        toast.success('Verification code sent if email delivery is configured');
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setVerifyingEmail(false);
    }
  }

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card title={`${roleLabel} Profile`} subtitle="Your verified role account details">
        <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] font-heading text-base font-bold text-white">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate font-heading text-sm font-bold text-[#0F172A]">
                {user?.fullName}
              </p>
              <p className="truncate text-xs text-[#64748B]">{user?.email}</p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            <span className="inline-flex items-center gap-1 rounded-md bg-[#CCFBF1] px-2 py-0.5 font-mono text-[10px] font-bold text-[#0F766E]">
              <ShieldCheck className="h-3 w-3" />
              {user?.role}
            </span>
            {user?.status && <StatusBadge status={user.status} />}
          </div>
        </div>

        {!user?.emailVerifiedAt && (
          <div className="mb-4 space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs">
            <p className="font-semibold text-amber-900">Email verification pending</p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                loading={verifyingEmail}
                onClick={() => handleEmailVerification(false)}
              >
                Send Code
              </Button>
              <TextInput
                aria-label="Email verification code"
                placeholder="16-char verification code"
                value={code}
                maxLength={16}
                onChange={(e) => setCode(e.target.value)}
                className="flex-1"
              />
              <Button
                type="button"
                size="sm"
                disabled={verifyingEmail || code.trim().length !== 16}
                onClick={() => handleEmailVerification(true)}
              >
                Verify
              </Button>
            </div>
          </div>
        )}

        <form onSubmit={saveProfile} className="space-y-4">
          <FormField id={`${idPrefix}-email`} label="Account Email">
            <TextInput
              id={`${idPrefix}-email`}
              icon={Mail}
              disabled
              value={user?.email || ''}
            />
          </FormField>
          <FormField id={`${idPrefix}-name`} label="Full Name" required>
            <TextInput
              id={`${idPrefix}-name`}
              icon={User}
              required
              minLength={2}
              maxLength={150}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </FormField>
          <FormField
            id={`${idPrefix}-phone`}
            label="Phone Number"
            hint="Optional: 7 to 15 digits (e.g. +251911000000)"
          >
            <TextInput
              id={`${idPrefix}-phone`}
              icon={Phone}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </FormField>
          <Button type="submit" loading={savingProfile}>
            <CheckCircle2 className="h-4 w-4" />
            Save Profile
          </Button>
        </form>
      </Card>

      <Card
        title="Security & Password"
        subtitle="Use a strong password (minimum 8 characters with uppercase, lowercase, and a number)."
      >
        <form onSubmit={updatePassword} className="space-y-4">
          <FormField id={`${idPrefix}-cp`} label="Current Password" required>
            <PasswordInput
              id={`${idPrefix}-cp`}
              icon={Lock}
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </FormField>
          <FormField
            id={`${idPrefix}-np`}
            label="New Password"
            hint="Must include uppercase, lowercase, and at least one number"
            required
          >
            <PasswordInput
              id={`${idPrefix}-np`}
              icon={Lock}
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <PasswordStrengthMeter password={newPassword} />
          </FormField>
          <FormField
            id={`${idPrefix}-cnp`}
            label="Confirm New Password"
            error={
              confirmPassword && confirmPassword !== newPassword
                ? 'Passwords do not match'
                : ''
            }
            required
          >
            <PasswordInput
              id={`${idPrefix}-cnp`}
              icon={Lock}
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </FormField>
          <Button type="submit" variant="secondary" loading={savingPassword}>
            Update Password
          </Button>
        </form>
      </Card>
    </div>
  );
}
