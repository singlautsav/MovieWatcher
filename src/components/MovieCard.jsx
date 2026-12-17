import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useUser } from '../context/userContext';
import { Plus, Check, X, Film } from 'lucide-react';
import { requestAppFullscreen } from '../utils/fullscreen';

const MovieCard = ({ item, type, isLargeRow, onRemove, showProgress }) => {
  const { toggleWatchlist, isInWatchlist, getTitleRating, getWatchedProgress } = useUser();
  const [imgFailed, setImgFailed] = useState(false);
  const mediaType =
    item.media_type || type || (item.first_air_date && !item.release_date ? 'tv' : 'movie');
  const saved = isInWatchlist(item.id);
  const personalRating = getTitleRating(item.id);
  const savedProgress = mediaType === 'tv' ? getWatchedProgress(item.id) : null;
  const resumeSeason = item.season ?? savedProgress?.season ?? null;
  const resumeEpisode = item.episode ?? savedProgress?.episode ?? null;
  const title = item.title || item.name || 'Untitled';
  const showEpisodeBadge =
    mediaType === 'tv' && resumeSeason != null && resumeEpisode != null;

  const imagePath = isLargeRow ? item.poster_path : item.backdrop_path || item.poster_path;
  const imageUrl = imagePath ? `https://image.tmdb.org/t/p/w500${imagePath}` : null;

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  const srcSet = imagePath
    ? `https://image.tmdb.org/t/p/w342${imagePath} 342w, https://image.tmdb.org/t/p/w500${imagePath} 500w, https://image.tmdb.org/t/p/w780${imagePath} 780w`
    : undefined;

  const sizes = isLargeRow
    ? '(max-width: 600px) 140px, (max-width: 1024px) 180px, 220px'
    : '(max-width: 600px) 200px, (max-width: 1024px) 280px, 320px';

  const handleToggle = (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWatchlist({ ...item, media_type: item.media_type || mediaType });
  };

  const handleRemove = (e) => {
    e.preventDefault();
    e.stopPropagation();
    onRemove();
  };

  const playUrl = showEpisodeBadge
    ? `/play/tv/${item.id}?s=${resumeSeason}&e=${resumeEpisode}`
    : `/play/${mediaType}/${item.id}`;
  const canStartFullscreen =
    item._availabilityStatus !== 'theatrical_only' && item._availabilityStatus !== 'upcoming';

  return (
    <Link
      to={playUrl}
      state={canStartFullscreen ? { startFullscreen: true } : undefined}
      onClick={() => {
        if (canStartFullscreen) requestAppFullscreen();
      }}
      className={`row-card ${isLargeRow ? 'row-card-large' : ''}`}
    >
      <div style={{ position: 'relative' }}>
        {imageUrl && !imgFailed ? (
          <img
            src={imageUrl}
            srcSet={srcSet}
            sizes={sizes}
            alt={title}
            loading="lazy"
            decoding="async"
            className="row-card-img"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="row-card-img row-card-placeholder">
            <Film size={24} />
          </div>
        )}

        {onRemove && (
          <button
            type="button"
            onClick={handleRemove}
            aria-label={`Remove ${title}`}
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
              backdropFilter: 'blur(4px)',
            }}
          >
            <X size={14} color="white" />
          </button>
        )}

        {showProgress && <div className="continue-resume-pill">Resume</div>}

        {!showProgress && item._availabilityStatus === 'theatrical_only' && (
          <div className="card-avail-pill theatrical" title="Currently in theaters only — not on OTT yet">
            In Theaters
          </div>
        )}
        {!showProgress && item._availabilityStatus === 'upcoming' && (
          <div className="card-avail-pill upcoming" title="Not released yet">
            Coming Soon
          </div>
        )}

        {showEpisodeBadge && (
          <div
            className="card-episode-badge"
            style={{
              position: 'absolute',
              bottom: '6px',
              right: '6px',
              background: 'rgba(0,0,0,0.85)',
              padding: '2px 6px',
              borderRadius: '4px',
              fontSize: '0.65rem',
              fontWeight: 'bold',
              border: '1px solid rgba(255,255,255,0.15)',
              backdropFilter: 'blur(4px)',
            }}
          >
            S{resumeSeason} E{resumeEpisode}
          </div>
        )}
        {showProgress && item.watchProgress > 0 && (
          <div className="card-watch-progress-track" aria-hidden="true">
            <div
              className="card-watch-progress-fill"
              style={{ width: `${Math.min(100, Math.round(item.watchProgress * 100))}%` }}
            />
          </div>
        )}
      </div>
      <div className="row-card-info">
        <h4>{title}</h4>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: '0.3rem',
            gap: '0.35rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0 }}>
            <span className="rating" style={{ fontSize: '0.8rem' }}>
              ⭐ {item.vote_average?.toFixed(1) || 'NR'}
            </span>
            {personalRating > 0 && (
              <span
                className="card-personal-rating"
                title={`Your rating: ${personalRating}/5`}
              >
                ★ {personalRating}/5
              </span>
            )}
          </div>
          <button
            type="button"
            className="watchlist-btn"
            onClick={handleToggle}
            aria-label={saved ? `Remove ${title} from My List` : `Add ${title} to My List`}
          >
            {saved ? <Check size={16} color="white" /> : <Plus size={16} color="white" />}
          </button>
        </div>
      </div>
    </Link>
  );
};

export default MovieCard;
