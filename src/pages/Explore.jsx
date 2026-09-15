import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { 
  discoverContent, 
  searchContent, 
  getGenres, 
  fetchFromTMDB,
  getTopRated8Plus,
  getReleases2025,
  getFamilyNight,
  getHiddenGems 
} from '../services/tmdb';
import MovieCard from '../components/MovieCard';
import { Search, Filter, Star, X, Sparkles } from 'lucide-react';

const EXPLORE_DISCOVERY_CHIPS = [
  { 
    id: 'trending', 
    label: '🔥 Trending Today', 
    fetcher: (mediaType, page = 1) => fetchFromTMDB(`/trending/${mediaType === 'tv' ? 'tv' : 'movie'}/day`, { page }) 
  },
  { 
    id: 'top_rated_8', 
    label: '⭐ Top Rated 8+', 
    fetcher: (mediaType, page = 1) => getTopRated8Plus(mediaType || 'movie', page) 
  },
  { 
    id: 'releases_2025', 
    label: '🎬 2025 Releases', 
    fetcher: (mediaType, page = 1) => getReleases2025(mediaType || 'movie', page) 
  },
  { 
    id: 'family', 
    label: '🍿 Family Night', 
    fetcher: (mediaType, page = 1) => getFamilyNight(mediaType || 'movie', page) 
  },
  { 
    id: 'hidden_gems', 
    label: '💎 Hidden Gems', 
    fetcher: (mediaType, page = 1) => getHiddenGems(mediaType || 'movie', page) 
  },
  { 
    id: 'action', 
    label: '⚡ Action Packed', 
    fetcher: (mediaType, page = 1) => discoverContent(mediaType || 'movie', { 
      with_genres: mediaType === 'tv' ? 10759 : 28, 
      sort_by: 'popularity.desc', 
      page 
    }) 
  },
  { 
    id: 'scifi', 
    label: '🚀 Sci-Fi & Fantasy', 
    fetcher: (mediaType, page = 1) => discoverContent(mediaType || 'movie', { 
      with_genres: mediaType === 'tv' ? 10765 : '878,14', 
      sort_by: 'popularity.desc', 
      page 
    }) 
  },
  { 
    id: 'comedy', 
    label: '😂 Comedy', 
    fetcher: (mediaType, page = 1) => discoverContent(mediaType || 'movie', { 
      with_genres: 35, 
      sort_by: 'popularity.desc', 
      page 
    }) 
  }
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
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = useIsMobile();
  
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  
  const [genres, setGenres] = useState([]);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [activeChip, setActiveChip] = useState(null);
  const [selectedGenre, setSelectedGenre] = useState('');
  const [minRating, setMinRating] = useState(0);
  const [sortBy, setSortBy] = useState('popularity.desc');
  const [isSearchMode, setIsSearchMode] = useState(false);
  
  const [showFilters, setShowFilters] = useState(false);
  const sentinelRef = useRef(null);

  useEffect(() => {
    getGenres(type || 'movie').then(data => {
      if (data?.genres) setGenres(data.genres);
    });
    // Reset chip when switching between Movies and TV
    setActiveChip(null);
    setSearchQuery('');
    setIsSearchMode(false);
  }, [type]);

  const fetchResults = useCallback(async (pageNum = 1, append = false) => {
    setLoading(true);
    let data;
    
    if (isSearchMode && searchQuery.trim() !== '') {
      data = await searchContent(searchQuery, pageNum);
    } else if (activeChip) {
      const chip = EXPLORE_DISCOVERY_CHIPS.find(c => c.id === activeChip);
      if (chip) {
        data = await chip.fetcher(type || 'movie', pageNum);
      }
    } else {
      const params = {
        page: pageNum,
        sort_by: sortBy,
        'vote_average.gte': minRating,
        ...(selectedGenre ? { with_genres: selectedGenre } : {})
      };
      data = await discoverContent(type || 'movie', params);
    }

    if (data?.results) {
      const formatted = data.results.map(item => ({
        ...item,
        media_type: item.media_type || type || 'movie'
      }));
      setItems(prev => append ? [...prev, ...formatted] : formatted);
      setTotalPages(data.total_pages || 10);
    }
    setLoading(false);
  }, [type, isSearchMode, searchQuery, sortBy, minRating, selectedGenre, activeChip]);

  useEffect(() => {
    setPage(1);
    fetchResults(1, false);
  }, [fetchResults]);

  // Infinite scroll for regular exploration, discovery chips, and search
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

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setActiveChip(null);
      setIsSearchMode(true);
      setPage(1);
      fetchResults(1, false);
    }
  };

  const clearSearch = () => {
    setSearchQuery('');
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
    }
    setPage(1);
  };

  const selectedGenreName = genres.find(g => String(g.id) === String(selectedGenre))?.name;
  const activeChipObj = EXPLORE_DISCOVERY_CHIPS.find(c => c.id === activeChip);

  // Filter content for the sidebar / bottom sheet
  const filterContent = (
    <>
      <div className="filter-group">
        <label>Sort By</label>
        <select 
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
        <label>Genre</label>
        <select 
          value={selectedGenre} 
          onChange={(e) => { 
            setActiveChip(null); 
            setSelectedGenre(e.target.value); 
          }} 
          className="custom-select"
        >
          <option value="">All Genres</option>
          {genres.map(g => (
            <option key={g.id} value={g.id}>{g.name}</option>
          ))}
        </select>
      </div>

      <div className="filter-group">
        <label className="range-label">
          <span>Min Rating</span>
          <span><Star size={14} fill="gold" color="gold" /> {minRating}+</span>
        </label>
        <input 
          type="range" 
          min="0" max="10" step="1" 
          value={minRating} 
          onChange={(e) => { 
            setActiveChip(null); 
            setMinRating(e.target.value); 
          }} 
          className="custom-range"
        />
      </div>
    </>
  );

  return (
    <div className="explore-page page-enter">
      <div className="explore-header">
        <h1>{isSearchMode ? `Search Results` : `Explore ${type === 'tv' ? 'TV Shows' : 'Movies'}`}</h1>

        <form onSubmit={handleSearchSubmit} className="search-bar">
          <input 
            type="text" 
            placeholder={`Search ${type === 'tv' ? 'tv shows...' : 'movies...'}`} 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button type="submit">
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
      {!isSearchMode && (selectedGenreName || minRating > 0 || activeChipObj) && (
        <div className="active-filters">
          {activeChipObj && (
            <div className="active-filter-pill" style={{ background: 'rgba(229, 9, 20, 0.25)', borderColor: 'var(--primary)' }}>
              <span>{activeChipObj.label}</span>
              <button onClick={() => { setActiveChip(null); setPage(1); }}><X size={12} /></button>
            </div>
          )}
          {selectedGenreName && (
            <div className="active-filter-pill">
              {selectedGenreName}
              <button onClick={() => setSelectedGenre('')}><X size={12} /></button>
            </div>
          )}
          {minRating > 0 && (
            <div className="active-filter-pill">
              ⭐ {minRating}+
              <button onClick={() => setMinRating(0)}><X size={12} /></button>
            </div>
          )}
        </div>
      )}

      {!isSearchMode && (
        <button className="mobile-filter-toggle btn" onClick={() => setShowFilters(true)}>
          <Filter size={18} /> Filters
        </button>
      )}

      <div className="explore-layout">
        {/* Desktop sidebar */}
        {!isSearchMode && !isMobile && (
          <aside className="filters-sidebar glass-panel">
            {filterContent}
          </aside>
        )}

        {/* Mobile bottom sheet */}
        {isMobile && (
          <>
            <div 
              className={`bottom-sheet-overlay ${showFilters ? 'active' : ''}`} 
              onClick={() => setShowFilters(false)} 
            />
            <div className={`bottom-sheet ${showFilters ? 'open' : ''}`}>
              <div className="bottom-sheet-handle" />
              <div className="bottom-sheet-header">
                <h3>Filters</h3>
                <button onClick={() => setShowFilters(false)} style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer' }}>
                  <X size={22} />
                </button>
              </div>
              <div className="bottom-sheet-content">
                {filterContent}
              </div>
            </div>
          </>
        )}

        <div className="explore-content">
          {isSearchMode && (
            <div style={{ marginBottom: '1.5rem' }}>
              <button className="btn" onClick={clearSearch} style={{ fontSize: '0.85rem', padding: '0.4rem 1rem' }}>← Back to Explore</button>
            </div>
          )}

          {items.length === 0 && !loading ? (
            <div className="no-results glass-panel">
              <h2>No results found</h2>
              <p>Try adjusting your filters or search query.</p>
            </div>
          ) : (
            <>
              <div className="grid-layout">
                {items.map(item => (
                  <MovieCard key={item.id} item={item} type={item.media_type || type} />
                ))}
              </div>
              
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
