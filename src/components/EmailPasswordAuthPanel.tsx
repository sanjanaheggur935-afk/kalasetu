import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, Shield } from 'lucide-react';
import type { ArtisanProfile, UserAccount } from '../types.ts';
import { INDIAN_STATES_UTS } from '../data/indiaData.ts';
import { apiFetch } from '../lib/api.ts';
import { signInWithGooglePopup, syncFirebaseUserDocs } from '../lib/firebase.ts';
import { isBackendUnavailableError, localLogin, localRegister } from '../lib/localAuth.ts';
import { validatePasswordStrength } from '../utils/craftLogic.ts';

interface EmailPasswordAuthPanelProps {
  role: 'customer' | 'artisan';
  onSuccess: (user: UserAccount, artisanProfile?: ArtisanProfile | null) => void;
  onSwitchRole: () => void;
  compact?: boolean;
}

export function EmailPasswordAuthPanel({
  role,
  onSuccess,
  onSwitchRole,
  compact = false,
}: EmailPasswordAuthPanelProps) {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [name, setName] = useState('');
  const [studioName, setStudioName] = useState('');
  const [location, setLocation] = useState('');
  const [state, setState] = useState('Karnataka');
  const [specialization, setSpecialization] = useState('Traditional Indian Handicrafts');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Forgot Password OTP Modal
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetMsg, setResetMsg] = useState('');

  const pwCheck = validatePasswordStrength(password);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (tab === 'register' && !pwCheck.valid) {
      setError(pwCheck.message);
      return;
    }
    setLoading(true);
    try {
      let res: { user: UserAccount; artisanProfile?: ArtisanProfile | null };
      try {
        res = await apiFetch<{ user: UserAccount; artisanProfile?: ArtisanProfile | null }>('/api/auth/email', {
          method: 'POST',
          body: JSON.stringify({
            mode: tab,
            role,
            email,
            password,
            name,
            studioName,
            location,
            state,
            specialization,
          }),
        });
      } catch (serverError) {
        if (!isBackendUnavailableError(serverError)) throw serverError;
        res =
          tab === 'register'
            ? await localRegister({
                role,
                email,
                password,
                name,
                studioName,
                location,
                state,
                specialization,
              })
            : await localLogin({ role, email, password });
      }
      if (!res?.user) {
        throw new Error('Authentication response did not contain a user.');
      }
      onSuccess(res.user, res.artisanProfile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      const idToken = await signInWithGooglePopup();
      const res = await apiFetch<{ user: UserAccount; artisanProfile?: ArtisanProfile | null }>(
        '/api/auth/firebase-sync',
        {
          method: 'POST',
          body: JSON.stringify({ idToken, role }),
        }
      );
      await syncFirebaseUserDocs({
        displayName: res.user.name,
        preferredLang: res.user.preferredLang,
        accountType: role,
        phone: res.user.phone,
      });
      onSuccess(res.user, res.artisanProfile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In did not complete.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault();
    setResetMsg('');
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail, role }),
      });
      setOtpSent(true);
      setResetMsg(res.message);
    } catch (err) {
      setResetMsg(err instanceof Error ? err.message : 'Could not send reset code.');
    }
  };

  const handleConfirmOtpReset = async (e: FormEvent) => {
    e.preventDefault();
    setResetMsg('');
    try {
      await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail, role, otp: otpCode, newPassword }),
      });
      setResetMsg('Password updated! You can now sign in with your new password.');
      setOtpSent(false);
      setForgotOpen(false);
    } catch (err) {
      setResetMsg(err instanceof Error ? err.message : 'Could not reset password.');
    }
  };

  return (
    <div className={`${compact ? 'p-5' : 'p-8 max-w-lg mx-auto'} bg-[#FBF8F2] border border-[#242421]/15`}>
      <div className="flex items-center justify-between border-b border-[#242421]/10 pb-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-[#5C2B20]">
            {role === 'artisan' ? 'Artisan Studio Portal' : 'Collector Account Portal'}
          </p>
          <h2 className="font-serif-display text-3xl text-[#242421] mt-1">
            {role === 'artisan' ? 'Independent Artisan Access' : 'Collector Sign In'}
          </h2>
        </div>
        <Shield className="w-6 h-6 text-[#183C32]" />
      </div>

      {/* Sign In / Create Account Tabs */}
      <div className="grid grid-cols-2 gap-1 bg-[#EFE8DA] p-1 mt-5">
        <button
          type="button"
          onClick={() => {
            setTab('login');
            setError('');
          }}
          className={`py-2 text-xs font-semibold cursor-pointer ${
            tab === 'login' ? 'bg-[#183C32] text-[#F7F2E9]' : 'text-[#242421]/80'
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('register');
            setError('');
          }}
          className={`py-2 text-xs font-semibold cursor-pointer ${
            tab === 'register' ? 'bg-[#183C32] text-[#F7F2E9]' : 'text-[#242421]/80'
          }`}
        >
          Create Account
        </button>
      </div>

      {error && (
        <div className="mt-4 p-3 bg-[#A65F45]/12 border border-[#A65F45]/30 text-[#7A341C] text-xs">{error}</div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-3.5 text-xs">
        {tab === 'register' && (
          <>
            <div>
              <label className="block mb-1 font-medium">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={role === 'artisan' ? 'Master Artisan Full Name' : 'Your Full Name'}
                className="w-full px-3 py-2.5 bg-[#F7F2E9] border border-[#242421]/15"
              />
            </div>

            {role === 'artisan' && (
              <>
                <div>
                  <label className="block mb-1 font-medium">Workshop / Studio Name</label>
                  <input
                    type="text"
                    required
                    value={studioName}
                    onChange={(e) => setStudioName(e.target.value)}
                    placeholder="e.g., Kaveri Lacquer Studio"
                    className="w-full px-3 py-2.5 bg-[#F7F2E9] border border-[#242421]/15"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block mb-1 font-medium">City / Village</label>
                    <input
                      type="text"
                      required
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g., Channapatna"
                      className="w-full px-3 py-2.5 bg-[#F7F2E9] border border-[#242421]/15"
                    />
                  </div>
                  <div>
                    <label className="block mb-1 font-medium">State / UT</label>
                    <select
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                      className="w-full px-3 py-2.5 bg-[#F7F2E9] border border-[#242421]/15"
                    >
                      {INDIAN_STATES_UTS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block mb-1 font-medium">Craft Specialization</label>
                  <input
                    type="text"
                    required
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                    className="w-full px-3 py-2.5 bg-[#F7F2E9] border border-[#242421]/15"
                  />
                </div>
              </>
            )}
          </>
        )}

        <div>
          <label className="block mb-1 font-medium">Email Address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full px-3 py-2.5 bg-[#F7F2E9] border border-[#242421]/15"
          />
        </div>

        <div>
          <label className="block mb-1 font-medium">Password</label>
          <div className="relative">
            <input
              type={showPw ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={tab === 'register' ? '8+ chars, uppercase, lowercase, number' : 'Enter password'}
              className="w-full pl-3 pr-10 py-2.5 bg-[#F7F2E9] border border-[#242421]/15"
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#242421]/60 cursor-pointer"
            >
              {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          {tab === 'register' && password.length > 0 && (
            <p className={`mt-1 text-[11px] ${pwCheck.valid ? 'text-[#183C32]' : 'text-[#7A341C]'}`}>
              {pwCheck.message}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setResetEmail(email);
              setForgotOpen(true);
            }}
            className="text-[#5C2B20] hover:underline cursor-pointer"
          >
            Forgot Password?
          </button>
          <button type="button" onClick={onSwitchRole} className="text-[#183C32] hover:underline cursor-pointer">
            Switch to {role === 'artisan' ? 'Customer Login' : 'Artisan Login'}
          </button>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 bg-[#183C32] hover:bg-[#112C24] text-[#F7F2E9] font-semibold cursor-pointer disabled:opacity-50"
        >
          {loading ? 'Verifying...' : tab === 'register' ? `Create ${role === 'artisan' ? 'Artisan Studio' : 'Collector'} Account` : 'Sign In Securely'}
        </button>
      </form>

      <div className="mt-4 pt-4 border-t border-[#242421]/10">
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="w-full py-2.5 bg-[#EFE8DA] hover:bg-[#E6D3B3] border border-[#242421]/20 text-xs font-semibold text-[#242421] cursor-pointer"
        >
          Continue with Google ({role === 'artisan' ? 'Artisan' : 'Customer'})
        </button>
      </div>

      {/* Forgot Password OTP Modal */}
      {forgotOpen && (
        <div className="fixed inset-0 z-50 bg-[#1B0F0A]/75 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Reset Password">
          <div className="bg-[#FBF8F2] border border-[#242421]/15 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#242421]/10 pb-2">
              <span className="inline-flex items-center gap-2 font-serif-display text-2xl">
                <KeyRound className="w-5 h-5 text-[#5C2B20]" />
                Reset {role === 'artisan' ? 'Artisan' : 'Customer'} Password
              </span>
              <button type="button" onClick={() => setForgotOpen(false)} className="text-xs underline cursor-pointer">
                Close
              </button>
            </div>

            {resetMsg && <p className="p-2.5 bg-[#EFE8DA] text-xs text-[#7A341C]">{resetMsg}</p>}

            {!otpSent ? (
              <form onSubmit={handleSendOtp} className="space-y-3 text-xs">
                <label className="block font-medium">Registered Email</label>
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                />
                <button type="submit" className="w-full py-2.5 bg-[#183C32] text-[#F7F2E9] font-semibold cursor-pointer">
                  Send 6-Digit OTP Code
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmOtpReset} className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium mb-1">6-Digit OTP Code</label>
                  <input
                    type="text"
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">New Password</label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-3 py-2 bg-[#F7F2E9] border border-[#242421]/15"
                  />
                </div>
                <button type="submit" className="w-full py-2.5 bg-[#5C2B20] text-[#FBF8F2] font-semibold cursor-pointer">
                  Verify Code & Update Password
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
