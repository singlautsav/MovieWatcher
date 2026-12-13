import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useState, useEffect, useRef } from 'react';
import {
  Bookmark,
  Compass,
  Film,
  Home,
  Radio,
  Search as SearchIcon,
  Star,
  User,
  X,
} from 'lucide-react';
import { searchContent } from '../services/tmdb';
import { useUser } from '../context/userContext';

const Navbar = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { activeProfile } = useUser();
  const isActive = (path) => (location.pathname === path ? 'active' : '');
  const isExploreActive = location.pathname.startsWith('/explore') ? 'active' : '';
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
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close live search popover when clicking outside or pressing Escape
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Debounced search for live popover
  useEffect(() => {
    if (!liveQuery.trim()) {
      setSuggestions([]);
      setLoadingSuggestions(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoadingSuggestions(true);
      try {
        const data = await searchContent(liveQuery.trim(), 1);
        if (!cancelled && data?.results) {
          const filtered = data.results
            .filter(
              (item) =>
                (item.media_type === 'movie' || item.media_type === 'tv') &&
                (item.poster_path || item.backdrop_path)
            )
            .slice(0, 5);
          setSuggestions(filtered);
        } else if (!cancelled) {
          setSuggestions([]);
        }
      } catch {
        if (!cancelled) setSuggestions([]);
      } finally {
        if (!cancelled) setLoadingSuggestions(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [liveQuery]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (liveQuery.trim()) {
      navigate(`/search?q=${encodeURIComponent(liveQuery.trim())}`);
      setSearchOpen(false);
      setLiveQuery('');
    }
  };

  const handleSelectSuggestion = () => {
    setSearchOpen(false);
    setLiveQuery('');
  };

  const bottomNavItems = [
    { path: '/', icon: Home, label: 'Home' },
    { path: '/explore/movie', icon: Compass, label: 'Explore' },
    { path: '/library', icon: Bookmark, label: 'My List' },
    { path: '/live', icon: Radio, label: 'Live TV' },
    { path: '/search', icon: SearchIcon, label: 'Search' },
  ];

  const isBottomActive = (path) => {
    if (path === '/') {
      return (
        location.pathname === '/' ||
        location.pathname === '/movies' ||
        location.pathname === '/tv'
      );
    }
    if (path === '/explore/movie') {
      return location.pathname.startsWith('/explore');
    }
    if (path === '/library') {
      return location.pathname === '/library';
    }
    if (path === '/live') {
      return location.pathname.startsWith('/live');
    }
    if (path === '/search') {
      return location.pathname.startsWith('/search') || location.pathname === '/grid';
    }
    return location.pathname === path;
  };

  return (
    <>
      {/* Top Navbar — Desktop full, Mobile simplified */}
      <nav
        className={`nav ${show ? 'nav-black' : 'nav-transparent'}`}
        aria-label="Primary navigation"
      >
        <Link to="/" className="logo">
          MOVIEWATCHER
        </Link>

        {/* Desktop nav links */}
        <div className="nav-links">
          <Link to="/" className={isActive('/')}>
            Home
          </Link>
          <Link to="/movies" className={isActive('/movies')}>
            Movies
          </Link>
          <Link to="/tv" className={isActive('/tv')}>
            TV Shows
          </Link>
          <Link to="/explore/movie" className={isExploreActive}>
            Explore
          </Link>
          <Link to="/library" className={isActive('/library')}>
            My List
          </Link>
          <Link to="/live" className={isActive('/live')}>
            Live TV
          </Link>
        </div>

        {/* Desktop right side: Instant Live Search Popover & Profile Pill */}
        <div
          className="nav-right-desktop"
          style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}
        >
          <div className="live-search-container" ref={searchContainerRef}>
            <form onSubmit={handleSearchSubmit} className="live-search-input-wrapper">
              <SearchIcon size={18} color="var(--text-muted)" style={{ flexShrink: 0 }} />
              <input
                type="text"
                placeholder="Search movies, TV..."
                aria-label="Search movies and TV shows"
                value={liveQuery}
                onChange={(e) => {
                  setLiveQuery(e.target.value);
                  setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setSearchOpen(false);
                  }
                }}
                className="live-search-input"
              />
              {liveQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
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
                    alignItems: 'center',
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </form>

            {/* Live Search Results Dropdown Popover */}
            {searchOpen && liveQuery.trim() && (
              <div className="live-search-popover" role="region" aria-label="Quick search results">
                {loadingSuggestions ? (
                  <div
                    style={{
                      padding: '1rem',
                      textAlign: 'center',
                      color: 'var(--text-muted)',
                      fontSize: '0.85rem',
                    }}
                  >
                    Searching...
                  </div>
                ) : suggestions.length > 0 ? (
                  <>
                    <div
                      style={{
                        padding: '0.5rem 0.9rem',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        color: 'var(--text-muted)',
                        letterSpacing: '0.5px',
                      }}
                    >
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
                        <Link
                          key={`${item.media_type}-${item.id}`}
                          to={`/play/${item.media_type}/${item.id}`}
                          className="live-search-item"
                          onClick={handleSelectSuggestion}
                        >
                          {posterUrl ? (
                            <img src={posterUrl} alt={title} className="live-search-poster" />
                          ) : (
                            <div
                              className="live-search-poster"
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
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
                                <span
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '3px',
                                    color: '#f59e0b',
                                  }}
                                >
                                  <Star size={11} fill="#f59e0b" />
                                  {rating}
                                </span>
                              )}
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                    <button
                      type="button"
                      className="live-search-view-all"
                      style={{ width: '100%', borderLeft: 'none', borderRight: 'none', borderBottom: 'none' }}
                      onClick={handleSearchSubmit}
                    >
                      View all results for &quot;{liveQuery}&quot; →
                    </button>
                  </>
                ) : (
                  <div
                    style={{
                      padding: '1rem',
                      textAlign: 'center',
                      color: 'var(--text-muted)',
                      fontSize: '0.85rem',
                    }}
                  >
                    No quick matches found. Press Enter to search.
                  </div>
                )}
              </div>
            )}
          </div>

          {activeProfile && (
            <Link
              to="/profiles"
              className="nav-profile-pill"
              title="Manage Profiles"
              aria-label={`Active profile: ${activeProfile.name}. Manage profiles`}
            >
              <span
                className="nav-profile-avatar"
                style={{ backgroundColor: activeProfile.color || 'var(--primary)' }}
              >
                <User size={13} color="white" />
              </span>
              <span className="nav-profile-name">{activeProfile.name}</span>
            </Link>
          )}
        </div>

        {activeProfile && (
          <Link
            to="/profiles"
            className="nav-profile-pill nav-profile-mobile"
            title="Manage Profiles"
            aria-label={`Active profile: ${activeProfile.name}. Manage profiles`}
          >
            <span
              className="nav-profile-avatar"
              style={{ backgroundColor: activeProfile.color || 'var(--primary)' }}
            >
              <User size={13} color="white" />
            </span>
            <span className="nav-profile-name">{activeProfile.name}</span>
          </Link>
        )}
      </nav>

      {/* Bottom Navigation — Mobile Only */}
      <nav className="bottom-nav" aria-label="Mobile navigation">
        {bottomNavItems.map((item) => {
          const Icon = item.icon;
          const active = isBottomActive(item.path);
          return (
            <button
              key={item.path}
              type="button"
              className={`bottom-nav-item ${active ? 'active' : ''}`}
              onClick={() => navigate(item.path)}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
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
