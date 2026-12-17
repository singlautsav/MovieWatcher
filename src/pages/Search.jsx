import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  searchContent,
  fetchFromTMDB,
  getTopRated8Plus,
  getNewReleases,
  getFreshOTTReleases,
  getFamilyNight,
  getHiddenGems,
  discoverContent,
} from '../services/tmdb';
import { enrichAndFilterWatchable } from '../services/availability';
import { useUser } from '../context/userContext';
import MovieCard from '../components/MovieCard';
import { Search as SearchIcon, X, Clock, Trash2, Flame, RotateCcw } from 'lucide-react';

const DISCOVERY_CHIPS = [
  {
    id: 'fresh_ott',
    label: '📺 Fresh on OTT',
    fetcher: (page = 1, region = 'ALL') => getFreshOTTReleases('movie', page, region),
    defaultType: 'movie',
  },
  {
    id: 'trending',
    label: '🔥 Trending Today',
    fetcher: (page = 1) => fetchFromTMDB('/trending/all/day', { page }),
    defaultType: 'movie',
  },
  {
    id: 'top_rated',
    label: '⭐ Top Rated 8+',
    fetcher: (page = 1) => getTopRated8Plus('movie', page),
    defaultType: 'movie',
  },
  {
    id: 'new_releases',
    label: '🎬 New Releases',
    fetcher: (page = 1) => getNewReleases('movie', page),
    defaultType: 'movie',
  },
  {
    id: 'family',
    label: '🍿 Family Night',
    fetcher: (page = 1) => getFamilyNight('movie', page),
    defaultType: 'movie',
  },
  {
    id: 'hidden_gems',
    label: '💎 Hidden Gems',
    fetcher: (page = 1) => getHiddenGems('movie', page),
    defaultType: 'movie',
  },
  {
    id: 'action',
    label: '⚡ Action Packed',
    fetcher: (page = 1) =>
      discoverContent('movie', { with_genres: 28, sort_by: 'popularity.desc', page }),
    defaultType: 'movie',
  },
  {
    id: 'scifi',
    label: '🚀 Sci-Fi & Fantasy',
    fetcher: (page = 1) =>
      discoverContent('movie', { with_genres: '878,14', sort_by: 'popularity.desc', page }),
    defaultType: 'movie',
  },
  {
    id: 'tv',
    label: '📺 Binge TV',
    fetcher: (page = 1) =>
      discoverContent('tv', { 'vote_average.gte': 7.8, sort_by: 'popularity.desc', page }),
    defaultType: 'tv',
  },
];

const SearchSkeleton = () => (
  <div className="grid-layout">
    {Array.from({ length: 12 }).map((_, i) => (
      <div key={i} className="skeleton" style={{ height: '200px', borderRadius: '0.5rem' }} />
    ))}
  </div>
);

