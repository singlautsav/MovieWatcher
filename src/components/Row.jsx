import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import MovieCard from './MovieCard';
import { ChevronLeft, ChevronRight, ChevronRight as ChevronRightIcon, RotateCcw } from 'lucide-react';

const SkeletonRow = ({ isLargeRow }) => (
  <div className="skeleton-row">
    {Array.from({ length: 8 }).map((_, i) => (
      <div
        key={i}
        className={`skeleton ${isLargeRow ? 'skeleton-card-large' : 'skeleton-card'}`}
      />
    ))}
  </div>
);

const Row = ({
  title,
  fetchFunction,
  endpoint,
  dataList,
  isLargeRow,
  type,
  onRemove,
  showProgress,
  headerAction,
  refreshToken = 0,
  suppressError = false,
  onStatusChange,
}) => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [localRetry, setLocalRetry] = useState(0);
  const rowRef = useRef(null);

  useEffect(() => {
    if (dataList) {
      setItems(dataList);
      setError(false);
      setLoading(false);
      return;
    }

    if (!fetchFunction) {
      setItems([]);
      setError(false);
      setLoading(false);
      return;
    }

    let isMounted = true;
    setLoading(true);
    setError(false);

    Promise.resolve(fetchFunction())
      .then((data) => {
        if (!isMounted) return;
        if (!data) {
          setItems([]);
          setError(true);
          setLoading(false);
          onStatusChange?.(false);
          return;
        }
        if (Array.isArray(data.results)) {
          const seen = new Set();
          const unique = data.results.filter(
            (item) => item?.id && !seen.has(item.id) && seen.add(item.id)
          );
          setItems(unique);
        } else {
          setItems([]);
        }
        setError(false);
        setLoading(false);
        onStatusChange?.(true);
      })
      .catch(() => {
        if (!isMounted) return;
        setItems([]);
        setError(true);
        setLoading(false);
        onStatusChange?.(false);
      });

    return () => {
      isMounted = false;
    };
  }, [fetchFunction, dataList, refreshToken, localRetry, onStatusChange]);

  const scroll = (direction) => {
    if (rowRef.current) {
      const { scrollLeft, clientWidth } = rowRef.current;
      const scrollTo = direction === 'left' ? scrollLeft - clientWidth : scrollLeft + clientWidth;
      rowRef.current.scrollTo({ left: scrollTo, behavior: 'smooth' });
    }
  };

  if (!loading && error && suppressError) return null;
  if (!loading && !error && items.length === 0) return null;

  return (
    <div className="row-container">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          paddingRight: '1rem',
          gap: '1rem',
        }}
      >
        <h2 className="row-title" style={{ marginBottom: 0 }}>
          {title}
        </h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          {headerAction}
          {endpoint && (
            <Link
              to={`/grid?endpoint=${encodeURIComponent(endpoint)}&title=${encodeURIComponent(title)}&type=${type || 'movie'}`}
              style={{
                color: 'var(--text-muted)',
                fontSize: '0.85rem',
                display: 'flex',
                alignItems: 'center',
                textDecoration: 'none',
                fontWeight: 600,
                paddingBottom: '0.3rem',
              }}
              className="see-all-link"
            >
              See All <ChevronRightIcon size={14} />
            </Link>
          )}
        </div>
      </div>

      {loading ? (
        <SkeletonRow isLargeRow={isLargeRow} />
      ) : error ? (
        <div className="row-error-box glass-panel">
          <span>Unable to load {title}.</span>
          <button
            type="button"
            className="row-retry-btn"
            onClick={() => setLocalRetry((c) => c + 1)}
            aria-label={`Retry loading ${title}`}
          >
            <RotateCcw size={14} />
            <span>Retry</span>
          </button>
        </div>
      ) : (
        <div className="row-wrapper">
          <button
            type="button"
            className="slider-btn left"
            onClick={() => scroll('left')}
            aria-label={`Scroll ${title} left`}
          >
            <ChevronLeft size={40} />
          </button>

          <div className="row-posters" ref={rowRef}>
            {items.map((item) => (
              <MovieCard
                key={`${item.media_type || type || 'media'}-${item.id}`}
                item={item}
                isLargeRow={isLargeRow}
                type={type}
                onRemove={onRemove ? () => onRemove(item) : undefined}
                showProgress={showProgress}
              />
            ))}
          </div>

          <button
            type="button"
            className="slider-btn right"
            onClick={() => scroll('right')}
            aria-label={`Scroll ${title} right`}
          >
            <ChevronRight size={40} />
          </button>
        </div>
      )}
    </div>
  );
};

export default Row;
