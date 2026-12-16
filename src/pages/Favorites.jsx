import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Film, Heart, Search as SearchIcon, Sparkles, Star, X } from 'lucide-react';
import { useUser } from '../context/userContext';
import { getTopRated, searchContent } from '../services/tmdb';
import { getUserTasteSummary } from '../services/recommendations';

const getItemType = (item) => {
  if (item?.media_type === 'tv' || item?.media_type === 'movie') return item.media_type;
  return item?.first_air_date && !item?.release_date ? 'tv' : 'movie';
};

const Favorites = () => {
  const {
    activeProfile,
    toggleFavorite,
    isFavorite,
    rateTitle,
    getTitleRating,
  } = useUser();

  const [query, setQuery] = useState('');
  const [mediaFilter, setMediaFilter] = useState('all');
  const [pickerItems, setPickerItems] = useState([]);
  const [loadingPicker, setLoadingPicker] = useState(false);

  const favorites = useMemo(
    () => (Array.isArray(activeProfile?.favorites) ? activeProfile.favorites : []),
    [activeProfile]
  );

  const tasteSummary = useMemo(() => getUserTasteSummary(activeProfile), [activeProfile]);

  const filteredFavorites = useMemo(() => {
    if (mediaFilter === 'all') return favorites;
    return favorites.filter((item) => getItemType(item) === mediaFilter);
  }, [favorites, mediaFilter]);

  // Load either search results or popular classics/top-rated starters for quick picking
  useEffect(() => {
    let cancelled = false;
    const trimmed = query.trim();

    if (!trimmed) {
      setLoadingPicker(true);
      Promise.all([getTopRated('movie'), getTopRated('tv')])
        .then(([mov, tv]) => {
          if (cancelled) return;
          const movList = (mov?.results || []).slice(0, 8).map((m) => ({ ...m, media_type: 'movie' }));
          const tvList = (tv?.results || []).slice(0, 8).map((t) => ({ ...t, media_type: 'tv' }));
          const interleaved = [];
          const maxLen = Math.max(movList.length, tvList.length);
          for (let i = 0; i < maxLen; i++) {
            if (movList[i]) interleaved.push(movList[i]);
            if (tvList[i]) interleaved.push(tvList[i]);
          }
          setPickerItems(interleaved);
        })
        .catch(() => {
          if (!cancelled) setPickerItems([]);
        })
        .finally(() => {
          if (!cancelled) setLoadingPicker(false);
        });

      return () => {
        cancelled = true;
      };
    }

    const timer = setTimeout(async () => {
      setLoadingPicker(true);
      try {
        const data = await searchContent(trimmed, 1);
        if (cancelled) return;
        const raw = Array.isArray(data?.results) ? data.results : [];
        setPickerItems(
          raw.filter((item) => item.media_type === 'movie' || item.media_type === 'tv')
        );
      } catch {
        if (!cancelled) setPickerItems([]);
      } finally {
        if (!cancelled) setLoadingPicker(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const displayedPicker = useMemo(() => {
    if (mediaFilter === 'all') return pickerItems;
    return pickerItems.filter((item) => getItemType(item) === mediaFilter);
  }, [pickerItems, mediaFilter]);

  const renderCard = (item, keyPrefix) => {
    const type = getItemType(item);
    const title = item.title || item.name || 'Untitled';
    const year = (item.release_date || item.first_air_date || '').slice(0, 4);
    const imagePath = item.poster_path || item.backdrop_path;
    const fav = isFavorite(item.id);
    const currentRating = getTitleRating(item.id);
    const playUrl = `/play/${type}/${item.id}`;

    return (
      <article key={`${keyPrefix}-${type}-${item.id}`} className="fav-picker-card glass-panel">
        <Link to={playUrl} className="fav-picker-poster-wrap">
          {imagePath ? (
            <img
              src={`https://image.tmdb.org/t/p/w342${imagePath}`}
              alt={title}
              loading="lazy"
            />
          ) : (
            <div className="library-card-placeholder">
              <Film size={24} />
            </div>
          )}
          <span className="fav-picker-type">{type === 'tv' ? 'TV' : 'Movie'}</span>
        </Link>

        <div className="fav-picker-body">
          <Link to={playUrl} className="fav-picker-title" title={title}>
            {title}
          </Link>
          <div className="fav-picker-meta">
            {year && <span>{year}</span>}
            {item.vote_average > 0 && <span>⭐ {Number(item.vote_average).toFixed(1)}</span>}
          </div>

          <div className="fav-picker-controls">
            <button
              type="button"
              className={`fav-heart-btn ${fav ? 'active' : ''}`}
              onClick={() => toggleFavorite({ ...item, media_type: type })}
              aria-label={fav ? `Remove ${title} from Favorites` : `Add ${title} to Favorites`}
              aria-pressed={fav}
            >
              <Heart size={14} fill={fav ? 'currentColor' : 'none'} />
              <span>{fav ? 'Favorited' : 'Favorite'}</span>
            </button>

            <div className="fav-stars-row" role="group" aria-label={`Rate ${title}`}>
              {[1, 2, 3, 4, 5].map((starNum) => {
                const filled = currentRating >= starNum;
                return (
                  <button
                    key={starNum}
                    type="button"
                    className={`fav-star-btn ${filled ? 'filled' : ''}`}
                    onClick={() =>
                      rateTitle(
                        { ...item, media_type: type },
                        currentRating === starNum ? 0 : starNum
                      )
                    }
                    aria-label={`Rate ${title} ${starNum} out of 5 stars`}
                    aria-pressed={filled}
                  >
                    <Star
                      size={13}
                      fill={filled ? '#eab308' : 'none'}
                      color={filled ? '#eab308' : 'currentColor'}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="favorites-page page-enter">
      <div className="favorites-header">
        <div>
          <h1>Best Favorites &amp; Taste</h1>
          <p className="library-subtitle">
            Pick your all-time favorite movies &amp; TV shows or rate titles to tune your Home recommendations.
          </p>
        </div>
        <div className="favorites-header-actions">
          {tasteSummary.topGenres.length > 0 && (
            <span className="rec-taste-pill">
              <Sparkles size={13} />
              <span>{tasteSummary.topGenres.join(' • ')}</span>
            </span>
          )}
          <Link to="/" className="btn">
            <span>View Recommendations</span>
          </Link>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="favorites-toolbar glass-panel">
        <div className="favorites-search-input-wrap">
          <SearchIcon size={17} color="var(--text-muted)" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any movie or TV series to favorite or rate..."
            aria-label="Search movies or TV series to add to favorites"
          />
          {query && (
            <button
              type="button"
              className="livetv-search-clear"
              aria-label="Clear favorites search"
              onClick={() => setQuery('')}
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="library-filter-pills" role="group" aria-label="Filter by media type">
          {[
            { id: 'all', label: 'All' },
            { id: 'movie', label: 'Movies' },
            { id: 'tv', label: 'TV Shows' },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              className={`library-filter-pill ${mediaFilter === pill.id ? 'active' : ''}`}
              onClick={() => setMediaFilter(pill.id)}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Saved Best Favorites Section */}
      <section className="library-section" aria-labelledby="best-favorites-heading">
        <div className="library-section-header">
          <div className="library-section-title-group">
            <Heart size={20} color="var(--primary)" fill="var(--primary)" />
            <h2 id="best-favorites-heading">
              Your Best Favorites ({filteredFavorites.length})
            </h2>
          </div>
        </div>

        {filteredFavorites.length === 0 ? (
          <div className="library-empty glass-panel">
            <Heart size={30} className="library-empty-icon" />
            <h3>No favorites picked yet</h3>
            <p>
              Tap <strong>Favorite</strong> or rate titles below to instantly personalize your recommendations.
            </p>
          </div>
        ) : (
          <div className="fav-picker-grid">
            {filteredFavorites.map((item) => renderCard(item, 'saved'))}
          </div>
        )}
      </section>

      {/* Pick from Search or Top Rated Starters */}
      <section className="library-section" aria-labelledby="pick-favorites-heading">
        <div className="library-section-header">
          <div className="library-section-title-group">
            <Sparkles size={20} color="#eab308" />
            <h2 id="pick-favorites-heading">
              {query.trim() ? `Search Results for "${query.trim()}"` : 'Popular Picks to Add'}
            </h2>
          </div>
        </div>

        {loadingPicker ? (
          <div className="loading-spinner" />
        ) : displayedPicker.length === 0 ? (
          <div className="library-empty glass-panel">
            <h3>No matching titles found</h3>
            <p>Try a different title or switch the All / Movies / TV Shows filter.</p>
          </div>
        ) : (
          <div className="fav-picker-grid">
            {displayedPicker.map((item) => renderCard(item, 'pick'))}
          </div>
        )}
      </section>
    </div>
  );
};

export default Favorites;
