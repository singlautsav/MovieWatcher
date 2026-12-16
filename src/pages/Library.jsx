import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  Clock,
  Compass,
  Film,
  Heart,
  Play,
  Search,
  Star,
  Trash2,
  Tv,
  User,
  X,
} from 'lucide-react';
import { useUser } from '../context/userContext';
import { requestAppFullscreen } from '../utils/fullscreen';

const formatRelativeTime = (timestamp) => {
  if (!timestamp) return 'Recently';
  const now = new Date();
  const target = new Date(timestamp);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfTarget) / 86400000);

  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 30) return `${diffDays}d ago`;
  return target.toLocaleDateString();
};

const getItemType = (item) => {
  if (item?.media_type === 'tv' || item?.media_type === 'movie') return item.media_type;
  return item?.first_air_date && !item?.release_date ? 'tv' : 'movie';
};

const Library = () => {
  const {
    activeProfile,
    toggleWatchlist,
    removeFromHistory,
    clearHistory,
    rateTitle,
    getTitleRating,
  } = useUser();

  const [watchlistFilter, setWatchlistFilter] = useState('all');
  const [watchlistSort, setWatchlistSort] = useState('recent');
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);

  const historyList = useMemo(() => {
    if (!activeProfile?.history) return [];
    return Object.values(activeProfile.history)
      .filter(
        (item) =>
          item &&
          item.id &&
          !item.completed &&
          !(item.media_type === 'movie' && item.watchProgress >= 0.9)
      )
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  }, [activeProfile]);

  const watchlistItems = useMemo(() => {
    const raw = Array.isArray(activeProfile?.watchlist) ? activeProfile.watchlist : [];
    const withIndex = raw.map((item, idx) => ({
      ...item,
      media_type: getItemType(item),
      _addedOrder: idx,
    }));

    const filtered =
      watchlistFilter === 'all'
        ? withIndex
        : withIndex.filter((item) => item.media_type === watchlistFilter);

    const sorted = [...filtered];
    if (watchlistSort === 'recent') {
      sorted.sort((a, b) => b._addedOrder - a._addedOrder);
    } else if (watchlistSort === 'rating') {
      sorted.sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0));
    } else if (watchlistSort === 'title') {
      sorted.sort((a, b) =>
        (a.title || a.name || '').localeCompare(b.title || b.name || '', undefined, {
          sensitivity: 'base',
        })
      );
    }
    return sorted;
  }, [activeProfile, watchlistFilter, watchlistSort]);

  const ratedEntries = useMemo(() => {
    const ratingsObj = activeProfile?.ratings;
    if (!ratingsObj || typeof ratingsObj !== 'object') return [];

    const watchlistById = new Map(
      (activeProfile?.watchlist || []).map((item) => [`${item.id}`, item])
    );

    return Object.entries(ratingsObj)
      .map(([key, value]) => {
        if (typeof value === 'number') {
          const hist = activeProfile?.history?.[key];
          const watch = watchlistById.get(key);
          const fallback = hist || watch;
          return {
            id: fallback?.id || key,
            title: fallback?.title || fallback?.name || `Title #${key}`,
            media_type: fallback ? getItemType(fallback) : null,
            poster_path: fallback?.poster_path || null,
            backdrop_path: fallback?.backdrop_path || null,
            vote_average: fallback?.vote_average ?? null,
            rating: value,
            timestamp: fallback?.timestamp || 0,
            isLegacy: !fallback,
          };
        }
        if (value && typeof value === 'object' && typeof value.rating === 'number') {
          return {
            ...value,
            id: value.id ?? key,
            media_type: getItemType(value),
            title: value.title || value.name || `Title #${key}`,
            isLegacy: false,
          };
        }
        return null;
      })
      .filter((entry) => entry && entry.rating >= 1)
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0) || b.rating - a.rating);
  }, [activeProfile]);

  return (
    <div className="library-page page-enter">
      <div className="library-header">
        <div>
          <h1>My Library</h1>
          <p className="library-subtitle">
            Continue watching, saved watchlist, and your personal ratings.
          </p>
        </div>

        <div className="library-header-meta">
          <div className="library-stats">
            <Link to="/favorites" className="library-stat-pill library-fav-pill">
              <Heart size={14} color="var(--primary)" fill="var(--primary)" />
              <span>{activeProfile?.favorites?.length || 0} Favorites</span>
            </Link>
            <span className="library-stat-pill">
              <Clock size={14} />
              <span>{historyList.length} Watching</span>
            </span>
            <span className="library-stat-pill">
              <Bookmark size={14} />
              <span>{activeProfile?.watchlist?.length || 0} Saved</span>
            </span>
            <span className="library-stat-pill">
              <Star size={14} />
              <span>{ratedEntries.length} Rated</span>
            </span>
          </div>
          {activeProfile && (
            <Link to="/profiles" className="library-profile-link">
              <span
                className="nav-profile-avatar"
                style={{ backgroundColor: activeProfile.color || 'var(--primary)' }}
              >
                <User size={13} color="white" />
              </span>
              <span>{activeProfile.name}</span>
            </Link>
          )}
        </div>
      </div>

      {/* Continue Watching Section */}
      <section className="library-section" aria-labelledby="continue-watching-heading">
        <div className="library-section-header">
          <div className="library-section-title-group">
            <Clock size={20} color="var(--primary)" />
            <h2 id="continue-watching-heading">Continue Watching</h2>
          </div>

          {historyList.length > 0 && (
            <div className="library-clear-controls">
              {confirmClearHistory ? (
                <div className="library-confirm-inline">
                  <span>Clear all history?</span>
                  <button
                    type="button"
                    className="library-confirm-btn"
                    onClick={() => {
                      clearHistory();
                      setConfirmClearHistory(false);
                    }}
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    className="library-cancel-btn"
                    onClick={() => setConfirmClearHistory(false)}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="library-clear-btn"
                  onClick={() => setConfirmClearHistory(true)}
                >
                  <Trash2 size={14} />
                  <span>Clear History</span>
                </button>
              )}
            </div>
          )}
        </div>

        {historyList.length === 0 ? (
          <div className="library-empty glass-panel">
            <Clock size={32} className="library-empty-icon" />
            <h3>No watch history yet</h3>
            <p>Start playing a movie or series and it will appear right here to resume anytime.</p>
            <div className="library-empty-actions">
              <Link to="/explore/movie" className="btn">
                <Compass size={16} />
                <span>Explore Movies</span>
              </Link>
              <Link to="/explore/tv" className="library-secondary-cta">
                <Tv size={16} />
                <span>Explore TV Shows</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="library-grid">
            {historyList.map((item) => {
              const mediaType = getItemType(item);
              const isTV = mediaType === 'tv' && item.season != null && item.episode != null;
              const playUrl = isTV
                ? `/play/tv/${item.id}?s=${item.season}&e=${item.episode}`
                : `/play/${mediaType}/${item.id}`;
              const imagePath = item.backdrop_path || item.poster_path;
              const title = item.title || item.name || 'Untitled';

              return (
                <article key={`hist-${mediaType}-${item.id}`} className="library-card glass-panel">
                  <Link
                    to={playUrl}
                    state={{ startFullscreen: true }}
                    onClick={requestAppFullscreen}
                    className="library-card-media"
                  >
                    {imagePath ? (
                      <img
                        src={`https://image.tmdb.org/t/p/w500${imagePath}`}
                        alt={title}
                        loading="lazy"
                      />
                    ) : (
                      <div className="library-card-placeholder">
                        <Film size={28} />
                      </div>
                    )}
                    <span className="library-resume-badge">
                      <Play size={11} fill="currentColor" />
                      <span>Resume</span>
                    </span>
                    {isTV && (
                      <span className="library-episode-badge">
                        S{item.season} E{item.episode}
                      </span>
                    )}
                  </Link>

                  <button
                    type="button"
                    className="library-remove-btn"
                    onClick={() => removeFromHistory(item.id)}
                    aria-label={`Remove ${title} from Continue Watching`}
                    title="Remove from history"
                  >
                    <X size={14} />
                  </button>

                  <div className="library-card-body">
                    <Link to={playUrl} className="library-card-title">
                      {title}
                    </Link>
                    <div className="library-card-meta">
                      <span className="library-type-tag">
                        {mediaType === 'tv' ? 'TV' : 'Movie'}
                      </span>
                      <span className="library-time-tag">
                        {formatRelativeTime(item.timestamp)}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* My Watchlist Section */}
      <section className="library-section" aria-labelledby="watchlist-heading">
        <div className="library-section-header library-section-header-wrap">
          <div className="library-section-title-group">
            <Bookmark size={20} color="var(--primary)" />
            <h2 id="watchlist-heading">My Watchlist</h2>
          </div>

          <div className="library-controls">
            <div className="library-filter-pills" role="group" aria-label="Filter watchlist by type">
              {[
                { id: 'all', label: 'All' },
                { id: 'movie', label: 'Movies' },
                { id: 'tv', label: 'TV Shows' },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  className={`library-filter-pill ${watchlistFilter === pill.id ? 'active' : ''}`}
                  onClick={() => setWatchlistFilter(pill.id)}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Sort watchlist"
              value={watchlistSort}
              onChange={(e) => setWatchlistSort(e.target.value)}
              className="custom-select library-sort-select"
            >
              <option value="recent">Recently Added</option>
              <option value="rating">Highest Rated</option>
              <option value="title">Title A-Z</option>
            </select>
          </div>
        </div>

        {(activeProfile?.watchlist?.length || 0) === 0 ? (
          <div className="library-empty glass-panel">
            <Bookmark size={32} className="library-empty-icon" />
            <h3>Your watchlist is empty</h3>
            <p>Save movies and TV shows with the + button so you can easily find them later.</p>
            <div className="library-empty-actions">
              <Link to="/explore/movie" className="btn">
                <Compass size={16} />
                <span>Explore Catalog</span>
              </Link>
              <Link to="/search" className="library-secondary-cta">
                <Search size={16} />
                <span>Search Titles</span>
              </Link>
            </div>
          </div>
        ) : watchlistItems.length === 0 ? (
          <div className="library-empty glass-panel">
            <h3>No {watchlistFilter === 'tv' ? 'TV shows' : 'movies'} in your watchlist</h3>
            <p>Switch back to All or explore more titles to save.</p>
            <div className="library-empty-actions">
              <button
                type="button"
                className="btn"
                onClick={() => setWatchlistFilter('all')}
              >
                Show All Saved
              </button>
            </div>
          </div>
        ) : (
          <div className="library-grid">
            {watchlistItems.map((item) => {
              const title = item.title || item.name || 'Untitled';
              const personalRating = getTitleRating(item.id);
              const imagePath = item.poster_path || item.backdrop_path;
              const playUrl = `/play/${item.media_type}/${item.id}`;

              return (
                <article key={`watch-${item.media_type}-${item.id}`} className="library-card glass-panel">
                  <Link to={playUrl} className="library-card-media library-card-poster">
                    {imagePath ? (
                      <img
                        src={`https://image.tmdb.org/t/p/w500${imagePath}`}
                        alt={title}
                        loading="lazy"
                      />
                    ) : (
                      <div className="library-card-placeholder">
                        <Film size={28} />
                      </div>
                    )}
                    {personalRating > 0 && (
                      <span className="library-personal-rating" title={`Your rating: ${personalRating}/5`}>
                        ★ {personalRating}/5
                      </span>
                    )}
                  </Link>

                  <button
                    type="button"
                    className="library-remove-btn"
                    onClick={() => toggleWatchlist(item)}
                    aria-label={`Remove ${title} from My Watchlist`}
                    title="Remove from watchlist"
                  >
                    <X size={14} />
                  </button>

                  <div className="library-card-body">
                    <Link to={playUrl} className="library-card-title">
                      {title}
                    </Link>
                    <div className="library-card-meta">
                      <span className="library-type-tag">
                        {item.media_type === 'tv' ? 'TV' : 'Movie'}
                      </span>
                      <span className="library-tmdb-rating">
                        ⭐ {item.vote_average ? Number(item.vote_average).toFixed(1) : 'NR'}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Rated & Watched Section */}
      <section className="library-section" aria-labelledby="rated-heading">
        <div className="library-section-header">
          <div className="library-section-title-group">
            <Star size={20} color="#f59e0b" />
            <h2 id="rated-heading">Rated &amp; Watched</h2>
          </div>
        </div>

        {ratedEntries.length === 0 ? (
          <div className="library-empty glass-panel">
            <Star size={32} className="library-empty-icon" />
            <h3>No personal ratings yet</h3>
            <p>Rate any movie or series from its player page (1–5 ★) to keep a personal log.</p>
          </div>
        ) : (
          <div className="library-grid">
            {ratedEntries.map((entry) => {
              const imagePath = entry.poster_path || entry.backdrop_path;
              const playUrl = entry.media_type ? `/play/${entry.media_type}/${entry.id}` : null;

              return (
                <article key={`rated-${entry.id}`} className="library-card glass-panel">
                  {playUrl ? (
                    <Link to={playUrl} className="library-card-media library-card-poster">
                      {imagePath ? (
                        <img
                          src={`https://image.tmdb.org/t/p/w500${imagePath}`}
                          alt={entry.title}
                          loading="lazy"
                        />
                      ) : (
                        <div className="library-card-placeholder">
                          <Film size={28} />
                        </div>
                      )}
                      <span className="library-personal-rating">★ {entry.rating}/5</span>
                    </Link>
                  ) : (
                    <div className="library-card-media library-card-poster">
                      <div className="library-card-placeholder">
                        <Film size={28} />
                      </div>
                      <span className="library-personal-rating">★ {entry.rating}/5</span>
                    </div>
                  )}

                  <button
                    type="button"
                    className="library-remove-btn"
                    onClick={() => rateTitle(entry, 0)}
                    aria-label={`Remove rating for ${entry.title}`}
                    title="Clear rating"
                  >
                    <X size={14} />
                  </button>

                  <div className="library-card-body">
                    {playUrl ? (
                      <Link to={playUrl} className="library-card-title">
                        {entry.title}
                      </Link>
                    ) : (
                      <span className="library-card-title">{entry.title}</span>
                    )}
                    <div className="library-card-meta">
                      {entry.media_type && (
                        <span className="library-type-tag">
                          {entry.media_type === 'tv' ? 'TV' : 'Movie'}
                        </span>
                      )}
                      <div className="fav-stars-row" role="group" aria-label={`Rated ${entry.rating} out of 5`}>
                        {[1, 2, 3, 4, 5].map((starNum) => {
                          const filled = entry.rating >= starNum;
                          return (
                            <button
                              key={starNum}
                              type="button"
                              className={`fav-star-btn ${filled ? 'filled' : ''}`}
                              onClick={() =>
                                rateTitle(entry, entry.rating === starNum ? 0 : starNum)
                              }
                              aria-label={`Rate ${entry.title} ${starNum} out of 5 stars`}
                              aria-pressed={filled}
                            >
                              <Star
                                size={12}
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
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export default Library;
