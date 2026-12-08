import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Building2,
  CheckCircle2,
  Database,
  MapPin,
  PackageSearch,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { listItems } from '../api/itemApi';
import { listMatches } from '../api/matchApi';
import { listClaims } from '../api/claimApi';
import { clearPersonalDemo, fetchDemoStatus, seedPersonalDemo } from '../api/demoApi';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { StatCard } from '../components/common/StatCard';
import { CardSkeleton } from '../components/common/Skeleton';
import { EmptyState } from '../components/common/EmptyState';
import { ItemCard } from '../components/items/ItemCard';

function getTimeGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardPage() {
  const { user, organization } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState([]);
  const [matchesCount, setMatchesCount] = useState(0);
  const [recentMatches, setRecentMatches] = useState([]);
  const [recentClaims, setRecentClaims] = useState([]);
  const [demoStatus, setDemoStatus] = useState({ hasDemoData: false, counts: {} });
  const [demoBusy, setDemoBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterTab, setFilterTab] = useState('all'); // all | lost | found | mine
  const [searchQuery, setSearchQuery] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [allItems, matchesRes, claimsList, demoInfo] = await Promise.all([
        listItems(),
        listMatches({ limit: 5 }),
        listClaims(),
        fetchDemoStatus().catch(() => ({ hasDemoData: false, counts: {} })),
      ]);
      setItems(allItems);
      setMatchesCount(matchesRes.pagination?.total ?? (matchesRes.data?.length || 0));
      setRecentMatches((matchesRes.data || []).slice(0, 3));
      setRecentClaims((claimsList || []).slice(0, 3));
      setDemoStatus(demoInfo);
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          'Unable to load campus recovery overview. Please refresh.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleSeedDemo = async () => {
    setDemoBusy(true);
    try {
      await seedPersonalDemo();
      showToast({
        type: 'success',
        title: 'Personal demo data loaded',
        message: 'Demo items, matches, and claims are private to your account.',
      });
      await loadDashboard();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Demo seed failed',
        message: err.response?.data?.error?.message || 'Could not seed demo data.',
      });
    } finally {
      setDemoBusy(false);
    }
  };

  const handleClearDemo = async () => {
    setDemoBusy(true);
    try {
      await clearPersonalDemo();
      showToast({
        type: 'info',
        title: 'Demo data cleared',
        message: 'Your personal demo records were removed; real reports remain intact.',
      });
      await loadDashboard();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Clear failed',
        message: err.response?.data?.error?.message || 'Could not clear demo data.',
      });
    } finally {
      setDemoBusy(false);
    }
  };

  // Real statistics computed strictly from authenticated backend responses
  const stats = useMemo(() => {
    const myItems = items.filter((item) => {
      const reporterId = typeof item.reportedBy === 'object' ? item.reportedBy.id : item.reportedBy;
      return String(reporterId) === String(user?.id);
    });
    return {
      lostReports: myItems.filter((i) => i.type === 'lost').length,
      foundReports: myItems.filter((i) => i.type === 'found').length,
      potentialMatches: matchesCount,
      recovered: items.filter((i) => i.status === 'recovered').length,
    };
  }, [items, matchesCount, user?.id]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filterTab === 'lost' && item.type !== 'lost') return false;
      if (filterTab === 'found' && item.type !== 'found') return false;
      if (filterTab === 'mine') {
        const reporterId =
          typeof item.reportedBy === 'object' ? item.reportedBy.id : item.reportedBy;
        if (String(reporterId) !== String(user?.id)) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const haystack = [
          item.title,
          item.description,
          item.location?.zone,
          item.aiAnalysis?.brand,
          ...(item.aiAnalysis?.tags || []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [items, filterTab, searchQuery, user?.id]);

  const analyzedCount = useMemo(
    () => items.filter((i) => i.analysisStatus === 'completed').length,
    [items]
  );

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      {/* AI Command Center Header */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-blue-100 bg-gradient-to-r from-white to-[#EAF3FF]/70 p-6 shadow-card sm:flex-row sm:items-center">
        <div>
          <Badge variant="blue">AI Command Center</Badge>
          <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-[#102A56] sm:text-3xl">
            {getTimeGreeting()}, {user?.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Your campus recovery overview for{' '}
            <span className="font-semibold text-[#102A56]">{organization?.name}</span>.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link to="/report?type=lost">
            <Button variant="secondary">
              <Plus className="h-4 w-4" />
              Report Lost Item
            </Button>
          </Link>
          <Link to="/report?type=found">
            <Button>
              <Plus className="h-4 w-4" />
              Report Found Item
            </Button>
          </Link>
          <Link to="/matches">
            <Button variant="dark">
              <Sparkles className="h-4 w-4 text-[#60A5FA]" />
              Explore Matches
            </Button>
          </Link>
        </div>
      </div>

      {/* Real Statistics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Lost Reports" value={stats.lostReports} icon={PackageSearch} accent="navy" />
        <StatCard label="Found Reports" value={stats.foundReports} icon={ShieldCheck} accent="blue" />
        <StatCard
          label="Potential Matches"
          value={stats.potentialMatches}
          icon={Sparkles}
          accent="blue"
        />
        <StatCard
          label="Items Recovered"
          value={stats.recovered}
          icon={CheckCircle2}
          accent="emerald"
        />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Main Content Grid */}
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-blue-100 bg-white p-3.5 shadow-card sm:flex-row sm:items-center">
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: 'all', label: 'All Reports' },
                { key: 'lost', label: 'Lost' },
                { key: 'found', label: 'Found' },
                { key: 'mine', label: 'My Reports' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilterTab(tab.key)}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 ${
                    filterTab === tab.key
                      ? 'bg-[#2563EB] text-white shadow-sm'
                      : 'text-slate-600 hover:bg-[#EFF6FF] hover:text-[#2563EB]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                strokeWidth={1.75}
              />
              <input
                type="text"
                aria-label="Search campus items"
                placeholder="Search title, brand, tags..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-blue-100 bg-[#F7FAFF] py-1.5 pl-8 pr-3 text-xs text-[#102A56] placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
              />
            </div>
          </div>

          {loading ? (
            <div className="grid gap-5 sm:grid-cols-2">
              <CardSkeleton />
              <CardSkeleton />
              <CardSkeleton />
              <CardSkeleton />
            </div>
          ) : filteredItems.length === 0 ? (
            <EmptyState
              icon={PackageSearch}
              title="No matching campus reports"
              description="Submit a lost or found report to begin AI attribute analysis and intelligent matching."
              action={
                <Link to="/report">
                  <Button size="sm">Report an Item</Button>
                </Link>
              }
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2">
              {filteredItems.map((item) => (
                <ItemCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </div>

        {/* AI Activity & Campus Sidebar */}
        <aside className="space-y-6 lg:col-span-4">
          <Card className="p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#102A56]">
              <Activity className="h-4 w-4 text-[#2563EB]" />
              AI Activity
            </div>
            <div className="mt-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between rounded-xl bg-[#F7FAFF] px-3 py-2.5">
                <span className="text-slate-600">Items analyzed by Gemini</span>
                <Badge variant="blue">{analyzedCount}</Badge>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-[#F7FAFF] px-3 py-2.5">
                <span className="text-slate-600">Active potential matches</span>
                <Badge variant="blue">{matchesCount}</Badge>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-[#F7FAFF] px-3 py-2.5">
                <span className="text-slate-600">Recent claims tracked</span>
                <Badge variant="neutral">{recentClaims.length}</Badge>
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#102A56]">Recent Matches</h2>
              <Link to="/matches" className="text-xs font-semibold text-[#2563EB] hover:underline">
                View all
              </Link>
            </div>
            {recentMatches.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                No potential matches yet. Open reports are evaluated automatically.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {recentMatches.map((m) => (
                  <li
                    key={m.id}
                    className="rounded-xl border border-blue-50 bg-[#F7FAFF] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-[#102A56]">
                        {m.foundItem?.title || 'Found Item'}
                      </span>
                      <Badge variant="blue">{m.similarityScore}%</Badge>
                    </div>
                    <p className="mt-1 truncate text-slate-500">
                      Matched with {m.lostItem?.title}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#102A56]">
              <Building2 className="h-4 w-4 text-[#2563EB]" />
              Campus Zones &amp; Desks
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {organization?.campusZones?.map((zone) => (
                <Badge key={zone} variant="neutral">
                  {zone}
                </Badge>
              ))}
            </div>
            <ul className="mt-4 space-y-2 border-t border-blue-50 pt-3 text-xs text-slate-600">
              {organization?.dropoffLocations?.map((loc) => (
                <li key={loc} className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2563EB]" />
                  <span>{loc}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="border-dashed border-blue-200 bg-[#EFF6FF]/40 p-5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#102A56]">
              <Database className="h-4 w-4 text-[#2563EB]" />
              Personal Demo Workspace
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
              Load private demo items, matches, and claims visible only to your account.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {!demoStatus.hasDemoData ? (
                <Button size="sm" onClick={handleSeedDemo} disabled={demoBusy}>
                  {demoBusy ? 'Loading...' : 'Load Demo Data'}
                </Button>
              ) : (
                <Button size="sm" variant="secondary" onClick={handleClearDemo} disabled={demoBusy}>
                  <Trash2 className="h-3.5 w-3.5 text-red-600" />
                  {demoBusy ? 'Clearing...' : 'Clear Demo Data'}
                </Button>
              )}
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
