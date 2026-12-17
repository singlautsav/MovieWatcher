import { useEffect, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link, useParams } from 'react-router-dom';
import {
  discoverContent,
  searchContent,
  getGenres,
  fetchFromTMDB,
  getTopRated8Plus,
  getNewReleases,
  getFreshOTTReleases,
  getFamilyNight,
  getHiddenGems,
  buildOttDiscoverParams,
} from '../services/tmdb';
import { enrichAndFilterWatchable } from '../services/availability';
import { useUser } from '../context/userContext';
import MovieCard from '../components/MovieCard';
import { Search, Filter, Star, X, RotateCcw } from 'lucide-react';

const EXPLORE_DISCOVERY_CHIPS = [
  {
    id: 'fresh_ott',
    label: '📺 Fresh on OTT',
    fetcher: (mediaType, page = 1, region = 'ALL') =>
      getFreshOTTReleases(mediaType || 'movie', page, region),
  },
  {
    id: 'trending',
    label: '🔥 Trending Today',
    fetcher: (mediaType, page = 1) =>
      fetchFromTMDB(`/trending/${mediaType === 'tv' ? 'tv' : 'movie'}/day`, { page }),
  },
  {
    id: 'top_rated_8',
    label: '⭐ Top Rated 8+',
    fetcher: (mediaType, page = 1) => getTopRated8Plus(mediaType || 'movie', page),
  },
  {
    id: 'new_releases',
    label: '🎬 New Releases',
    fetcher: (mediaType, page = 1) => getNewReleases(mediaType || 'movie', page),
  },
  {
    id: 'family',
    label: '🍿 Family Night',
    fetcher: (mediaType, page = 1) => getFamilyNight(mediaType || 'movie', page),
  },
  {
    id: 'hidden_gems',
    label: '💎 Hidden Gems',
    fetcher: (mediaType, page = 1) => getHiddenGems(mediaType || 'movie', page),
  },
  {
    id: 'action',
    label: '⚡ Action Packed',
    fetcher: (mediaType, page = 1) =>
      discoverContent(mediaType || 'movie', {
        with_genres: mediaType === 'tv' ? 10759 : 28,
        sort_by: 'popularity.desc',
        page,
      }),
  },
  {
    id: 'scifi',
    label: '🚀 Sci-Fi & Fantasy',
    fetcher: (mediaType, page = 1) =>
      discoverContent(mediaType || 'movie', {
        with_genres: mediaType === 'tv' ? 10765 : '878,14',
        sort_by: 'popularity.desc',
        page,
      }),
  },
  {
    id: 'comedy',
    label: '😂 Comedy',
    fetcher: (mediaType, page = 1) =>
      discoverContent(mediaType || 'movie', {
        with_genres: 35,
        sort_by: 'popularity.desc',
        page,
      }),
  },
];

const useIsMobile = () => {
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 900);
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth <= 900);
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, []);
  return isMobile;
};

