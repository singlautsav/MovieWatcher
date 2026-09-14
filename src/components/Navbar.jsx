import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useState, useEffect, useRef } from 'react';
import { Film, Tv, Radio, Search as SearchIcon, X, Star } from 'lucide-react';
import { searchContent } from '../services/tmdb';

const Navbar = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const isActive = (path) => location.pathname === path ? 'active' : '';
  const [show, setShow] = useState(false);

  // Live search states
  const [searchOpen, setSearchOpen] = useState(false);
  const [liveQuery, setLiveQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const searchContainerRef = useRef(null);

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 50) setShow(true);
      else setShow(false);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Close live search popover when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced search for live popover
  useEffect(() => {
    if (!liveQuery.trim()) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      setLoadingSuggestions(true);
      try {
        const data = await searchContent(liveQuery.trim(), 1);
        if (data?.results) {
          const filtered = data.results
            .filter(item => (item.media_type === 'movie' || item.media_type === 'tv') && (item.poster_path || item.backdrop_path))
            .slice(0, 5);
          setSuggestions(filtered);
        }
      } catch (err) {
        console.error('Live search error:', err);
      } finally {
        setLoadingSuggestions(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [liveQuery]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (liveQuery.trim()) {
      navigate(`/search?q=${encodeURIComponent(liveQuery.trim())}`);
      setSearchOpen(false);
      setLiveQuery('');
    }
  };

  const handleSelectSuggestion = (item) => {
    navigate(`/play/${item.media_type}/${item.id}`);
    setSearchOpen(false);
    setLiveQuery('');
  };

  const bottomNavItems = [
    { path: '/movies', icon: Film, label: 'Movie' },
    { path: '/tv', icon: Tv, label: 'TV series' },
    { path: '/live', icon: Radio, label: 'Live TV' },
    { path: '/search', icon: SearchIcon, label: 'Search' },
  ];

  const isBottomActive = (path) => {
    if (path === '/movies') {
      return (
        location.pathname === '/movies' ||
        location.pathname === '/' ||
        location.pathname.startsWith('/play/movie') ||
        location.pathname.startsWith('/explore/movie')
      );
    }
    if (path === '/tv') {
      return (
        location.pathname === '/tv' ||
        location.pathname.startsWith('/play/tv') ||
        location.pathname.startsWith('/explore/tv')
      );
    }
    if (path === '/live') {
      return location.pathname === '/live' || location.pathname.startsWith('/live');
    }
    if (path === '/search') {
      return location.pathname === '/search' || location.pathname.startsWith('/search');
    }
    return location.pathname === path;
  };

  return (
    <>
      {/* Top Navbar — Desktop full, Mobile simplified */}
      <nav className={`nav ${show ? "nav-black" : "nav-transparent"}`}>
        <Link to="/" className="logo">MOVIEWATCHER</Link>
        
        {/* Desktop nav links */}
        <div className="nav-links">
          <Link to="/" className={isActive('/')}>Home</Link>
          <Link to="/movies" className={isActive('/movies')}>Movies</Link>
          <Link to="/tv" className={isActive('/tv')}>TV Shows</Link>
          <Link to="/live" className={isActive('/live')}>Live TV</Link>
        </div>

        {/* Desktop right side: Instant Live Search Popover */}
        <div className="nav-right-desktop" style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
          <div className="live-search-container" ref={searchContainerRef}>
            <form onSubmit={handleSearchSubmit} className="live-search-input-wrapper">
              <SearchIcon size={18} color="var(--text-muted)" style={{ flexShrink: 0 }} />
              <input 
                type="text" 
                placeholder="Search movies, TV..." 
                value={liveQuery}
                onChange={(e) => {
                  setLiveQuery(e.target.value);
                  setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                className="live-search-input"
              />
              {liveQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setLiveQuery('');
                    setSuggestions([]);
                  }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: '2px',
                    display: 'flex',
                    alignItems: 'center'
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </form>

            {/* Live Search Results Dropdown Popover */}
            {searchOpen && liveQuery.trim() && (
              <div className="live-search-popover">
                {loadingSuggestions ? (
                  <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    Searching...
                  </div>
                ) : suggestions.length > 0 ? (
                  <>
                    <div style={{ padding: '0.5rem 0.9rem', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.5px' }}>
                      TOP MATCHES
                    </div>
                    {suggestions.map((item) => {
                      const title = item.title || item.name || 'Untitled';
                      const year = (item.release_date || item.first_air_date || '').slice(0, 4);
                      const rating = item.vote_average ? item.vote_average.toFixed(1) : null;
                      const posterUrl = item.poster_path 
                        ? `https://image.tmdb.org/t/p/w92${item.poster_path}`
                        : null;

                      return (
                        <div
                          key={`${item.media_type}-${item.id}`}
                          className="live-search-item"
                          onClick={() => handleSelectSuggestion(item)}
                        >
                          {posterUrl ? (
                            <img src={posterUrl} alt={title} className="live-search-poster" />
                          ) : (
                            <div className="live-search-poster" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <Film size={20} color="var(--text-muted)" />
                            </div>
                          )}
                          <div className="live-search-info">
                            <div className="live-search-title">{title}</div>
                            <div className="live-search-meta">
                              <span className="live-search-badge">
                                {item.media_type === 'tv' ? 'TV' : 'Movie'}
                              </span>
                              {year && <span>{year}</span>}
                              {rating && (
                                <span style={{ display: 'flex', alignItems: 'center', gap: '3px', color: '#f59e0b' }}>
                                  <Star size={11} fill="#f59e0b" />
                                  {rating}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    <div
                      className="live-search-view-all"
                      onClick={handleSearchSubmit}
                    >
                      View all results for "{liveQuery}" →
                    </div>
                  </>
                ) : (
                  <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    No quick matches found. Press Enter to search.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </nav>

      {/* Bottom Navigation — Mobile Only */}
      <nav className="bottom-nav">
        {bottomNavItems.map(item => {
          const Icon = item.icon;
          const active = isBottomActive(item.path);
          return (
            <button 
              key={item.path}
              className={`bottom-nav-item ${active ? 'active' : ''}`}
              onClick={() => navigate(item.path)}
            >
              <Icon className="bottom-nav-icon" size={22} strokeWidth={active ? 2.5 : 1.8} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
export default Navbar;
