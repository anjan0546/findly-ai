import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  ScanSearch,
  Search,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { listMatches } from '../../api/matchApi';
import { listClaims } from '../../api/claimApi';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { Dropdown } from '../common/Dropdown';

const NAV_LINKS = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/report', label: 'Report Item' },
  { to: '/matches', label: 'Matches' },
  { to: '/claims', label: 'Claims' },
];

export function Navbar({ onOpenSearch }) {
  const { isAuthenticated, user, organization, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [updates, setUpdates] = useState([]);

  useEffect(() => {
    if (!isAuthenticated) {
      setUpdates([]);
      return;
    }

    let cancelled = false;
    Promise.all([listMatches({ limit: 3 }), listClaims()])
      .then(([matchesRes, claimsList]) => {
        if (cancelled) return;
        const matchItems = (matchesRes.data || [])
          .filter((m) => m.visualConsistency !== 'contradictory')
          .slice(0, 3)
          .map((m) => ({
            id: `m-${m.id}`,
            title: `Match: ${m.foundItem?.title || 'Found item'}`,
            subtitle: `${m.similarityScore}% similarity with ${m.lostItem?.title || 'lost report'}`,
            to: '/matches',
            kind: 'match',
          }));

        const claimItems = (claimsList || []).slice(0, 3).map((c) => ({
          id: `c-${c.id}`,
          title: `Claim: ${c.foundItem?.title || 'Found item'}`,
          subtitle: `Status: ${c.status.replace(/_/g, ' ')}`,
          to:
            String(c.claimantId) === String(user?.id)
              ? `/claims/${c.id}`
              : `/claims/${c.id}/review`,
          kind: 'claim',
        }));

        setUpdates([...matchItems, ...claimItems].slice(0, 5));
      })
      .catch(() => {
        if (!cancelled) setUpdates([]);
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?.id]);

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-30 border-b border-blue-100/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            to={isAuthenticated ? '/dashboard' : '/'}
            className="flex items-center gap-2.5 focus-visible:outline-none"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] to-[#60A5FA] text-white shadow-sm">
              <ScanSearch className="h-4 w-4" strokeWidth={2} />
            </div>
            <span className="text-base font-bold tracking-tight text-[#102A56]">
              FINDLY <span className="text-[#2563EB]">AI</span>
            </span>
          </Link>
          {organization && (
            <Badge variant="blue" className="hidden sm:inline-flex">
              {organization.name}
            </Badge>
          )}
        </div>

        {isAuthenticated ? (
          <>
            <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
              {NAV_LINKS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `relative rounded-xl px-3.5 py-2 text-sm font-medium transition-all duration-150 ${
                      isActive
                        ? 'bg-[#EFF6FF] text-[#2563EB]'
                        : 'text-slate-600 hover:bg-[#F7FAFF] hover:text-[#102A56]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>

            <div className="hidden items-center gap-2 md:flex">
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="Quick search (Press / or Ctrl+K)"
                className="inline-flex items-center gap-2 rounded-xl border border-blue-100 bg-[#F7FAFF] px-3 py-1.5 text-xs text-slate-500 transition-colors duration-150 hover:border-blue-300 hover:text-[#102A56]"
              >
                <Search className="h-3.5 w-3.5 text-[#2563EB]" strokeWidth={1.75} />
                <span>Search</span>
                <kbd className="rounded border border-blue-100 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                  /
                </kbd>
              </button>

              <Dropdown
                trigger={
                  <button
                    type="button"
                    aria-label="Notifications"
                    className="relative rounded-xl p-2 text-slate-500 transition-colors duration-150 hover:bg-[#EFF6FF] hover:text-[#2563EB]"
                  >
                    <Bell className="h-4 w-4" strokeWidth={1.75} />
                    {updates.length > 0 && (
                      <span
                        aria-hidden="true"
                        className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#2563EB]"
                      />
                    )}
                  </button>
                }
              >
                <div className="border-b border-blue-50 px-3 py-2">
                  <p className="text-xs font-semibold text-[#102A56]">Campus Activity</p>
                </div>
                {updates.length === 0 ? (
                  <div className="px-3 py-4 text-xs text-slate-500">
                    No recent match or claim updates yet.
                  </div>
                ) : (
                  <ul className="max-h-64 divide-y divide-blue-50 overflow-y-auto">
                    {updates.map((u) => (
                      <li key={u.id}>
                        <Link
                          to={u.to}
                          className="flex items-start gap-2.5 rounded-xl px-3 py-2.5 transition-colors hover:bg-[#EFF6FF]/60"
                        >
                          {u.kind === 'match' ? (
                            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563EB]" strokeWidth={1.75} />
                          ) : (
                            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" strokeWidth={1.75} />
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#102A56]">{u.title}</p>
                            <p className="truncate text-[11px] text-slate-500">{u.subtitle}</p>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Dropdown>

              <Dropdown
                trigger={
                  <button
                    type="button"
                    aria-label="Open profile menu"
                    className="flex items-center gap-2 rounded-xl border border-blue-100 bg-white px-2.5 py-1.5 text-sm transition-colors duration-150 hover:border-blue-300"
                  >
                    <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-[#2563EB] to-[#60A5FA] text-xs font-semibold text-white">
                      {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                    </div>
                    <span className="max-w-[110px] truncate text-xs font-medium text-[#102A56]">
                      {user?.name}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
                  </button>
                }
              >
                <div className="border-b border-blue-50 px-3 py-2.5">
                  <p className="truncate text-xs font-semibold text-[#102A56]">{user?.name}</p>
                  <p className="truncate text-[11px] text-slate-500">{user?.email}</p>
                  <div className="mt-2 flex items-center gap-1.5">
                    <Badge variant="neutral" className="capitalize">
                      {user?.role}
                    </Badge>
                    {organization && <Badge variant="blue">{organization.name}</Badge>}
                  </div>
                </div>
                <div className="pt-1">
                  <Link
                    to="/dashboard"
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#102A56] hover:bg-[#EFF6FF]"
                  >
                    <UserIcon className="h-3.5 w-3.5 text-[#2563EB]" strokeWidth={1.75} />
                    Command Center
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50"
                  >
                    <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Sign out
                  </button>
                </div>
              </Dropdown>
            </div>

            <div className="flex items-center gap-2 md:hidden">
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="Quick search"
                className="rounded-xl p-2 text-slate-500 hover:bg-[#EFF6FF] hover:text-[#2563EB]"
              >
                <Search className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={() => setMobileOpen((prev) => !prev)}
                aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
                className="rounded-xl p-2 text-slate-500 hover:bg-[#EFF6FF]"
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-2.5">
            <Link to="/login">
              <Button variant="ghost" size="sm">
                Sign in
              </Button>
            </Link>
            <Link to="/register">
              <Button size="sm">Get started</Button>
            </Link>
          </div>
        )}
      </div>

      {isAuthenticated && mobileOpen && (
        <div className="border-t border-blue-100 bg-white px-4 py-3 md:hidden">
          <div className="mb-3 flex items-center justify-between border-b border-blue-50 pb-3">
            <div>
              <p className="text-sm font-semibold text-[#102A56]">{user?.name}</p>
              <p className="text-xs text-slate-500">
                {organization?.name} • {user?.role}
              </p>
            </div>
            <ShieldCheck className="h-4 w-4 text-emerald-600" strokeWidth={1.75} />
          </div>
          <nav className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `rounded-xl px-3 py-2 text-sm font-medium ${
                    isActive
                      ? 'bg-[#EFF6FF] text-[#2563EB]'
                      : 'text-slate-600 hover:bg-[#F7FAFF]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <button
              type="button"
              onClick={handleLogout}
              className="mt-2 flex items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} />
              Sign out
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