const Explore = () => {
  const { type } = useParams();
  const { watchRegion } = useUser();
  const mediaType = type === 'tv' ? 'tv' : 'movie';
  const isMobile = useIsMobile();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [genres, setGenres] = useState([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [activeChip, setActiveChip] = useState(null);
  const [selectedGenre, setSelectedGenre] = useState('');
  const [minRating, setMinRating] = useState(0);
  const [sortBy, setSortBy] = useState('popularity.desc');
  const [isSearchMode, setIsSearchMode] = useState(false);

  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    if (!showFilters) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setShowFilters(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showFilters]);

  useEffect(() => {
    if (!isMobile || !showFilters) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isMobile, showFilters]);
  const sentinelRef = useRef(null);
  const loadingRef = useRef(false);
  const requestIdRef = useRef(0);

  // Reset genre, chip, search, page & error when switching movie <-> tv
  useEffect(() => {
    let cancelled = false;
    setSelectedGenre('');
    setActiveChip(null);
    setSearchQuery('');
    setSubmittedQuery('');
    setIsSearchMode(false);
    setPage(1);
    setItems([]);
    setError(false);

    getGenres(mediaType).then((data) => {
      if (!cancelled) {
        setGenres(Array.isArray(data?.genres) ? data.genres : []);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [mediaType]);

  const fetchResults = useCallback(
    async (pageNum = 1, append = false) => {
      const requestId = ++requestIdRef.current;
      loadingRef.current = true;
      setLoading(true);
      setError(false);

      try {
        let data = null;

        if (isSearchMode && submittedQuery !== '') {
          data = await searchContent(submittedQuery, pageNum);
        } else if (activeChip) {
          const chip = EXPLORE_DISCOVERY_CHIPS.find((c) => c.id === activeChip);
          if (chip) {
            data = await chip.fetcher(mediaType, pageNum, watchRegion);
          }
        } else {
          const effectiveSortBy =
            mediaType === 'tv' && sortBy.startsWith('primary_release_date')
              ? sortBy.replace('primary_release_date', 'first_air_date')
              : sortBy;
          const params = buildOttDiscoverParams(
            mediaType,
            {
              page: pageNum,
              sort_by: effectiveSortBy,
              'vote_average.gte': Number(minRating),
              ...(selectedGenre ? { with_genres: selectedGenre } : {}),
            },
            {
              ottOnly: true,
              region: watchRegion,
            }
          );
          data = await discoverContent(mediaType, params);
        }

        if (requestId !== requestIdRef.current) return;

        if (!data) {
          if (!append) setItems([]);
          setError(true);
          return;
        }

        const results = Array.isArray(data.results) ? data.results : [];
        const baseFormatted = results
          .filter((item) =>
            isSearchMode ? item.media_type === 'movie' || item.media_type === 'tv' : true
          )
          .map((item) => ({
            ...item,
            media_type: item.media_type || mediaType,
          }));

        const formatted = await enrichAndFilterWatchable(baseFormatted, {
          fallbackType: mediaType,
          region: watchRegion,
          ottOnly: !isSearchMode,
        });
        if (requestId !== requestIdRef.current) return;

        setItems((prev) => {
          if (!append) return formatted;
          const existing = new Set(prev.map((i) => `${i.media_type}-${i.id}`));
          return [
            ...prev,
            ...formatted.filter((i) => !existing.has(`${i.media_type}-${i.id}`)),
          ];
        });
        setTotalPages(Math.min(data.total_pages || 1, 500));
      } catch {
        if (requestId !== requestIdRef.current) return;
        if (!append) setItems([]);
        setError(true);
      } finally {
        if (requestId === requestIdRef.current) {
          loadingRef.current = false;
          setLoading(false);
        }
      }
    },
    [
      mediaType,
      isSearchMode,
      submittedQuery,
      sortBy,
      minRating,
      selectedGenre,
      activeChip,
      watchRegion,
    ]
  );

  useEffect(() => {
    setPage(1);
    fetchResults(1, false);
  }, [fetchResults]);

  // Infinite scroll for regular exploration, discovery chips, and search
  useEffect(() => {
    if (!sentinelRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loadingRef.current && !loading && page < totalPages) {
          const nextPage = page + 1;
          setPage(nextPage);
          fetchResults(nextPage, true);
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [loading, page, totalPages, fetchResults]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (trimmed) {
      setActiveChip(null);
      setSubmittedQuery(trimmed);
      setIsSearchMode(true);
      setPage(1);
    }
  };

  const clearSearch = () => {
    setSearchQuery('');
    setSubmittedQuery('');
    setIsSearchMode(false);
    setPage(1);
  };

  const handleChipToggle = (chipId) => {
    if (activeChip === chipId) {
      setActiveChip(null);
    } else {
      setActiveChip(chipId);
      setIsSearchMode(false);
      setSearchQuery('');
      setSubmittedQuery('');
    }
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    selectedGenre || Number(minRating) > 0 || activeChip || sortBy !== 'popularity.desc'
  );

  const handleResetFilters = () => {
    setSelectedGenre('');
    setMinRating(0);
    setSortBy('popularity.desc');
    setActiveChip(null);
    setPage(1);
  };

  const selectedGenreName = genres.find((g) => String(g.id) === String(selectedGenre))?.name;
  const activeChipObj = EXPLORE_DISCOVERY_CHIPS.find((c) => c.id === activeChip);

  // Filter content for the sidebar / bottom sheet
  const filterContent = (
    <>
      <div className="filter-group">
        <label htmlFor="explore-sort-select">Sort By</label>
        <select
          id="explore-sort-select"
          value={sortBy}
          onChange={(e) => {
            setActiveChip(null);
            setSortBy(e.target.value);
          }}
          className="custom-select"
        >
          <option value="popularity.desc">Popularity (Desc)</option>
          <option value="popularity.asc">Popularity (Asc)</option>
          <option value="vote_average.desc">Rating (Desc)</option>
          <option value="primary_release_date.desc">Newest First</option>
          <option value="primary_release_date.asc">Oldest First</option>
        </select>
      </div>

      <div className="filter-group">
        <label htmlFor="explore-genre-select">Genre</label>
        <select
          id="explore-genre-select"
          value={selectedGenre}
          onChange={(e) => {
            setActiveChip(null);
            setSelectedGenre(e.target.value);
          }}
          className="custom-select"
        >
          <option value="">All Genres</option>
          {genres.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-group">
        <label htmlFor="explore-rating-range" className="range-label">
          <span>Min Rating</span>
          <span>
            <Star size={14} fill="gold" color="gold" /> {minRating}+
          </span>
        </label>
        <input
          id="explore-rating-range"
          type="range"
          min="0"
          max="10"
          step="1"
          value={minRating}
          onChange={(e) => {
            setActiveChip(null);
            setMinRating(Number(e.target.value));
          }}
          className="custom-range"
        />
      </div>

      {hasActiveFilters && (
        <button
          type="button"
          className="explore-reset-btn"
          onClick={handleResetFilters}
        >
          <RotateCcw size={14} />
          <span>Reset Filters</span>
        </button>
      )}
    </>
  );

  return (
    <div className="explore-page page-enter">
      <div className="explore-header">
        <div className="explore-title-group">
          <h1>{isSearchMode ? 'Search Results' : `Explore ${mediaType === 'tv' ? 'TV Shows' : 'Movies'}`}</h1>
          <div className="explore-type-toggle" role="group" aria-label="Media type">
            <Link
              to="/explore/movie"
              className={`explore-type-pill ${mediaType === 'movie' ? 'active' : ''}`}
            >
              Movies
            </Link>
            <Link
              to="/explore/tv"
              className={`explore-type-pill ${mediaType === 'tv' ? 'active' : ''}`}
            >
              TV Shows
            </Link>
          </div>
        </div>

        <form onSubmit={handleSearchSubmit} className="search-bar">
          <input
            type="text"
            placeholder={`Search ${mediaType === 'tv' ? 'TV shows...' : 'movies...'}`}
            aria-label={`Search ${mediaType === 'tv' ? 'TV shows' : 'movies'}`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button type="submit" aria-label="Submit search">
            <Search size={20} />
          </button>
        </form>
      </div>

      {/* Quick-Discovery Filter Chips */}
      {!isSearchMode && (
        <div className="explore-discovery-container">
          <div className="explore-discovery-bar">
            {EXPLORE_DISCOVERY_CHIPS.map((chip) => {
              const isActive = activeChip === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  className={`discovery-chip ${isActive ? 'active' : ''}`}
                  onClick={() => handleChipToggle(chip.id)}
                >
                  <span>{chip.label}</span>
                  {isActive && <X size={13} style={{ marginLeft: '4px', opacity: 0.8 }} />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Active filter pills */}
      {!isSearchMode && hasActiveFilters && (
        <div className="active-filters">
          {activeChipObj && (
            <div
              className="active-filter-pill"
              style={{ background: 'rgba(229, 9, 20, 0.25)', borderColor: 'var(--primary)' }}
            >
              <span>{activeChipObj.label}</span>
              <button
                type="button"
                aria-label={`Remove ${activeChipObj.label} filter`}
                onClick={() => {
                  setActiveChip(null);
                  setPage(1);
                }}
              >
                <X size={12} />
              </button>
            </div>
          )}
          {selectedGenreName && (
            <div className="active-filter-pill">
              {selectedGenreName}
              <button
                type="button"
                aria-label={`Remove ${selectedGenreName} genre filter`}
                onClick={() => setSelectedGenre('')}
              >
                <X size={12} />
              </button>
            </div>
          )}
          {Number(minRating) > 0 && (
            <div className="active-filter-pill">
              ⭐ {minRating}+
              <button
                type="button"
                aria-label="Remove minimum rating filter"
                onClick={() => setMinRating(0)}
              >
                <X size={12} />
              </button>
            </div>
          )}
          {sortBy !== 'popularity.desc' && (
            <div className="active-filter-pill">
              Sorted
              <button
                type="button"
                aria-label="Reset sort order"
                onClick={() => setSortBy('popularity.desc')}
              >
                <X size={12} />
              </button>
            </div>
          )}
          <button
            type="button"
            className="active-filter-reset-pill"
            onClick={handleResetFilters}
          >
            Reset Filters
          </button>
        </div>
      )}

      {!isSearchMode && (
        <button
          type="button"
          className="mobile-filter-toggle btn"
          onClick={() => setShowFilters(true)}
        >
          <Filter size={18} /> Filters
        </button>
      )}

      <div className="explore-layout">
        {/* Desktop sidebar */}
        {!isSearchMode && !isMobile && (
          <aside className="filters-sidebar glass-panel">{filterContent}</aside>
        )}

        {/* Mobile bottom sheet */}
        {isMobile &&
          createPortal(
            <>
              <div
                className={`bottom-sheet-overlay ${showFilters ? 'active' : ''}`}
                onClick={() => setShowFilters(false)}
                aria-hidden={!showFilters}
                inert={!showFilters}
              />
              <div
                className={`bottom-sheet ${showFilters ? 'open' : ''}`}
                aria-hidden={!showFilters}
                inert={!showFilters}
                role={showFilters ? 'dialog' : undefined}
                aria-modal={showFilters ? 'true' : undefined}
                aria-label={showFilters ? 'Filters' : undefined}
              >
                <div className="bottom-sheet-handle" />
                <div className="bottom-sheet-header">
                  <h3>Filters</h3>
                  <button
                    type="button"
                    aria-label="Close filters"
                    onClick={() => setShowFilters(false)}
                    style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer' }}
                  >
                    <X size={22} />
                  </button>
                </div>
                <div className="bottom-sheet-content">{filterContent}</div>
              </div>
            </>,
            document.body
          )}

        <div className="explore-content">
          {isSearchMode && (
            <div style={{ marginBottom: '1.5rem' }}>
              <button
                type="button"
                className="btn"
                onClick={clearSearch}
                style={{ fontSize: '0.85rem', padding: '0.4rem 1rem' }}
              >
                ← Back to Explore
              </button>
            </div>
          )}

          {error && items.length === 0 ? (
            <div className="error-state-panel glass-panel" role="alert">
              <h2>Failed to load titles</h2>
              <p>We couldn&apos;t fetch results from TMDB right now. Please try again.</p>
              <button
                type="button"
                className="btn"
                onClick={() => fetchResults(1, false)}
              >
                <RotateCcw size={16} />
                <span>Retry</span>
              </button>
            </div>
          ) : items.length === 0 && !loading ? (
            <div className="no-results glass-panel">
              <h2>No results found</h2>
              <p>Try adjusting your filters or search query.</p>
              {hasActiveFilters && (
                <button
                  type="button"
                  className="btn"
                  style={{ marginTop: '1rem' }}
                  onClick={handleResetFilters}
                >
                  <RotateCcw size={16} />
                  <span>Reset Filters</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid-layout">
                {items.map((item) => (
                  <MovieCard
                    key={`${item.media_type || mediaType}-${item.id}`}
                    item={item}
                    type={item.media_type || mediaType}
                  />
                ))}
              </div>

              {error && items.length > 0 && (
                <div className="inline-error-retry">
                  <span>Could not load more results.</span>
                  <button
                    type="button"
                    className="row-retry-btn"
                    onClick={() => fetchResults(page, true)}
                  >
                    <RotateCcw size={14} />
                    <span>Retry</span>
                  </button>
                </div>
              )}

              {/* Infinite scroll sentinel */}
              <div ref={sentinelRef} className="scroll-sentinel" />
              {loading && <div className="loading-spinner" />}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Explore;
