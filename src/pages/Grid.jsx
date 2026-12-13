import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { fetchFromTMDB } from '../services/tmdb';
import MovieCard from '../components/MovieCard';
import { ArrowLeft, Compass, Home, RotateCcw } from 'lucide-react';

const Grid = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const queryParams = new URLSearchParams(location.search);

  const endpoint = queryParams.get('endpoint');
  const title = queryParams.get('title') || 'Explore';
  const type = queryParams.get('type') || 'movie';

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(Boolean(endpoint));
  const [error, setError] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const sentinelRef = useRef(null);
  const loadingRef = useRef(false);
  const requestIdRef = useRef(0);

  const fetchResults = useCallback(
    async (pageNum = 1, append = false) => {
      if (!endpoint) {
        setItems([]);
        setError(false);
        setLoading(false);
        loadingRef.current = false;
        return;
      }

      const requestId = ++requestIdRef.current;
      loadingRef.current = true;
      setLoading(true);
      setError(false);

      try {
        const separator = endpoint.includes('?') ? '&' : '?';
        const paginatedEndpoint = `${endpoint}${separator}page=${pageNum}`;
        const data = await fetchFromTMDB(paginatedEndpoint);

        if (requestId !== requestIdRef.current) return;

        if (!data) {
          if (!append) setItems([]);
          setError(true);
          return;
        }

        const results = Array.isArray(data.results) ? data.results : [];
        setItems((prev) => {
          if (!append) return results;
          const existing = new Set(prev.map((i) => i.id));
          return [...prev, ...results.filter((i) => !existing.has(i.id))];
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
    [endpoint]
  );

  useEffect(() => {
    setPage(1);
    setItems([]);
    fetchResults(1, false);
  }, [fetchResults]);

  // Infinite scroll guarded by loadingRef
  useEffect(() => {
    if (!sentinelRef.current || !endpoint) return;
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
  }, [endpoint, loading, page, totalPages, fetchResults]);

  return (
    <div
      className="explore-page page-enter"
      style={{ minHeight: '100vh', paddingTop: '100px', paddingBottom: '50px' }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          marginBottom: '1.5rem',
          padding: '0 0.5rem',
        }}
      >
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Go back"
          style={{
            background: 'rgba(255,255,255,0.08)',
            border: 'none',
            color: 'white',
            cursor: 'pointer',
            marginRight: '0.75rem',
            display: 'flex',
            alignItems: 'center',
            padding: '0.4rem',
            borderRadius: '50%',
          }}
        >
          <ArrowLeft size={22} />
        </button>
        <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{title}</h1>
      </div>

      {!endpoint ? (
        <div className="error-state-panel glass-panel">
          <h2>No category selected</h2>
          <p>Choose a category from Home or Explore to browse a full collection.</p>
          <div className="not-found-actions">
            <Link to="/" className="btn">
              <Home size={16} />
              <span>Back to Home</span>
            </Link>
            <Link to="/explore/movie" className="not-found-secondary-btn">
              <Compass size={16} />
              <span>Explore Catalog</span>
            </Link>
          </div>
        </div>
      ) : error && items.length === 0 ? (
        <div className="error-state-panel glass-panel" role="alert">
          <h2>Unable to load {title}</h2>
          <p>We couldn&apos;t fetch this collection from TMDB right now. Please try again.</p>
          <button
            type="button"
            className="btn"
            onClick={() => fetchResults(1, false)}
          >
            <RotateCcw size={16} />
            <span>Retry</span>
          </button>
        </div>
      ) : items.length > 0 ? (
        <>
          <div className="grid-layout">
            {items.map((item, idx) => (
              <MovieCard key={`${item.id}-${idx}`} item={item} type={type} />
            ))}
          </div>

          {error && (
            <div className="inline-error-retry">
              <span>Could not load more items.</span>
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
      ) : loading ? (
        <div style={{ textAlign: 'center' }}>
          <div className="loading-spinner" />
        </div>
      ) : (
        <div className="no-results glass-panel">
          <h2>No results found</h2>
          <p>This collection currently has no titles to display.</p>
        </div>
      )}
    </div>
  );
};

export default Grid;
