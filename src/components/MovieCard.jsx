import { Link } from 'react-router-dom';
import { useUser } from '../context/UserContext';
import { Plus, Check, X } from 'lucide-react';

const MovieCard = ({ item, type, isLargeRow, onRemove, showProgress }) => {
  const { toggleWatchlist, isInWatchlist } = useUser();
  const mediaType = item.media_type || type || 'movie';
  const saved = isInWatchlist(item.id);

  const imagePath = isLargeRow ? item.poster_path : (item.backdrop_path || item.poster_path);
  const imageUrl = imagePath 
    ? `https://image.tmdb.org/t/p/w500${imagePath}`
    : 'https://via.placeholder.com/500x280?text=No+Image';

  const srcSet = imagePath 
    ? `https://image.tmdb.org/t/p/w342${imagePath} 342w, https://image.tmdb.org/t/p/w500${imagePath} 500w, https://image.tmdb.org/t/p/w780${imagePath} 780w`
    : undefined;

  const sizes = isLargeRow 
    ? '(max-width: 600px) 140px, (max-width: 1024px) 180px, 220px'
    : '(max-width: 600px) 200px, (max-width: 1024px) 280px, 320px';

  const handleToggle = (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWatchlist(item);
  };

  const handleRemove = (e) => {
    e.preventDefault();
    e.stopPropagation();
    onRemove();
  };

  return (
    <Link to={`/play/${mediaType}/${item.id}`} className={`row-card ${isLargeRow ? 'row-card-large' : ''}`}>
      <div style={{ position: 'relative' }}>
        <img 
          src={imageUrl} 
          srcSet={srcSet}
          sizes={sizes}
          alt={item.title || item.name} 
          loading="lazy" 
          decoding="async"
          className="row-card-img" 
        />
        
        {onRemove && (
          <button 
            onClick={handleRemove}
            style={{
              position: 'absolute',
              top: '6px',
              right: '6px',
              background: 'rgba(0,0,0,0.7)',
              border: 'none',
              borderRadius: '50%',
              width: '28px',
              height: '28px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 10,
              backdropFilter: 'blur(4px)'
            }}
          >
            <X size={14} color="white" />
          </button>
        )}

        {item.season && item.episode && (
          <div style={{
            position: 'absolute',
            bottom: '6px',
            right: '6px',
            background: 'rgba(0,0,0,0.85)',
            padding: '2px 6px',
            borderRadius: '4px',
            fontSize: '0.65rem',
            fontWeight: 'bold',
            border: '1px solid rgba(255,255,255,0.15)',
            backdropFilter: 'blur(4px)'
          }}>
            S{item.season} E{item.episode}
          </div>
        )}

        {/* Continue Watching Progress Bar */}
        {showProgress && (
          <div className="continue-progress">
            <div className="continue-progress-fill" style={{ width: '35%' }} />
          </div>
        )}
      </div>
      <div className="row-card-info">
        <h4>{item.title || item.name}</h4>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.3rem' }}>
          <span className="rating" style={{ fontSize: '0.8rem' }}>⭐ {item.vote_average?.toFixed(1) || 'NR'}</span>
          <button className="watchlist-btn" onClick={handleToggle}>
            {saved ? <Check size={16} color="white" /> : <Plus size={16} color="white" />}
          </button>
        </div>
      </div>
    </Link>
  );
};
export default MovieCard;
