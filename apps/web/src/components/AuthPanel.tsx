'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { z } from 'zod';
import { ErrorBanner } from '@/components/ErrorBanner';
import { useAuth } from '@/lib/auth';

type AuthMode = 'login' | 'signup';
type UserIntent = 'BUY' | 'RENT' | 'SELL' | 'BROKER' | 'FACILITY_MANAGER';

const INTENT_OPTIONS: {
  id: UserIntent;
  title: string;
  subtitle: string;
  apiRole: 'PROSPECTIVE_TENANT' | 'OWNER' | 'BROKER' | 'FACILITY_MANAGER';
}[] = [
  {
    id: 'BUY',
    title: 'Buy Property',
    subtitle: 'Search homes for sale & book tours',
    apiRole: 'PROSPECTIVE_TENANT',
  },
  {
    id: 'RENT',
    title: 'Rent Property',
    subtitle: 'Apply for rentals & manage leases',
    apiRole: 'PROSPECTIVE_TENANT',
  },
  {
    id: 'SELL',
    title: 'Sell / List Property',
    subtitle: 'List units with photos & review offers',
    apiRole: 'OWNER',
  },
  {
    id: 'BROKER',
    title: 'Broker / Agent',
    subtitle: 'Manage client listings & site visits',
    apiRole: 'BROKER',
  },
  {
    id: 'FACILITY_MANAGER',
    title: 'Facility Manager',
    subtitle: 'Handle maintenance & repairs',
    apiRole: 'FACILITY_MANAGER',
  },
];

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const signupSchema = z.object({
  fullName: z.string().min(2, 'Full name must be at least 2 characters'),
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  intent: z.enum(['BUY', 'RENT', 'SELL', 'BROKER', 'FACILITY_MANAGER']),
});

const ROLE_HOME: Record<string, string> = {
  OWNER: '/owner',
  BROKER: '/broker',
  ACTIVE_TENANT: '/tenant',
  PROSPECTIVE_TENANT: '/properties',
  FACILITY_MANAGER: '/facility',
  ADMIN: '/admin',
};

export function AuthPanel({ defaultMode = 'login' }: { defaultMode?: AuthMode }) {
  const { login, signup } = useAuth();
  const router = useRouter();

  const [mode, setMode] = useState<AuthMode>(defaultMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [intent, setIntent] = useState<UserIntent>('BUY');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid input');
      return;
    }

    setSubmitting(true);
    try {
      const user = await login(parsed.data);
      router.push(ROLE_HOME[user.role] ?? '/properties');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid email or password');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const parsed = signupSchema.safeParse({ fullName, email, password, intent });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid input');
      return;
    }

    const selected = INTENT_OPTIONS.find((item) => item.id === parsed.data.intent)!;
    setSubmitting(true);
    try {
      await signup({
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        password: parsed.data.password,
        role: selected.apiRole,
      });
      setSuccessMsg('Account created! You can now sign in below.');
      setMode('login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-14">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div role="tablist" className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
              mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
              mode === 'signup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Create Account
          </button>
        </div>

        <h1 className="mt-6 text-2xl font-bold text-slate-900">
          {mode === 'login' ? 'Sign in to PropertySphere' : 'Create Account'}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {mode === 'login'
            ? 'For buyers, renters, property sellers, brokers, and facility managers.'
            : 'Tell us whether you are here to buy, rent, or sell property.'}
        </p>

        {successMsg ? (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {successMsg}
          </div>
        ) : null}

        {error ? (
          <div className="mt-4">
            <ErrorBanner message={error} />
          </div>
        ) : null}

        {mode === 'login' ? (
          <form onSubmit={handleLogin} noValidate className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="block text-xs font-medium text-slate-700">
                Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-medium text-slate-700">
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSignup} noValidate className="mt-6 space-y-4">
            <div>
              <label htmlFor="intent" className="block text-xs font-medium text-slate-700">
                I am here to
              </label>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {INTENT_OPTIONS.slice(0, 3).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setIntent(opt.id)}
                    className={`rounded-lg border p-2.5 text-left transition-colors ${
                      intent === opt.id
                        ? 'border-brand-600 bg-brand-50 text-brand-900'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <p className="text-xs font-semibold">{opt.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{opt.subtitle}</p>
                  </button>
                ))}
              </div>
              <select
                id="intent"
                aria-label="Account Purpose"
                value={intent}
                onChange={(e) => setIntent(e.target.value as UserIntent)}
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              >
                {INTENT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.title} — {opt.subtitle}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="fullName" className="block text-xs font-medium text-slate-700">
                Full Name
              </label>
              <input
                id="fullName"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Aarav Mehta"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>

            <div>
              <label htmlFor="email" className="block text-xs font-medium text-slate-700">
                Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-medium text-slate-700">
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {submitting ? 'Creating account...' : 'Create Account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
