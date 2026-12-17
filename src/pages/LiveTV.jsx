import { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { getIndianChannels } from '../services/iptv';
import { loadFavoriteChannels, saveFavoriteChannels } from '../services/storage';
import { Radio, RefreshCw, Search, Tv, AlertCircle, Star, X } from 'lucide-react';

const FAVORITES_CATEGORY = '★ Favorites';
const STALL_TIMEOUT_MS = 10000;

const LiveTV = () => {
  const [channels, setChannels] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [favoriteIds, setFavoriteIds] = useState(() => loadFavoriteChannels());

  const [activeChannel, setActiveChannel] = useState(null);
  const [streamIndex, setStreamIndex] = useState(0);
  const [streamAttempt, setStreamAttempt] = useState(0);
  const [streamStatus, setStreamStatus] = useState('idle'); // 'idle' | 'loading' | 'playing' | 'error'
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);

  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const mountedRef = useRef(true);
  const loadRequestIdRef = useRef(0);

  const loadChannels = useCallback(async () => {
    const requestId = ++loadRequestIdRef.current;
    setLoading(true);
    setFetchError(false);
    try {
      const data = await getIndianChannels();
      if (!mountedRef.current || loadRequestIdRef.current !== requestId) return;
      setChannels(data);
    } catch {
      if (!mountedRef.current || loadRequestIdRef.current !== requestId) return;
      setFetchError(true);
      setChannels([]);
    } finally {
      if (mountedRef.current && loadRequestIdRef.current === requestId) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    loadChannels();
    return () => {
      mountedRef.current = false;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [loadChannels]);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const toggleFavoriteChannel = useCallback((channelId) => {
    if (!channelId) return;
    setFavoriteIds((prev) => {
      const exists = prev.includes(channelId);
      const next = exists ? prev.filter((id) => id !== channelId) : [...prev, channelId];
      saveFavoriteChannels(next);
      return next;
    });
  }, []);

  const hasExistingFavorites = useMemo(
    () => favoriteIds.length > 0 && channels.some((c) => favoriteSet.has(c.id)),
    [favoriteIds, channels, favoriteSet]
  );

  // If user un-favorites all channels while viewing Favorites tab, switch back to All
  useEffect(() => {
    if (selectedCategory === FAVORITES_CATEGORY && !hasExistingFavorites) {
      setSelectedCategory('All');
    }
  }, [selectedCategory, hasExistingFavorites]);

  const categories = useMemo(() => {
    const uniqueCats = [...new Set(channels.map((c) => c.category))].filter(Boolean).sort();
    return hasExistingFavorites
      ? ['All', FAVORITES_CATEGORY, ...uniqueCats]
      : ['All', ...uniqueCats];
  }, [channels, hasExistingFavorites]);

  const filteredChannels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return channels.filter((c) => {
      const catMatch =
        selectedCategory === 'All'
          ? true
          : selectedCategory === FAVORITES_CATEGORY
            ? favoriteSet.has(c.id)
            : c.category === selectedCategory;
      const nameMatch = !q || c.name.toLowerCase().includes(q);
      return catMatch && nameMatch;
    });
  }, [channels, selectedCategory, searchQuery, favoriteSet]);

  const selectChannel = (channel) => {
    setActiveChannel(channel);
    setStreamIndex(0);
    setStreamStatus('loading');
    setStreamAttempt((n) => n + 1);
  };

  const retryStream = () => {
    if (!activeChannel) return;
    setStreamIndex(0);
    setStreamStatus('loading');
    setStreamAttempt((n) => n + 1);
  };

  // Attach HLS after <video> mounts whenever activeChannel or streamIndex changes
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!activeChannel || !videoEl) return;

    const currentUrl = activeChannel.urls?.[streamIndex];
    if (!currentUrl) {
      setStreamStatus('error');
      return;
    }

    let settled = false;
    setStreamStatus('loading');
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const advanceOrError = () => {
      if (settled) return;
      settled = true;
      if (streamIndex + 1 < (activeChannel.urls?.length || 0)) {
        setStreamIndex((prev) => prev + 1);
      } else {
        setStreamStatus('error');
      }
    };

    const stallTimer = setTimeout(() => {
      if (settled) return;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      advanceOrError();
    }, STALL_TIMEOUT_MS);

    const markPlaying = () => {
      settled = true;
      clearTimeout(stallTimer);
      setStreamStatus('playing');
    };

    let cancelled = false;
    let hlsInstance = null;

    if (videoEl.canPlayType('application/vnd.apple.mpegurl')) {
      videoEl.src = currentUrl;
      const onMeta = () => {
        markPlaying();
        videoEl.play().catch(() => {});
      };
      const onNativeErr = () => {
        clearTimeout(stallTimer);
        advanceOrError();
      };
      videoEl.addEventListener('loadedmetadata', onMeta);
      videoEl.addEventListener('error', onNativeErr);

      return () => {
        cancelled = true;
        settled = true;
        clearTimeout(stallTimer);
        videoEl.removeEventListener('loadedmetadata', onMeta);
        videoEl.removeEventListener('error', onNativeErr);
        videoEl.pause();
        videoEl.removeAttribute('src');
        videoEl.load();
      };
    }

    import('hls.js')
      .then(({ default: Hls }) => {
        if (cancelled || settled) return;
        if (Hls.isSupported()) {
          const hls = new Hls({
            enableWorker: true,
            manifestLoadingTimeOut: 8000,
            levelLoadingTimeOut: 8000,
          });
          hlsInstance = hls;
          hlsRef.current = hls;
          hls.loadSource(currentUrl);
          hls.attachMedia(videoEl);

          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            markPlaying();
            videoEl.play().catch(() => {});
          });

          hls.on(Hls.Events.ERROR, (_event, data) => {
            if (data.fatal) {
              clearTimeout(stallTimer);
              hls.destroy();
              if (hlsRef.current === hls) hlsRef.current = null;
              advanceOrError();
            }
          });
        } else {
          clearTimeout(stallTimer);
          advanceOrError();
        }
      })
      .catch(() => {
        if (!cancelled) {
          clearTimeout(stallTimer);
          advanceOrError();
        }
      });

    return () => {
      cancelled = true;
      settled = true;
      clearTimeout(stallTimer);
      if (hlsInstance) {
        hlsInstance.destroy();
        if (hlsRef.current === hlsInstance) hlsRef.current = null;
      }
      videoEl.pause();
      videoEl.removeAttribute('src');
      videoEl.load();
    };
  }, [activeChannel, streamIndex, streamAttempt]);

  if (loading) {
    return (
      <div
        className="livetv-page page-enter"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '60vh',
        }}
      >
        <div className="loading-spinner" />
        <p style={{ color: 'var(--text-muted)', marginTop: '1rem' }}>
          Loading Live TV Channels...
        </p>
      </div>
    );
  }

  if (fetchError) {
    return (
      <div
        className="livetv-page page-enter"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '60vh',
          textAlign: 'center',
          gap: '1rem',
        }}
      >
        <AlertCircle size={42} color="var(--primary)" />
        <h2>Could not load Live TV channels</h2>
        <p style={{ color: 'var(--text-muted)', maxWidth: '420px', fontSize: '0.92rem' }}>
          The IPTV playlist could not be reached right now. Check your connection and try again.
        </p>
        <button
          type="button"
          className="btn"
          onClick={loadChannels}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <RefreshCw size={16} />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  const activeIsFavorite = activeChannel ? favoriteSet.has(activeChannel.id) : false;

  return (
    <div className="livetv-page page-enter">
      <div className="livetv-layout">
        {/* Player */}
        <div className="player-container glass-panel">
          {activeChannel ? (
            <>
              <div className="livetv-player-header">
                <div className="livetv-title-group">
                  <span className="server-live-dot" />
                  <h2 className="channel-title" style={{ marginBottom: 0 }}>
                    {activeChannel.name}
                  </h2>
                  {activeChannel.urls.length > 1 && (
                    <span className="livetv-source-chip">
                      Source {streamIndex + 1}/{activeChannel.urls.length}
                    </span>
                  )}
                </div>
                <div className="livetv-header-actions">
                  <button
                    type="button"
                    className={`player-tool-pill livetv-fav-header-btn ${
                      activeIsFavorite ? 'active' : ''
                    }`}
                    onClick={() => toggleFavoriteChannel(activeChannel.id)}
                    aria-label={
                      activeIsFavorite
                        ? `Unpin ${activeChannel.name} from favorites`
                        : `Pin ${activeChannel.name} to favorites`
                    }
                    aria-pressed={activeIsFavorite}
                  >
                    <Star
                      size={13}
                      fill={activeIsFavorite ? '#facc15' : 'none'}
                      color={activeIsFavorite ? '#facc15' : 'currentColor'}
                    />
                    <span>{activeIsFavorite ? 'Pinned' : 'Pin'}</span>
                  </button>
                  {activeChannel.urls.length > 1 && (
                    <button
                      type="button"
                      className="player-tool-pill"
                      onClick={() => {
                        setStreamIndex((streamIndex + 1) % activeChannel.urls.length);
                        setStreamAttempt((n) => n + 1);
                      }}
                    >
                      <RefreshCw size={13} />
                      <span>Switch Source</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="video-wrapper" style={{ position: 'relative' }}>
                <video ref={videoRef} controls playsInline />
                {streamStatus === 'loading' && (
                  <div className="livetv-overlay">
                    <div className="loading-spinner" />
                    <p>Connecting to stream...</p>
                  </div>
                )}
                {streamStatus === 'error' && (
                  <div className="livetv-overlay">
                    <AlertCircle size={36} color="var(--primary)" />
                    <p>Stream offline or blocked by broadcaster.</p>
                    <button
                      type="button"
                      className="btn"
                      onClick={retryStream}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}
                    >
                      <RefreshCw size={15} />
                      <span>Retry Stream</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="placeholder-text" style={{ flexDirection: 'column', gap: '0.75rem' }}>
              <Tv size={42} style={{ opacity: 0.35 }} />
              <p>Select a channel to start watching</p>
            </div>
          )}
        </div>

        {/* Channel List */}
        <aside className="channel-list glass-panel">
          <div className="livetv-sidebar-top">
            <h2 style={{ fontSize: '1.25rem', margin: 0 }}>Channels</h2>
            <span className="server-online-count">{filteredChannels.length}</span>
          </div>

          <div className="livetv-search-box">
            <Search size={15} color="var(--text-muted)" />
            <input
              type="text"
              placeholder="Search channels..."
              aria-label="Search channels"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="livetv-search-clear"
                onClick={() => setSearchQuery('')}
                aria-label="Clear channel search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Category Chips */}
          <div className="category-chips">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`category-chip ${selectedCategory === cat ? 'active' : ''}`}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="channel-buttons">
            {filteredChannels.map((c, idx) => {
              const isFav = favoriteSet.has(c.id);
              const isActive = activeChannel?.id === c.id;
              return (
                <div
                  key={`${c.id}-${idx}`}
                  className={`channel-row ${isActive ? 'active' : ''}`}
                >
                  <button
                    type="button"
                    className={`btn channel-btn ${isActive ? 'active' : ''}`}
                    onClick={() => selectChannel(c)}
                  >
                    {c.logo ? (
                      <img
                        src={c.logo}
                        alt=""
                        className="channel-logo"
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    ) : (
                      <Radio size={14} style={{ opacity: 0.6, flexShrink: 0 }} />
                    )}
                    <span className="channel-name-text">{c.name}</span>
                  </button>
                  <button
                    type="button"
                    className={`channel-fav-btn ${isFav ? 'favorited' : ''}`}
                    onClick={() => toggleFavoriteChannel(c.id)}
                    aria-label={
                      isFav
                        ? `Remove ${c.name} from favorites`
                        : `Add ${c.name} to favorites`
                    }
                    aria-pressed={isFav}
                    title={isFav ? 'Remove from favorites' : 'Pin to favorites'}
                  >
                    <Star
                      size={14}
                      fill={isFav ? '#facc15' : 'none'}
                      color={isFav ? '#facc15' : 'currentColor'}
                    />
                  </button>
                </div>
              );
            })}
            {filteredChannels.length === 0 && (
              <p
                style={{
                  color: 'var(--text-muted)',
                  textAlign: 'center',
                  padding: '1rem',
                  fontSize: '0.88rem',
                }}
              >
                No matching channels.
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
export default LiveTV;
