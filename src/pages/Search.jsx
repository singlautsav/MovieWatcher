import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { 
  searchContent, 
  fetchFromTMDB,
  getTopRated8Plus,
  getReleases2025,
  getFamilyNight,
  getHiddenGems,
  discoverContent,
  getPopular 
} from '../services/tmdb';
import MovieCard from '../components/MovieCard';
import { Search as SearchIcon, X, Clock, Trash2, Flame } from 'lucide-react';

const DISCOVERY_CHIPS = [
  { id: 'trending', label: '🔥 Trending Today', fetcher: (page = 1) => fetchFromTMDB('/trending/all/day', { page }), defaultType: 'movie' },
  { id: 'top_rated', label: '⭐ Top Rated 8+', fetcher: (page = 1) => getTopRated8Plus('movie', page), defaultType: 'movie' },
  { id: 'releases_2025', label: '🎬 2025 Releases', fetcher: (page = 1) => getReleases2025('movie', page), defaultType: 'movie' },
  { id: 'family', label: '🍿 Family Night', fetcher: (page = 1) => getFamilyNight('movie', page), defaultType: 'movie' },
  { id: 'hidden_gems', label: '💎 Hidden Gems', fetcher: (page = 1) => getHiddenGems('movie', page), defaultType: 'movie' },
  { id: 'action', label: '⚡ Action Packed', fetcher: (page = 1) => discoverContent('movie', { with_genres: 28, sort_by: 'popularity.desc', page }), defaultType: 'movie' },
  { id: 'scifi', label: '🚀 Sci-Fi & Fantasy', fetcher: (page = 1) => discoverContent('movie', { with_genres: '878,14', sort_by: 'popularity.desc', page }), defaultType: 'movie' },
  { id: 'tv', label: '📺 Binge TV', fetcher: (page = 1) => discoverContent('tv', { 'vote_average.gte': 7.8, sort_by: 'popularity.desc', page }), defaultType: 'tv' }
];

const SearchSkeleton = () => (
  <div className="grid-layout">
    {Array.from({ length: 12 }).map((_, i) => (
      <div key={i} className="skeleton" style={{ height: '200px', borderRadius: '0.5rem' }} />
    ))}
  </div>
);

