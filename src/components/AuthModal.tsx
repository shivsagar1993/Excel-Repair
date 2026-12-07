import React, { useEffect, useState } from 'react';
import { KeyRound, Loader2, Lock, Mail, User, X } from 'lucide-react';
import { AuthUser } from '../types/auth';
import {
  googleLoginRequest,
  loginRequest,
  requestOtp,
  signupRequest,
  verifyOtp,
} from '../services/authApi';

export type AuthMode = 'login' | 'signup';

interface AuthModalProps {
  mode: AuthMode | null;
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  mode,
  onClose,
  onSuccess,
}) => {
  const [activeTab, setActiveTab] = useState<'login' | 'signup'>('login');
  const [loginMethod, setLoginMethod] = useState<'otp' | 'password' | 'google-form'>('otp');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (mode) {
      setActiveTab(mode);
    }
    setError(null);
    setOtpSent(false);
    setOtpCode('');
    setDevOtpHint(null);
    setLoginMethod('otp');
  }, [mode]);

  if (!mode) return null;

  const googleClientId = (import.meta as unknown as { env?: Record<string, string> }).env
    ?.VITE_GOOGLE_CLIENT_ID;

  const switchTab = (tab: 'login' | 'signup') => {
    setActiveTab(tab);
    setError(null);
    setOtpSent(false);
    setOtpCode('');
    setDevOtpHint(null);
    setLoginMethod(tab === 'login' ? 'otp' : 'password');
  };

  const handleGetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await requestOtp(email);
      setOtpSent(true);
      setDevOtpHint(res.devOtp ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await verifyOtp(email, otpCode, name);
      onSuccess(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid OTP code.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await loginRequest(email, password);
      onSuccess(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await signupRequest(name, email, password);
      onSuccess(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign up failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleClick = () => {
    setError(null);
    const googleAccounts = (
      window as unknown as {
        google?: {
          accounts?: {
            id?: {
              initialize: (cfg: {
                client_id: string;
                callback: (resp: { credential?: string }) => void;
              }) => void;
              prompt: () => void;
            };
          };
        };
      }
    ).google?.accounts?.id;

    if (googleClientId && googleAccounts) {
      googleAccounts.initialize({
        client_id: googleClientId,
        callback: async (resp) => {
          if (!resp.credential) return;
          setLoading(true);
          try {
            const res = await googleLoginRequest({ credential: resp.credential });
            onSuccess(res.user);
            onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Google sign-in failed.');
          } finally {
            setLoading(false);
          }
        },
      });
      googleAccounts.prompt();
      return;
    }

    setLoginMethod('google-form');
  };

  const handleGoogleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await googleLoginRequest({ email, name });
      onSuccess(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={activeTab === 'signup' ? 'Sign up' : 'Sign in'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#141715] border border-white/[0.12] shadow-2xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-white">
              {activeTab === 'signup' ? 'Create your account' : 'Sign in to REA Excel Repair'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {activeTab === 'signup'
                ? 'New here? Sign up with Google or email.'
                : 'Already have an account? Sign in with Google, OTP, or password.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sign in / Sign up Switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#1b1f1d] border border-white/[0.08] text-xs font-medium">
          <button
            type="button"
            onClick={() => switchTab('login')}
            className={`py-2 rounded-lg transition-colors ${
              activeTab === 'login'
                ? 'bg-[#16a34a] text-white font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => switchTab('signup')}
            className={`py-2 rounded-lg transition-colors ${
              activeTab === 'signup'
                ? 'bg-[#16a34a] text-white font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Sign up
          </button>
        </div>

        {/* Continue with Google */}
        <button
          type="button"
          onClick={handleGoogleClick}
          disabled={loading}
          className="w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-lg bg-white text-slate-900 font-semibold text-sm hover:bg-slate-100 disabled:opacity-60 transition-colors"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
          Continue with Google
        </button>

        <div className="relative flex items-center justify-center">
          <div className="w-full border-t border-white/[0.08]" />
          <span className="px-3 bg-[#141715] text-[11px] uppercase tracking-wider text-slate-500 whitespace-nowrap">
            or with email
          </span>
          <div className="w-full border-t border-white/[0.08]" />
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400">
            {error}
          </div>
        )}

        {loginMethod === 'google-form' ? (
          <form onSubmit={handleGoogleSubmit} className="space-y-3.5">
            {!googleClientId && (
              <div className="p-2.5 rounded-lg bg-[#1b1f1d] border border-white/[0.08] text-[11px] text-slate-400">
                Using local Google sign-in. Add <code className="text-[#facc15]">VITE_GOOGLE_CLIENT_ID</code> in <code className="text-[#facc15]">.env</code> for live Google OAuth.
              </div>
            )}
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Google email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#1b1f1d] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#22c55e]"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">
                Full name (optional)
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full px-3 py-2.5 rounded-lg bg-[#1b1f1d] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#22c55e]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#16a34a] text-white font-semibold text-sm hover:bg-[#15803d] disabled:opacity-60 transition-colors"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Continue with Google
            </button>
          </form>
        ) : activeTab === 'signup' ? (
          <form onSubmit={handleSignup} className="space-y-3.5">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Full name</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#1b1f1d] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#22c55e]"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Email address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#1b1f1d] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#22c55e]"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#1b1f1d] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#22c55e]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#16a34a] text-white font-semibold text-sm hover:bg-[#15803d] disabled:opacity-60 transition-colors"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Create account
            </button>
          </form>
        ) : (
          <>
            {loginMethod === 'otp' && !otpSent && (
              <form onSubmit={handleGetOtp} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-300">Email address</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#1b1f1d] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#22c55e]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#16a34a] text-white font-semibold text-sm hover:bg-[#15803d] disabled:opacity-60 transition-colors"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Get OTP
                </button>
              </form>
            )}

            {loginMethod === 'otp' && otpSent && (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                {devOtpHint && (
                  <div className="p-2.5 rounded-lg bg-[#facc15]/10 border border-[#facc15]/30 text-xs text-[#facc15] flex items-center justify-between">
                    <span>
                      OTP sent to <strong>{email}</strong>
                    </span>
                    <span className="font-mono font-semibold">Code: {devOtpHint}</span>
                  </div>
                )}
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-300">6-digit OTP</label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#1b1f1d] border border-white/10 text-sm text-white tracking-widest font-mono placeholder:text-slate-500 focus:outline-none focus:border-[#22c55e]"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOtpSent(false);
                      setOtpCode('');
                    }}
                    className="px-3.5 py-2.5 rounded-lg border border-white/15 text-slate-300 text-xs font-medium hover:bg-[#1b1f1d]"
                  >
                    Change email
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#16a34a] text-white font-semibold text-sm hover:bg-[#15803d] disabled:opacity-60 transition-colors"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    Verify &amp; Sign in
                  </button>
                </div>
              </form>
            )}

            {loginMethod === 'password' && (
              <form onSubmit={handlePasswordLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-300">Email address</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#1b1f1d] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#22c55e]"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-300">Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#1b1f1d] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#22c55e]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#16a34a] text-white font-semibold text-sm hover:bg-[#15803d] disabled:opacity-60 transition-colors"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Sign in
                </button>
              </form>
            )}

            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setLoginMethod((prev) => (prev === 'password' ? 'otp' : 'password'));
                }}
                className="text-xs text-slate-400 hover:text-[#facc15] transition-colors"
              >
                {loginMethod === 'password' ? 'Use email OTP instead' : 'Use password instead'}
              </button>
            </div>
          </>
        )}

        <div className="pt-2 border-t border-white/[0.08] text-center text-xs text-slate-400">
          {activeTab === 'login' ? (
            <>
              Don&apos;t have an account?{' '}
              <button
                type="button"
                onClick={() => switchTab('signup')}
                className="text-[#facc15] hover:underline font-medium"
              >
                Sign up
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => switchTab('login')}
                className="text-[#facc15] hover:underline font-medium"
              >
                Sign in
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
