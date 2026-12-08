import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, FilePlus2, Home, ScanSearch, Search, ShieldCheck, Sparkles, X } from 'lucide-react';
import { listItems } from '../../api/itemApi';
import { useAuth } from '../../context/AuthContext';

const QUICK_PAGES = [
  { id: 'nav-dashboard', label: 'Dashboard', hint: 'AI campus recovery command center', to: '/dashboard', icon: Home },
  { id: 'nav-report-lost', label: 'Report a Lost Item', hint: 'Submit a new lost report', to: '/report?type=lost', icon: FilePlus2 },
  { id: 'nav-report-found', label: 'Report a Found Item', hint: 'Submit a found item with private evidence', to: '/report?type=found', icon: FilePlus2 },
  { id: 'nav-matches', label: 'Matches', hint: 'Explore AI visual & heuristic matches', to: '/matches', icon: Sparkles },
  { id: 'nav-claims', label: 'Claims', hint: 'Ownership verification & QR recovery', to: '/claims', icon: ShieldCheck },
];

export function CommandPalette({ open, onClose }) {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const inputRef = useRef(null);

  const [query, setQuery] = useState('');
  const [items, setItems] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
      return;
    }
    setTimeout(() => inputRef.current?.focus(), 20);
    if (isAuthenticated) {
      listItems()
        .then((data) => setItems(data || []))
        .catch(() => setItems([]));
    }
  }, [open, isAuthenticated]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pageMatches = QUICK_PAGES.filter(
      (p) => !q || p.label.toLowerCase().includes(q) || p.hint.toLowerCase().includes(q)
    ).map((p) => ({ ...p, kind: 'Page' }));

    const itemMatches = (isAuthenticated ? items : [])
      .filter(
        (item) =>
          !q ||
          item.title?.toLowerCase().includes(q) ||
          item.location?.zone?.toLowerCase().includes(q) ||
          item.category?.toLowerCase().includes(q)
      )
      .slice(0, 6)
      .map((item) => ({
        id: `item-${item.id}`,
        label: item.title,
        hint: `${item.type === 'lost' ? 'Lost' : 'Found'} • ${item.location?.zone || 'Campus'}`,
        to: `/items/${item.id}`,
        icon: ScanSearch,
        kind: 'Item',
      }));

    return [...pageMatches, ...itemMatches];
  }, [query, items, isAuthenticated]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleSelect = (entry) => {
    if (!entry) return;
    onClose();
    navigate(entry.to);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        results.length ? (prev - 1 + results.length) % results.length : 0
      );
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      handleSelect(results[activeIndex]);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick search"
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#102A56]/40 px-4 pt-20 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-modal"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 border-b border-blue-50 px-4 py-3.5">
          <Search className="h-4 w-4 text-[#2563EB]" strokeWidth={1.75} />
          <input
            ref={inputRef}
            type="text"
            aria-label="Search pages or campus items"
            placeholder="Jump to a page or search campus items..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full bg-transparent text-sm text-[#102A56] placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick search"
            className="rounded-lg p-1 text-slate-400 hover:bg-[#EFF6FF] hover:text-[#2563EB]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <ul className="max-h-80 overflow-y-auto p-2">
          {results.length === 0 ? (
            <li className="px-3 py-6 text-center text-xs text-slate-500">
              No matching pages or items found.
            </li>
          ) : (
            results.map((entry, idx) => {
              const Icon = entry.icon;
              const active = idx === activeIndex;
              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => handleSelect(entry)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition-colors duration-100 ${
                      active ? 'bg-[#EFF6FF] text-[#102A56]' : 'text-[#102A56]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0 text-[#2563EB]" strokeWidth={1.75} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{entry.label}</p>
                        <p className="truncate text-xs text-slate-500">{entry.hint}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-medium text-slate-400">{entry.kind}</span>
                      {active && <ArrowRight className="h-3.5 w-3.5 text-[#2563EB]" />}
                    </div>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <div className="flex items-center justify-between border-t border-blue-50 bg-[#F7FAFF] px-4 py-2 text-[11px] text-slate-500">
          <span>Use arrow keys to navigate, Enter to open</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
}
