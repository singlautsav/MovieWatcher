import { useState, useEffect, useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { fetchFromTMDB } from '../services/tmdb';
import MovieCard from '../components/MovieCard';
import { ArrowLeft } from 'lucide-react';

const Grid = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const queryParams = new URLSearchParams(location.search);
  
  const endpoint = queryParams.get('endpoint');
  const title = queryParams.get('title') || 'Explore';
  const type = queryParams.get('type') || 'movie';

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const sentinelRef = useRef(null);

  const fetchResults = useCallback(async (pageNum = 1, append = false) => {
    if (!endpoint) return;
    setLoading(true);

    // If endpoint already has query params, we need to append page with &
    // otherwise with ?
    const separator = endpoint.includes('?') ? '&' : '?';
    const paginatedEndpoint = `${endpoint}${separator}page=${pageNum}`;

    const data = await fetchFromTMDB(paginatedEndpoint);

    if (data?.results) {
      setItems(prev => append ? [...prev, ...data.results] : data.results);
      setTotalPages(data.total_pages);
    }
    setLoading(false);
  }, [endpoint]);

  useEffect(() => {
    setPage(1);
    fetchResults(1, false);
  }, [fetchResults]);

  // Infinite scroll
  useEffect(() => {
    if (!sentinelRef.current) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && !loading && page < totalPages) {
        const nextPage = page + 1;
        setPage(nextPage);
        fetchResults(nextPage, true);
      }
    }, { threshold: 0.1 });

    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [loading, page, totalPages, fetchResults]);

  return (
    <div className="explore-page page-enter" style={{ minHeight: '100vh', paddingTop: '100px', paddingBottom: '50px' }}>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: '1.5rem', padding: '0 0.5rem' }}>
        <button 
          onClick={() => navigate(-1)} 
          style={{ 
            background: 'rgba(255,255,255,0.08)', 
            border: 'none', 
            color: 'white', 
            cursor: 'pointer', 
            marginRight: '0.75rem', 
            display: 'flex', 
            alignItems: 'center',
            padding: '0.4rem',
            borderRadius: '50%'
          }}
        >
          <ArrowLeft size={22} />
        </button>
        <h1 style={{ margin: 0, fontSize: '1.4rem' }}>{title}</h1>
      </div>

      {items.length > 0 ? (
        <>
          <div className="grid-layout">
            {items.map((item, idx) => (
              <MovieCard key={`${item.id}-${idx}`} item={item} type={type} />
            ))}
          </div>
          {/* Infinite scroll sentinel */}
          <div ref={sentinelRef} className="scroll-sentinel" />
          {loading && <div className="loading-spinner" />}
        </>
      ) : loading ? (
        <div style={{ textAlign: 'center' }}>
          <div className="loading-spinner" />
        </div>
      ) : (
        <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No results found.</div>
      )}
    </div>
  );
};

export default Grid;
