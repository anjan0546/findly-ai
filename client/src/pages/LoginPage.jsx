import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, ScanSearch, ShieldCheck } from 'lucide-react';
import { fetchPublicOrganizations } from '../api/authApi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { Input } from '../components/common/Input';

export function LoginPage() {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [organizations, setOrganizations] = useState([]);
  const [organizationId, setOrganizationId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchPublicOrganizations()
      .then((orgs) => {
        setOrganizations(orgs);
        if (orgs.length > 0) {
          setOrganizationId(orgs[0]._id);
        }
      })
      .catch(() => {
        setError('Unable to load campus organizations. Ensure the backend server is running.');
      });
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login({ organizationId, email, password });
      showToast({
        type: 'success',
        title: 'Signed in',
        message: 'Welcome to your campus recovery command center.',
      });
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Invalid email or password');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl items-center gap-10 px-4 py-10 sm:px-6 lg:grid-cols-12">
      <div className="hidden rounded-3xl bg-gradient-to-br from-[#102A56] via-[#1E3A8A] to-[#2563EB] p-10 text-white shadow-card-hover lg:col-span-5 lg:block">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm">
          <ScanSearch className="h-5 w-5 text-white" strokeWidth={2} />
        </div>
        <h2 className="mt-6 text-2xl font-bold tracking-tight">
          Intelligence meets simplicity.
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-blue-100">
          Sign in to report lost or found belongings, inspect AI visual matches, and complete
          secure QR-verified handovers on campus.
        </p>
        <div className="mt-8 space-y-3 border-t border-white/15 pt-6 text-xs text-blue-100">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#60A5FA]" />
            Organization-isolated campus records
          </div>
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#60A5FA]" />
            Confidential finder verification evidence
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-md lg:col-span-7">
        <Card className="p-7 sm:p-8">
          <h1 className="text-2xl font-bold text-[#102A56]">Sign in to FINDLY AI</h1>
          <p className="mt-1 text-sm text-slate-500">Select your campus organization to continue</p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-org" className="block text-sm font-medium text-[#102A56]">
                Organization
              </label>
              <select
                id="login-org"
                value={organizationId}
                onChange={(e) => setOrganizationId(e.target.value)}
                required
                className="w-full rounded-xl border border-blue-100 bg-white px-3.5 py-2.5 text-sm text-[#102A56] transition-colors hover:border-blue-200 focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
              >
                {organizations.length === 0 && <option value="">Loading organizations...</option>}
                {organizations.map((org) => (
                  <option key={org._id} value={org._id}>
                    {org.name}
                  </option>
                ))}
              </select>
            </div>

            <Input
              label="Email address"
              type="email"
              leftIcon={Mail}
              placeholder="you@campus.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              leftIcon={Lock}
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="rounded p-1 text-slate-400 hover:text-[#2563EB]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
            />

            <Button type="submit" disabled={submitting || !organizationId} className="w-full">
              {submitting ? 'Signing in...' : 'Sign in'}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            New to FINDLY AI?{' '}
            <Link to="/register" className="font-semibold text-[#2563EB] hover:underline">
              Create an account
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
