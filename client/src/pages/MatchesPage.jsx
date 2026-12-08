import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { RefreshCw, Search, Sparkles } from 'lucide-react';
import { dismissMatch, listMatches, rematchItem } from '../api/matchApi';
import { createClaim } from '../api/claimApi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button } from '../components/common/Button';
import { CardSkeleton } from '../components/common/Skeleton';
import { EmptyState } from '../components/common/EmptyState';
import { MatchCard } from '../components/matches/MatchCard';
import { MatchDetails } from '../components/matches/MatchDetails';

const FILTER_CHIPS = [
  { key: 'all', label: 'All' },
  { key: 'potential', label: 'Pending' },
  { key: 'confirmed_by_users', label: 'Verified' },
  { key: 'dismissed', label: 'Dismissed' },
];

export function MatchesPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const itemIdFilter = searchParams.get('itemId') || '';

  const [matches, setMatches] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('score');
  const [loading, setLoading] = useState(true);
  const [rematching, setRematching] = useState(false);
  const [dismissingId, setDismissingId] = useState(null);
  const [claimingId, setClaimingId] = useState(null);
  const [error, setError] = useState('');
  const [selectedMatch, setSelectedMatch] = useState(null);

  const loadMatches = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (statusFilter !== 'all') params.status = statusFilter;
      if (itemIdFilter) params.itemId = itemIdFilter;

      const res = await listMatches(params);
      const clean = (res.data || []).filter((m) => m.visualConsistency !== 'contradictory');
      setMatches(clean);
    } catch (err) {
      setError(
        err.response?.data?.error?.message ||
          'Unable to load matches. Please refresh to try again.'
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter, itemIdFilter]);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  const handleRematch = async () => {
    if (!itemIdFilter) {
      await loadMatches();
      return;
    }
    setRematching(true);
    setError('');
    try {
      await rematchItem(itemIdFilter);
      await loadMatches();
      showToast({
        type: 'success',
        title: 'Rematch complete',
        message: 'Evaluated open campus reports for updated candidates.',
      });
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to run rematch');
    } finally {
      setRematching(false);
    }
  };

  const handleDismiss = async (matchId) => {
    setDismissingId(matchId);
    setError('');
    try {
      await dismissMatch(matchId);
      setSelectedMatch(null);
      showToast({
        type: 'info',
        title: 'Match dismissed',
        message: 'Original lost and found reports remain active.',
      });
      await loadMatches();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to dismiss match');
    } finally {
      setDismissingId(null);
    }
  };

  const handleClaim = async (matchId) => {
    setClaimingId(matchId);
    setError('');
    try {
      const claim = await createClaim(matchId);
      navigate(`/claims/${claim.id}`);
    } catch (err) {
      const msg = err.response?.data?.error?.message || 'Failed to initiate claim';
      setError(msg);
      showToast({ type: 'error', title: 'Claim error', message: msg });
    } finally {
      setClaimingId(null);
    }
  };

  const isLostReporter = (match) => {
    if (!match?.lostItem?.reportedBy || !user?.id) return false;
    const reporterId =
      typeof match.lostItem.reportedBy === 'object'
        ? match.lostItem.reportedBy.id
        : match.lostItem.reportedBy;
    return String(reporterId) === String(user.id);
  };

  const visibleMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? matches.filter((m) =>
          [m.lostItem?.title, m.foundItem?.title, m.matchReason, m.lostItem?.location?.zone]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(q)
        )
      : matches;

    return [...filtered].sort((a, b) => {
      if (sortBy === 'recent') {
        return new Date(b.lastEvaluatedAt || b.createdAt) - new Date(a.lastEvaluatedAt || a.createdAt);
      }
      return (b.similarityScore || 0) - (a.similarityScore || 0);
    });
  }, [matches, searchQuery, sortBy]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-[#102A56]">
            <Sparkles className="h-5 w-5 text-[#2563EB]" strokeWidth={1.75} />
            AI Candidate Matches
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Click any match card to open the side-by-side comparison. Similarity score is not
            ownership probability.
          </p>
        </div>

        <Button variant="secondary" onClick={handleRematch} disabled={rematching || loading}>
          <RefreshCw
            className={`h-4 w-4 ${rematching ? 'animate-spin' : ''}`}
            strokeWidth={1.75}
          />
          {itemIdFilter ? 'Run Rematch' : 'Refresh'}
        </Button>
      </div>

      {/* Filter chips, Search, Sort */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-blue-100 bg-white p-3.5 shadow-card sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-1.5">
          {FILTER_CHIPS.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setStatusFilter(chip.key)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 ${
                statusFilter === chip.key
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-[#EFF6FF] hover:text-[#2563EB]'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-56">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              strokeWidth={1.75}
            />
            <input
              type="text"
              aria-label="Search matches"
              placeholder="Search items or zones..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-blue-100 bg-[#F7FAFF] py-1.5 pl-8 pr-3 text-xs text-[#102A56] placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            />
          </div>

          <select
            aria-label="Sort matches"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="rounded-xl border border-blue-100 bg-white px-3 py-1.5 text-xs font-medium text-[#102A56] focus:border-[#2563EB] focus:outline-none"
          >
            <option value="score">Highest Similarity</option>
            <option value="recent">Most Recent</option>
          </select>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : visibleMatches.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No candidate matches found"
          description="Open lost and found reports remain active and are evaluated automatically when compatible reports arrive."
        />
      ) : (
        <div className="space-y-4">
          {visibleMatches.map((match) => (
            <MatchCard
              key={match.id}
              match={match}
              onViewDetails={setSelectedMatch}
              onDismiss={handleDismiss}
              dismissing={dismissingId === match.id}
              canClaim={isLostReporter(match)}
              onClaim={handleClaim}
              claiming={claimingId === match.id}
            />
          ))}
        </div>
      )}

      <MatchDetails
        match={selectedMatch}
        onClose={() => setSelectedMatch(null)}
        onDismiss={handleDismiss}
        dismissing={dismissingId === selectedMatch?.id}
        canClaim={isLostReporter(selectedMatch)}
        onClaim={handleClaim}
        claiming={claimingId === selectedMatch?.id}
      />
    </div>
  );
}
