import { useState, useEffect, useRef } from 'react';
import { searchContent } from '../services/tmdb';
import MovieCard from '../components/MovieCard';
import { Search as SearchIcon, X } from 'lucide-react';

const SearchSkeleton = () => (
  <div className="grid-layout">
    {Array.from({ length: 12 }).map((_, i) => (
      <div key={i} className="skeleton" style={{ height: '200px', borderRadius: '0.5rem' }} />
    ))}
  </div>
);

const Search = () => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const inputRef = useRef(null);
  const sentinelRef = useRef(null);

  useEffect(() => {
    // Auto focus the search input when the page loads
    if (inputRef.current) {
      inputRef.current.focus();
    }
  }, []);

  const fetchResults = async (searchQuery, pageNum = 1, append = false) => {
    if (!searchQuery.trim()) {
      setResults([]);
      return;
    }
    
    setLoading(true);
    const data = await searchContent(searchQuery, pageNum);
    
    if (data?.results) {
      // Filter out people, only keep movies and tv shows
      const filtered = data.results.filter(item => item.media_type === 'movie' || item.media_type === 'tv');
      setResults(prev => append ? [...prev, ...filtered] : filtered);
      setTotalPages(data.total_pages);
    }
    setLoading(false);
  };

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      setPage(1);
      fetchResults(query, 1, false);
    }, 500); // 500ms debounce

    return () => clearTimeout(delayDebounceFn);
  }, [query]);

  // Infinite scroll
  useEffect(() => {
    if (!sentinelRef.current) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && !loading && page < totalPages && query.trim()) {
        const nextPage = page + 1;
        setPage(nextPage);
        fetchResults(query, nextPage, true);
      }
    }, { threshold: 0.1 });

    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [loading, page, totalPages, query]);

  return (
    <div className="explore-page search-page-mobile page-enter" style={{ minHeight: '100vh', paddingTop: '100px' }}>
      {/* Sticky Search Bar */}
      <div className="search-sticky">
        <div style={{ 
          width: '100%', 
          maxWidth: '600px', 
          margin: '0 auto',
          display: 'flex', 
          alignItems: 'center', 
          background: 'rgba(255,255,255,0.08)', 
          borderRadius: '2rem', 
          padding: '0.6rem 1.25rem', 
          border: '1px solid rgba(255,255,255,0.12)',
          transition: 'border-color 0.3s ease'
        }}>
          <SearchIcon size={18} color="var(--text-muted)" style={{ marginRight: '0.75rem', flexShrink: 0 }} />
          <input 
            ref={inputRef}
            type="text" 
            placeholder="Search for movies, TV shows..." 
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ 
              flex: 1, 
              background: 'transparent', 
              border: 'none', 
              color: 'white', 
              fontSize: '1rem', 
              outline: 'none',
              fontFamily: 'Outfit, sans-serif'
            }}
          />
          {query && (
            <button 
              onClick={() => setQuery('')} 
              style={{ 
                background: 'rgba(255,255,255,0.1)', 
                border: 'none', 
                cursor: 'pointer', 
                display: 'flex', 
                alignItems: 'center',
                borderRadius: '50%',
                padding: '4px'
              }}
            >
              <X size={16} color="var(--text-muted)" />
            </button>
          )}
        </div>
      </div>

      {loading && page === 1 ? (
        <SearchSkeleton />
      ) : results.length > 0 ? (
        <>
          <div className="grid-layout">
            {results.map((item) => (
              <MovieCard key={`${item.media_type}-${item.id}`} item={item} type={item.media_type} />
            ))}
          </div>
          {/* Infinite scroll sentinel */}
          <div ref={sentinelRef} className="scroll-sentinel" />
          {loading && <div className="loading-spinner" />}
        </>
      ) : query.trim() !== '' ? (
        <div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: '3rem' }}>
          <h2 style={{ fontSize: '1.3rem', marginBottom: '0.5rem' }}>No results found for "{query}"</h2>
          <p style={{ fontSize: '0.9rem' }}>Try checking your spelling or using more general terms.</p>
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
