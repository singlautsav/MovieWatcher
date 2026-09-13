import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { Film, Tv, Radio, Search } from 'lucide-react';

const Navbar = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const isActive = (path) => location.pathname === path ? 'active' : '';
  const [show, setShow] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 50) setShow(true);
      else setShow(false);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const bottomNavItems = [
    { path: '/movies', icon: Film, label: 'Movie' },
    { path: '/tv', icon: Tv, label: 'TV series' },
    { path: '/live', icon: Radio, label: 'Live TV' },
    { path: '/search', icon: Search, label: 'Search' },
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

        {/* Desktop right side */}
        <div className="nav-right-desktop" style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
          <Link to="/search" style={{ display: 'flex', alignItems: 'center' }}>
            <Search size={24} color="white" />
          </Link>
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
