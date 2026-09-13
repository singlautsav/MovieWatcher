import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import MovieCard from './MovieCard';
import { ChevronLeft, ChevronRight, ChevronRight as ChevronRightIcon } from 'lucide-react';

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

const Row = ({ title, fetchFunction, endpoint, dataList, isLargeRow, type, onRemove, showProgress }) => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const rowRef = useRef(null);

  useEffect(() => {
    if (dataList) {
      setItems(dataList);
      setLoading(false);
    } else if (fetchFunction) {
      setLoading(true);
      fetchFunction().then(data => {
        if (data?.results) setItems(data.results);
        setLoading(false);
      }).catch(() => setLoading(false));
    }
  }, [fetchFunction, dataList]);

  const scroll = (direction) => {
    if (rowRef.current) {
      const { scrollLeft, clientWidth } = rowRef.current;
      const scrollTo = direction === 'left' ? scrollLeft - clientWidth : scrollLeft + clientWidth;
      rowRef.current.scrollTo({ left: scrollTo, behavior: 'smooth' });
    }
  };

  if (!loading && items.length === 0) return null;

  return (
    <div className="row-container">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingRight: '1rem' }}>
        <h2 className="row-title" style={{ marginBottom: 0 }}>{title}</h2>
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
              paddingBottom: '0.3rem'
            }}
            className="see-all-link"
          >
            See All <ChevronRightIcon size={14} />
          </Link>
        )}
      </div>

      {loading ? (
        <SkeletonRow isLargeRow={isLargeRow} />
      ) : (
        <div className="row-wrapper">
          <button className="slider-btn left" onClick={() => scroll('left')}>
            <ChevronLeft size={40} />
          </button>
          
          <div className="row-posters" ref={rowRef}>
            {items.map(item => (
              <MovieCard 
                key={item.id} 
                item={item} 
                isLargeRow={isLargeRow} 
                type={type} 
                onRemove={onRemove ? () => onRemove(item) : undefined}
                showProgress={showProgress}
              />
            ))}
          </div>

          <button className="slider-btn right" onClick={() => scroll('right')}>
            <ChevronRight size={40} />
          </button>
        </div>
      )}
    </div>
  );
};
export default Row;