const Search = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const [query, setQuery] = useState(initialQuery);
  const [activeChip, setActiveChip] = useState(initialQuery ? null : 'trending');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [recentSearches, setRecentSearches] = useState([]);
  
  const inputRef = useRef(null);
  const sentinelRef = useRef(null);

  // Load recent searches from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('mw_recent_searches');
      if (saved) {
        setRecentSearches(JSON.parse(saved));
      }
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  const saveRecentSearch = (searchTerm) => {
    const term = searchTerm.trim();
    if (!term) return;
    try {
      const existing = recentSearches.filter(s => s.toLowerCase() !== term.toLowerCase());
      const updated = [term, ...existing].slice(0, 6);
      setRecentSearches(updated);
      localStorage.setItem('mw_recent_searches', JSON.stringify(updated));
    } catch {
      // Ignore localStorage errors
    }
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    localStorage.removeItem('mw_recent_searches');
  };

  // Sync URL query changes into query state
  useEffect(() => {
    const urlQ = searchParams.get('q');
    if (urlQ && urlQ !== query) {
      setQuery(urlQ);
      setActiveChip(null);
    }
  }, [searchParams]);

  // Fetch results based on search query
  const fetchSearchResults = async (searchQuery, pageNum = 1, append = false) => {
    if (!searchQuery.trim()) {
      return;
    }
    
    setLoading(true);
    try {
      const data = await searchContent(searchQuery, pageNum);
      if (data?.results) {
        const filtered = data.results.filter(item => item.media_type === 'movie' || item.media_type === 'tv');
        setResults(prev => append ? [...prev, ...filtered] : filtered);
        setTotalPages(data.total_pages);
        if (!append && pageNum === 1) {
          saveRecentSearch(searchQuery);
        }
      }
    } catch (err) {
      console.error('Search error:', err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch chip results with multi-page infinite scroll support
  const fetchChipResults = async (chipId, pageNum = 1, append = false) => {
    const chip = DISCOVERY_CHIPS.find(c => c.id === chipId);
    if (!chip) return;

    setLoading(true);
    if (!append) setResults([]);
    try {
      const data = await chip.fetcher(pageNum);
      if (data?.results) {
        const withType = data.results.map(item => ({
          ...item,
          media_type: item.media_type || chip.defaultType
        }));
        setResults(prev => append ? [...prev, ...withType] : withType);
        setTotalPages(data.total_pages || 10);
      }
    } catch (err) {
      console.error('Chip fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  // Handle activeChip click
  const handleChipClick = (chipId) => {
    if (activeChip === chipId) return;
    setActiveChip(chipId);
    setPage(1);
    setQuery('');
    setSearchParams({});
    fetchChipResults(chipId, 1, false);
  };

  // Handle initial load
  useEffect(() => {
    if (initialQuery.trim()) {
      fetchSearchResults(initialQuery, 1, false);
    } else if (activeChip) {
      setPage(1);
      fetchChipResults(activeChip, 1, false);
    }
  }, []);

  // Debounced search query
  useEffect(() => {
    if (!query.trim()) {
      if (!activeChip) {
        setActiveChip('trending');
        setPage(1);
        fetchChipResults('trending', 1, false);
      }
      return;
    }

    setActiveChip(null);
    const delayDebounceFn = setTimeout(() => {
      setPage(1);
      fetchSearchResults(query, 1, false);
      setSearchParams({ q: query.trim() });
    }, 450);

    return () => clearTimeout(delayDebounceFn);
  }, [query]);

  // Infinite scroll for both text search & discovery chips
  useEffect(() => {
    if (!sentinelRef.current) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && !loading && page < totalPages) {
        const nextPage = page + 1;
        setPage(nextPage);
        if (query.trim()) {
          fetchSearchResults(query, nextPage, true);
        } else if (activeChip) {
          fetchChipResults(activeChip, nextPage, true);
        }
      }
    }, { threshold: 0.1 });

    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [loading, page, totalPages, query, activeChip]);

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
          border: '1px solid rgba(255,255,255,0.14)',
          boxShadow: '0 4px 20px rgba(0,0,0,0.3)',
          transition: 'all 0.3s ease'
        }}>
          <SearchIcon size={18} color="var(--text-muted)" style={{ marginRight: '0.75rem', flexShrink: 0 }} />
          <input 
            ref={inputRef}
            type="text" 
            placeholder="Search movies, TV shows, actors..." 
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
              onClick={() => {
                setQuery('');
                setSearchParams({});
                setActiveChip('trending');
                fetchChipResults('trending');
              }} 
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

      {/* Recent Searches Pills (if any and not actively searching with query) */}
      {!query && recentSearches.length > 0 && (
        <div className="recent-searches-box">
          <div className="recent-searches-header">
            <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Clock size={14} /> Recent Searches
            </span>
            <button 
              onClick={clearRecentSearches}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px', fontSize: '0.78rem' }}
            >
              <Trash2 size={12} /> Clear
            </button>
          </div>
          <div className="recent-searches-pills">
            {recentSearches.map((term, idx) => (
              <button
                key={idx}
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
            className={`discovery-chip ${activeChip === chip.id ? 'active' : ''}`}
            onClick={() => handleChipClick(chip.id)}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Section Title when a discovery chip is selected */}
      {activeChip && !query && (
        <div style={{ maxWidth: '1200px', margin: '0 auto 1.5rem', padding: '0 1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Flame size={20} color="var(--primary)" />
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#fff' }}>
            {DISCOVERY_CHIPS.find(c => c.id === activeChip)?.label}
          </h2>
        </div>
      )}

      {/* Grid Results or Empty State */}
      {loading && page === 1 ? (
        <SearchSkeleton />
      ) : results.length > 0 ? (
        <>
          <div className="grid-layout">
            {results.map((item) => (
              <MovieCard 
                key={`${item.media_type || 'movie'}-${item.id}`} 
                item={item} 
                type={item.media_type || 'movie'} 
              />
            ))}
          </div>
          {/* Infinite scroll sentinel */}
          {query.trim() && (
            <>
              <div ref={sentinelRef} className="scroll-sentinel" />
              {loading && <div className="loading-spinner" />}
            </>
          )}
        </>
      ) : query.trim() !== '' ? (
        <div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: '3rem', padding: '0 1rem' }}>
          <h2 style={{ fontSize: '1.3rem', marginBottom: '0.5rem', color: '#fff' }}>No results found for "{query}"</h2>
          <p style={{ fontSize: '0.9rem' }}>Try checking your spelling or explore the categories above.</p>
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