const Search = () => {
  const { watchRegion } = useUser();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const [query, setQuery] = useState(initialQuery);
  const [activeChip, setActiveChip] = useState(initialQuery ? null : 'trending');
  const [mediaFilter, setMediaFilter] = useState('all');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [recentSearches, setRecentSearches] = useState([]);

  const inputRef = useRef(null);
  const sentinelRef = useRef(null);
  const loadingRef = useRef(false);
  const requestIdRef = useRef(0);
  const prevUrlQRef = useRef(initialQuery);
  const searchParamsRef = useRef(searchParams);
  const setSearchParamsRef = useRef(setSearchParams);
  searchParamsRef.current = searchParams;
  setSearchParamsRef.current = setSearchParams;

  // Load recent searches from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('mw_recent_searches');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setRecentSearches(parsed);
      }
    } catch {
      // Ignore localStorage errors
    }
  }, [watchRegion]);

  const saveRecentSearch = useCallback((searchTerm) => {
    const term = searchTerm.trim();
    if (!term) return;
    try {
      setRecentSearches((prev) => {
        const existing = prev.filter((s) => s.toLowerCase() !== term.toLowerCase());
        const updated = [term, ...existing].slice(0, 6);
        localStorage.setItem('mw_recent_searches', JSON.stringify(updated));
        return updated;
      });
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem('mw_recent_searches');
    } catch {
      // Ignore localStorage errors
    }
  };

  // Sync URL ?q= changes (including clearing when navigating back to /search without ?q=)
  useEffect(() => {
    const urlQ = searchParams.get('q') || '';
    if (urlQ !== prevUrlQRef.current) {
      prevUrlQRef.current = urlQ;
      setQuery(urlQ);
      setActiveChip(urlQ ? null : 'trending');
      setPage(1);
    }
  }, [searchParams]);

  // Fetch results based on search query
  const fetchSearchResults = useCallback(
    async (searchQuery, pageNum = 1, append = false) => {
      const trimmed = searchQuery.trim();
      if (!trimmed) return;

      const requestId = ++requestIdRef.current;
      loadingRef.current = true;
      setLoading(true);
      setError(false);

      try {
        const data = await searchContent(trimmed, pageNum);
        if (requestId !== requestIdRef.current) return;

        if (!data) {
          if (!append) setResults([]);
          setError(true);
          return;
        }

        const raw = Array.isArray(data.results) ? data.results : [];
        const baseFiltered = raw.filter(
          (item) => item.media_type === 'movie' || item.media_type === 'tv'
        );
        const filtered = await enrichAndFilterWatchable(baseFiltered, {
          region: watchRegion,
          ottOnly: false,
        });
        if (requestId !== requestIdRef.current) return;

        setResults((prev) => {
          if (!append) return filtered;
          const existing = new Set(prev.map((i) => `${i.media_type}-${i.id}`));
          return [...prev, ...filtered.filter((i) => !existing.has(`${i.media_type}-${i.id}`))];
        });
        setTotalPages(Math.min(data.total_pages || 1, 500));
        if (!append && pageNum === 1) {
          saveRecentSearch(trimmed);
        }
      } catch {
        if (requestId !== requestIdRef.current) return;
        if (!append) setResults([]);
        setError(true);
      } finally {
        if (requestId === requestIdRef.current) {
          loadingRef.current = false;
          setLoading(false);
        }
      }
    },
    [saveRecentSearch, watchRegion]
  );

  // Fetch chip results with multi-page infinite scroll support
  const fetchChipResults = useCallback(async (chipId, pageNum = 1, append = false) => {
    const chip = DISCOVERY_CHIPS.find((c) => c.id === chipId);
    if (!chip) return;

    const requestId = ++requestIdRef.current;
    loadingRef.current = true;
    setLoading(true);
    setError(false);
    if (!append) setResults([]);

    try {
      const data = await chip.fetcher(pageNum, watchRegion);
      if (requestId !== requestIdRef.current) return;

      if (!data) {
        if (!append) setResults([]);
        setError(true);
        return;
      }

      const raw = Array.isArray(data.results) ? data.results : [];
      const baseWithType = raw
        .filter((item) => item.media_type !== 'person')
        .map((item) => ({
          ...item,
          media_type: item.media_type || chip.defaultType,
        }));
      const withType = await enrichAndFilterWatchable(baseWithType, {
        fallbackType: chip.defaultType,
        region: watchRegion,
        ottOnly: false,
      });
      if (requestId !== requestIdRef.current) return;

      setResults((prev) => {
        if (!append) return withType;
        const existing = new Set(prev.map((i) => `${i.media_type}-${i.id}`));
        return [...prev, ...withType.filter((i) => !existing.has(`${i.media_type}-${i.id}`))];
      });
      setTotalPages(Math.min(data.total_pages || 1, 500));
    } catch {
      if (requestId !== requestIdRef.current) return;
      if (!append) setResults([]);
      setError(true);
    } finally {
      if (requestId === requestIdRef.current) {
        loadingRef.current = false;
        setLoading(false);
      }
    }
  }, [watchRegion]);

  // Handle activeChip click
  const handleChipClick = (chipId) => {
    setActiveChip(chipId);
    setPage(1);
    setQuery('');
    prevUrlQRef.current = '';
    setSearchParamsRef.current({}, { replace: true });
  };

  // Debounced search when query is present; clean chip fetch when query is empty (StrictMode safe)
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      if (searchParamsRef.current.get('q')) {
        prevUrlQRef.current = '';
        setSearchParamsRef.current({}, { replace: true });
      }
      const chipToLoad = activeChip || 'trending';
      if (!activeChip) {
        setActiveChip('trending');
        return;
      }
      setPage(1);
      fetchChipResults(chipToLoad, 1, false);
      return;
    }

    if (activeChip !== null) {
      setActiveChip(null);
    }
    const delayDebounceFn = setTimeout(() => {
      setPage(1);
      prevUrlQRef.current = trimmed;
      if (searchParamsRef.current.get('q') !== trimmed) {
        setSearchParamsRef.current({ q: trimmed }, { replace: true });
      }
      fetchSearchResults(trimmed, 1, false);
    }, 450);

    return () => clearTimeout(delayDebounceFn);
  }, [query, activeChip, fetchChipResults, fetchSearchResults]);

  // Infinite scroll for BOTH text search & discovery chips
  useEffect(() => {
    if (!sentinelRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loadingRef.current && !loading && page < totalPages) {
          const nextPage = page + 1;
          setPage(nextPage);
          if (query.trim()) {
            fetchSearchResults(query, nextPage, true);
          } else if (activeChip) {
            fetchChipResults(activeChip, nextPage, true);
          }
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [loading, page, totalPages, query, activeChip, fetchSearchResults, fetchChipResults]);

  const displayedResults = useMemo(() => {
    if (mediaFilter === 'all') return results;
    return results.filter((item) => (item.media_type || 'movie') === mediaFilter);
  }, [results, mediaFilter]);

  const handleRetry = () => {
    if (query.trim()) {
      fetchSearchResults(query, page, page > 1);
    } else {
      fetchChipResults(activeChip || 'trending', page, page > 1);
    }
  };

  return (
    <div
      className="explore-page search-page-mobile page-enter"
      style={{ minHeight: '100vh', paddingTop: '100px' }}
    >
      {/* Sticky Search Bar */}
      <div className="search-sticky">
        <div
          style={{
            width: '100%',
            maxWidth: '600px',
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            background: 'rgba(255,255,255,0.08)',
            borderRadius: '2rem',
            padding: '0.6rem 1.25rem',
            border: '1px solid rgba(255,255,255,0.14)',
            boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
            transition: 'all 0.3s ease',
          }}
        >
          <SearchIcon
            size={18}
            color="var(--text-muted)"
            style={{ marginRight: '0.75rem', flexShrink: 0 }}
          />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search movies, TV shows, actors..."
            aria-label="Search movies, TV shows, actors"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              color: 'white',
              fontSize: '1rem',
              outline: 'none',
              fontFamily: 'Outfit, sans-serif',
            }}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery('');
                prevUrlQRef.current = '';
                setSearchParamsRef.current({}, { replace: true });
                setActiveChip('trending');
                setPage(1);
              }}
              style={{
                background: 'rgba(255,255,255,0.1)',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                borderRadius: '50%',
                padding: '4px',
              }}
            >
              <X size={16} color="var(--text-muted)" />
            </button>
          )}
        </div>
      </div>

      {/* Recent Searches Pills (if any and not actively searching with query) */}
      {!query && recentSearches.length > 0 && (
        <div className="recent-searches-box">
          <div className="recent-searches-header">
            <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Clock size={14} /> Recent Searches
            </span>
            <button
              type="button"
              onClick={clearRecentSearches}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '3px',
                fontSize: '0.78rem',
              }}
            >
              <Trash2 size={12} /> Clear
            </button>
          </div>
          <div className="recent-searches-pills">
            {recentSearches.map((term, idx) => (
              <button
                key={idx}
                type="button"
                className="recent-pill"
                onClick={() => setQuery(term)}
              >
                <span>{term}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Quick-Discovery Filter Chips */}
      <div className="discovery-chips-container">
        {DISCOVERY_CHIPS.map((chip) => (
          <button
            key={chip.id}
            type="button"
            className={`discovery-chip ${activeChip === chip.id ? 'active' : ''}`}
            onClick={() => handleChipClick(chip.id)}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Media Type Filter Pills & Section Title */}
      <div className="search-results-toolbar">
        {activeChip && !query ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Flame size={20} color="var(--primary)" />
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#fff', margin: 0 }}>
              {DISCOVERY_CHIPS.find((c) => c.id === activeChip)?.label}
            </h2>
          </div>
        ) : (
          <div />
        )}

        <div className="search-media-filters" role="group" aria-label="Filter results by media type">
          {[
            { id: 'all', label: 'All' },
            { id: 'movie', label: 'Movies' },
            { id: 'tv', label: 'TV Shows' },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              className={`search-media-pill ${mediaFilter === pill.id ? 'active' : ''}`}
              onClick={() => setMediaFilter(pill.id)}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Grid Results, Error State, or Empty State */}
      {loading && page === 1 ? (
        <SearchSkeleton />
      ) : error && results.length === 0 ? (
        <div className="error-state-panel glass-panel" role="alert">
          <h2>Unable to load results</h2>
          <p>We couldn&apos;t fetch titles from TMDB right now. Please try again.</p>
          <button type="button" className="btn" onClick={handleRetry}>
            <RotateCcw size={16} />
            <span>Retry</span>
          </button>
        </div>
      ) : displayedResults.length > 0 ? (
        <>
          <div className="grid-layout">
            {displayedResults.map((item) => (
              <MovieCard
                key={`${item.media_type || 'movie'}-${item.id}`}
                item={item}
                type={item.media_type || 'movie'}
              />
            ))}
          </div>

          {error && (
            <div className="inline-error-retry">
              <span>Could not load more results.</span>
              <button type="button" className="row-retry-btn" onClick={handleRetry}>
                <RotateCcw size={14} />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* Infinite scroll sentinel rendered for BOTH active text search AND discovery chips */}
          <div ref={sentinelRef} className="scroll-sentinel" />
          {loading && <div className="loading-spinner" />}
        </>
      ) : results.length > 0 && displayedResults.length === 0 ? (
        <div className="no-results glass-panel">
          <h2>No {mediaFilter === 'tv' ? 'TV shows' : 'movies'} in these results</h2>
          <p>Try switching back to All to see all matching titles.</p>
          <button
            type="button"
            className="btn"
            style={{ marginTop: '1rem' }}
            onClick={() => setMediaFilter('all')}
          >
            Show All Results
          </button>
        </div>
      ) : query.trim() !== '' ? (
        <div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: '3rem', padding: '0 1rem' }}>
          <h2 style={{ fontSize: '1.3rem', marginBottom: '0.5rem', color: '#fff' }}>
            No results found for &quot;{query}&quot;
          </h2>
          <p style={{ fontSize: '0.9rem' }}>
            Try checking your spelling or explore the categories above.
          </p>
        </div>
      ) : (
        <div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: '4rem' }}>
          <SearchIcon size={56} style={{ opacity: 0.15, marginBottom: '1rem' }} />
          <h2 style={{ fontSize: '1.3rem' }}>What do you want to watch?</h2>
        </div>
      )}
    </div>
  );
};

export default Search;
