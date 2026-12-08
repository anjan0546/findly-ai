import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, ScanSearch, ShieldCheck, User as UserIcon } from 'lucide-react';
import { fetchPublicOrganizations } from '../api/authApi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { Input } from '../components/common/Input';

function getPasswordStrength(password) {
  if (!password) return { label: '', width: '0%', color: 'bg-slate-200' };
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) return { label: 'Weak', width: '25%', color: 'bg-red-500' };
  if (score === 2) return { label: 'Fair', width: '50%', color: 'bg-amber-500' };
  if (score === 3) return { label: 'Good', width: '75%', color: 'bg-[#3B82F6]' };
  return { label: 'Strong', width: '100%', color: 'bg-emerald-500' };
}

export function RegisterPage() {
  const { register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [organizations, setOrganizations] = useState([]);
  const [form, setForm] = useState({
    organizationId: '',
    name: '',
    email: '',
    password: '',
    role: 'student',
    campusId: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchPublicOrganizations()
      .then((orgs) => {
        setOrganizations(orgs);
        if (orgs.length > 0) {
          setForm((prev) => ({ ...prev, organizationId: orgs[0]._id }));
        }
      })
      .catch(() => {
        setError('Unable to load campus organizations. Ensure the backend server is running.');
      });
  }, []);

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const strength = getPasswordStrength(form.password);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await register(form);
      showToast({
        type: 'success',
        title: 'Account created',
        message: 'Welcome to FINDLY AI.',
      });
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Registration failed');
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
          Join your campus Lost &amp; Found network.
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-blue-100">
          Create your student or staff account to report lost items, upload photos for AI
          intelligence, and complete verified QR handovers.
        </p>
        <div className="mt-8 space-y-3 border-t border-white/15 pt-6 text-xs text-blue-100">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#60A5FA]" />
            Verified campus-scoped reports and matches
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-md lg:col-span-7">
        <Card className="p-7 sm:p-8">
          <h1 className="text-2xl font-bold text-[#102A56]">Create your account</h1>
          <p className="mt-1 text-sm text-slate-500">Get started with your campus credentials</p>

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
              <label htmlFor="reg-org" className="block text-sm font-medium text-[#102A56]">
                Organization
              </label>
              <select
                id="reg-org"
                value={form.organizationId}
                onChange={handleChange('organizationId')}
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
              label="Full name"
              leftIcon={UserIcon}
              placeholder="Aarav Sharma"
              value={form.name}
              onChange={handleChange('name')}
              minLength={2}
              required
            />

            <Input
              label="Email address"
              type="email"
              leftIcon={Mail}
              placeholder="aarav@campus.edu"
              value={form.email}
              onChange={handleChange('email')}
              required
            />

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="reg-role" className="block text-sm font-medium text-[#102A56]">
                  Role
                </label>
                <select
                  id="reg-role"
                  value={form.role}
                  onChange={handleChange('role')}
                  className="w-full rounded-xl border border-blue-100 bg-white px-3.5 py-2.5 text-sm text-[#102A56] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                >
                  <option value="student">Student</option>
                  <option value="staff">Staff</option>
                </select>
              </div>
              <Input
                label="Campus ID"
                placeholder="e.g. NW2026-104"
                value={form.campusId}
                onChange={handleChange('campusId')}
              />
            </div>

            <div className="space-y-2">
              <Input
                label="Password"
                type={showPassword ? 'text' : 'password'}
                leftIcon={Lock}
                placeholder="Minimum 6 characters"
                value={form.password}
                onChange={handleChange('password')}
                minLength={6}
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
              {form.password && (
                <div className="space-y-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-blue-50">
                    <div
                      className={`h-full transition-all duration-200 ${strength.color}`}
                      style={{ width: strength.width }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Password strength:{' '}
                    <span className="font-medium text-[#102A56]">{strength.label}</span>
                  </p>
                </div>
              )}
            </div>

            <Button type="submit" disabled={submitting || !form.organizationId} className="w-full">
              {submitting ? 'Creating account...' : 'Create account'}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-[#2563EB] hover:underline">
              Sign in
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
