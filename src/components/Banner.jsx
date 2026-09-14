import { useEffect, useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, Info, ChevronLeft, ChevronRight, Star, Flame, Plus, Check, Film } from 'lucide-react';
import { useUser } from '../context/UserContext';
import { getVideos } from '../services/tmdb';
import TrailerModal from './TrailerModal';

const AUTO_PLAY_INTERVAL = 6500;

const Banner = ({ fetchFunction, type }) => {
  const [items, setItems] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [trailerModalOpen, setTrailerModalOpen] = useState(false);
  const [trailerKey, setTrailerKey] = useState(null);
  const navigate = useNavigate();
  const { toggleWatchlist, isInWatchlist } = useUser();

  const touchStartX = useRef(null);
  const touchEndX = useRef(null);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    fetchFunction()
      .then(data => {
        if (isMounted && data?.results?.length) {
          const valid = data.results.filter(item => item.backdrop_path && (item.title || item.name)).slice(0, 8);
          setItems(valid);
          setCurrentIndex(0);
        }
        if (isMounted) setLoading(false);
      })
      .catch(() => {
        if (isMounted) setLoading(false);
      });
    return () => { isMounted = false; };
  }, [fetchFunction]);

  const nextSlide = useCallback(() => {
    setItems(curr => {
      if (curr.length <= 1) return curr;
      setCurrentIndex(prev => (prev + 1) % curr.length);
      return curr;
    });
  }, []);

  const prevSlide = useCallback(() => {
    setItems(curr => {
      if (curr.length <= 1) return curr;
      setCurrentIndex(prev => (prev - 1 + curr.length) % curr.length);
      return curr;
    });
  }, []);

  const goToSlide = (idx) => {
    setCurrentIndex(idx);
  };

  const handleWatchTrailer = async (movieItem, mType) => {
    setIsPaused(true);
    try {
      const videoData = await getVideos(mType, movieItem.id);
      const trailer = videoData?.results?.find(v => v.site === 'YouTube' && v.type === 'Trailer') 
        || videoData?.results?.find(v => v.site === 'YouTube');
      setTrailerKey(trailer?.key || null);
      setTrailerModalOpen(true);
    } catch (e) {
      setTrailerKey(null);
      setTrailerModalOpen(true);
    }
  };

  // Auto-play interval
  useEffect(() => {
    if (items.length <= 1 || isPaused) return;

    const interval = setInterval(() => {
      nextSlide();
    }, AUTO_PLAY_INTERVAL);

    return () => clearInterval(interval);
  }, [items.length, isPaused, nextSlide, currentIndex]);

  // Touch swipe support for mobile
  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0].clientX;
    setIsPaused(true);
  };

  const handleTouchMove = (e) => {
    touchEndX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = () => {
    setIsPaused(false);
    if (touchStartX.current !== null && touchEndX.current !== null) {
      const deltaX = touchStartX.current - touchEndX.current;
      if (deltaX > 45) {
        nextSlide();
      } else if (deltaX < -45) {
        prevSlide();
      }
    }
    touchStartX.current = null;
    touchEndX.current = null;
  };

  if (loading || items.length === 0) {
    return (
      <header className="banner skeleton-banner-wrapper">
        <div className="skeleton skeleton-banner" />
      </header>
    );
  }

  const currentMovie = items[currentIndex] || items[0];
  const itemMediaType = currentMovie.media_type || type || 'movie';
  const saved = isInWatchlist(currentMovie.id);
  const releaseYear = (currentMovie.release_date || currentMovie.first_air_date || '').substring(0, 4);

  const truncate = (str, n) => {
    return str?.length > n ? str.substr(0, n - 1) + "..." : str;
  };

  return (
    <header 
      className="banner banner-carousel"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      role="region"
      aria-label="Featured Media Carousel"
    >
      {/* Background slide layers for smooth cross-fading & Ken Burns zoom */}
      <div className="banner-backdrop-stack">
        {items.map((item, idx) => {
          const isActive = idx === currentIndex;
          return (
            <div
              key={item.id}
              className={`banner-slide-backdrop ${isActive ? 'active' : ''}`}
              style={{
                backgroundImage: `url("https://image.tmdb.org/t/p/original${item.backdrop_path}")`
              }}
              aria-hidden={!isActive}
            />
          );
        })}
      </div>

      {/* Lighting & Vignette Overlays for Maximum Readability */}
      <div className="banner-fadeTop" />
      <div className="banner-fadeLeft" />
      <div className="banner-fadeBottom" />

      {/* Navigation Arrows (Prev / Next) */}
      {items.length > 1 && (
        <>
          <button 
            type="button" 
            className="banner-nav-arrow banner-nav-prev"
            onClick={(e) => { e.stopPropagation(); prevSlide(); }}
            aria-label="Previous Slide"
          >
            <ChevronLeft size={28} />
          </button>
          <button 
            type="button" 
            className="banner-nav-arrow banner-nav-next"
            onClick={(e) => { e.stopPropagation(); nextSlide(); }}
            aria-label="Next Slide"
          >
            <ChevronRight size={28} />
          </button>
        </>
      )}

      {/* Main Slide Content */}
      <div className="banner-contents">
        {/* Badges / Pill Tags */}
        <div className="banner-badge-row">
          <span className="banner-pill trending">
            <Flame size={12} className="banner-pill-icon" />
            <span>Trending #{currentIndex + 1}</span>
          </span>
          <span className="banner-pill media-type">
            {itemMediaType === 'tv' ? 'TV Series' : 'Movie'}
          </span>
          {currentMovie.vote_average > 0 && (
            <span className="banner-pill rating">
              <Star size={11} fill="#eab308" color="#eab308" />
              <span>{currentMovie.vote_average.toFixed(1)}</span>
            </span>
          )}
          {releaseYear && (
            <span className="banner-pill year">{releaseYear}</span>
          )}
        </div>

        {/* Title */}
        <h1 className="banner-title" key={`title-${currentMovie.id}`}>
          {currentMovie.title || currentMovie.name || currentMovie.original_name}
        </h1>
        
        {/* Action Buttons */}
        <div className="banner-buttons">
          <button 
            type="button"
            className="banner-button play" 
            onClick={() => navigate(`/play/${itemMediaType}/${currentMovie.id}`)}
          >
            <Play fill="currentColor" size={20} /> Play
          </button>
          <button 
            type="button"
            className="banner-button trailer" 
            onClick={() => handleWatchTrailer(currentMovie, itemMediaType)}
          >
            <Film size={18} /> Trailer
          </button>
          <button 
            type="button"
            className="banner-button info"
            onClick={() => navigate(`/play/${itemMediaType}/${currentMovie.id}`)}
          >
            <Info size={20} /> More Info
          </button>
          <button 
            type="button"
            className={`banner-button watchlist ${saved ? 'active' : ''}`}
            onClick={() => toggleWatchlist(currentMovie)}
            aria-label={saved ? "Remove from watchlist" : "Add to watchlist"}
          >
            {saved ? <Check size={20} /> : <Plus size={20} />}
            <span>{saved ? 'In List' : 'My List'}</span>
          </button>
        </div>
        
        {/* Synopsis */}
        <p className="banner-description" key={`desc-${currentMovie.id}`}>
          {truncate(currentMovie.overview, 140)}
        </p>
      </div>

      {/* Interactive Carousel Progress Bar & Dots */}
      {items.length > 1 && (
        <div className="banner-indicators" role="tablist" aria-label="Carousel slide indicators">
          {items.map((item, idx) => {
            const isActive = idx === currentIndex;
            return (
              <button
                key={item.id}
                type="button"
                className={`banner-indicator-pill ${isActive ? 'active' : ''}`}
                onClick={() => goToSlide(idx)}
                aria-label={`Slide ${idx + 1}: ${item.title || item.name}`}
                aria-selected={isActive}
                role="tab"
              >
                {isActive && !isPaused && (
                  <span 
                    className="banner-progress-fill" 
                    style={{ animationDuration: `${AUTO_PLAY_INTERVAL}ms` }}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Official Trailer Modal */}
      <TrailerModal
        isOpen={trailerModalOpen}
        onClose={() => {
          setTrailerModalOpen(false);
          setIsPaused(false);
        }}
        title={currentMovie.title || currentMovie.name}
        videoKey={trailerKey}
      />
    </header>
  );
};

export default Banner;
