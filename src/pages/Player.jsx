import { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'react-router-dom';
import { getDetails, getSeasonDetails } from '../services/tmdb';
import { ChevronDown, Plus, Check, Star, Server, X, CheckCircle2, Play, SkipForward } from 'lucide-react';
import { useUser } from '../context/UserContext';
import MovieCard from '../components/MovieCard';

import { STREAM_PROVIDERS } from '../services/providers';

const useIsMobile = () => {
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 600);
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth <= 600);
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, []);
  return isMobile;
};

const Player = () => {
  const { type, id } = useParams();
  const isMobile = useIsMobile();
  const [details, setDetails] = useState(null);
  
  const [selectedServerName, setSelectedServerName] = useState(() => {
    try {
      return localStorage.getItem('preferredServer') || '';
    } catch(e) {
      return '';
    }
  });
  const [season, setSeason] = useState(1);
  const [episode, setEpisode] = useState(1);
  const [seasonData, setSeasonData] = useState(null);
  
  const [workingProviders, setWorkingProviders] = useState([]);
  const [probing, setProbing] = useState(true);

  const { markWatched, getWatchedProgress } = useUser();
  const progress = getWatchedProgress(id);

  const [serverDropdownOpen, setServerDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);
  const [isOverviewExpanded, setIsOverviewExpanded] = useState(false);
  const [synopsisTab, setSynopsisTab] = useState('episode');

  useEffect(() => {
    setIsOverviewExpanded(false);
    setSynopsisTab('episode');
  }, [type, id, season, episode]);

  // Close dropdown on outside click or Escape
  useEffect(() => {
    const handleClickOutside = (event) => {
      // If clicking inside the mobile sheet or dropdown menu/trigger, do not close via outside-click
      if (event.target.closest && (
        event.target.closest('.server-dropdown-menu') || 
        event.target.closest('.server-modal-root') || 
        event.target.closest('.server-dropdown-trigger')
      )) {
        return;
      }
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setServerDropdownOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setServerDropdownOpen(false);
      }
    };
    if (serverDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [serverDropdownOpen]);

  // Prevent background scroll when mobile bottom sheet is open
  useEffect(() => {
    if (serverDropdownOpen && isMobile) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [serverDropdownOpen, isMobile]);

  useEffect(() => {
    // Debugging: Listen for any cross-origin messages from the iframe!
    const handleMessage = (event) => {
      // Some providers might send messages like { type: 'timeupdate', currentTime: 120 }
      // We log them all to reverse-engineer their undocumented APIs.
      if (event.data) {
        console.log('IFRAME MESSAGE:', event.origin, event.data);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    getDetails(type, id).then(data => {
      setDetails(data);
      if (type === 'tv' && progress) {
        setSeason(progress.season || 1);
        setEpisode(progress.episode || 1);
      }
    });
  }, [type, id]);

  useEffect(() => {
    if (type === 'tv' && details) {
      getSeasonDetails(id, season).then(data => setSeasonData(data));
    }
  }, [type, id, season, details]);

  useEffect(() => {
    if (!details) return;
    
    const imdbId = details.imdb_id || details.external_ids?.imdb_id;
    const available = STREAM_PROVIDERS.filter(p => !p.reqImdb || imdbId);
    
    // Auto Probe Servers
    setProbing(true);
    setWorkingProviders([]);
    
    const probeServers = async () => {
      let foundFirst = false;
      const CHUNK_SIZE = 5;
      
      for (let i = 0; i < available.length; i += CHUNK_SIZE) {
        const chunk = available.slice(i, i + CHUNK_SIZE);
        await Promise.all(chunk.map(async (provider) => {
          const testUrl = provider.getUrl(type, id, imdbId, season, episode);
          try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 8000);
            
            const res = await fetch(`/api/probe?url=${encodeURIComponent(testUrl)}`, { 
              signal: controller.signal 
            });
            clearTimeout(timeoutId);
            
            const data = await res.json();
            if (data.ok) {
              setWorkingProviders(prev => {
                const newArr = [...prev, provider];
                return available.filter(p => newArr.includes(p));
              });
              
              if (!foundFirst) {
                foundFirst = true;
                setProbing(false); // Unblock the UI instantly!
              }
            }
          } catch (err) {
            // Probe failed or timed out
          }
        }));
      }
      
      if (!foundFirst) {
        setProbing(false);
      }
    };
    
    probeServers();
  }, [details, type, id, season, episode]);

  // Automatically save to "Continue Watching" history when media loads
  useEffect(() => {
    if (details && !probing) {
      markWatched(details, type, season, episode);
    }
  }, [details, type, season, episode, probing]);

  if (!details || probing) {
    return (
      <div className="player-page page-enter" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        <div className="loading-spinner" />
        <p style={{ color: 'var(--text-muted)', marginTop: '1rem', fontSize: '0.95rem' }}>Auto-Probing Streaming Servers...</p>
      </div>
    );
  }

  const imdbId = details.imdb_id || details.external_ids?.imdb_id;
  const currentProvider = (selectedServerName && workingProviders.find(p => p.name === selectedServerName)) || workingProviders[0];
  const iframeSrc = currentProvider ? currentProvider.getUrl(type, id, imdbId, season, episode) : '';


  // Calculate next episode for floating button
  let nextEp = null;
  if (type === 'tv' && seasonData?.episodes && progress) {
    const currentEpIndex = seasonData.episodes.findIndex(e => e.episode_number === episode);
    if (currentEpIndex !== -1 && currentEpIndex < seasonData.episodes.length - 1) {
      nextEp = seasonData.episodes[currentEpIndex + 1];
    }
  }

  const handleServerSelect = (serverName) => {
    setSelectedServerName(serverName);
    try {
      localStorage.setItem('preferredServer', serverName);
    } catch(err) {}
  };



  const releaseYear = (details?.release_date || details?.first_air_date)
    ? new Date(details.release_date || details.first_air_date).getFullYear()
    : null;

  const runtimeStr = details?.runtime
    ? `${Math.floor(details.runtime / 60)}h ${details.runtime % 60}m`
    : null;

  const ratingStr = details?.vote_average ? details.vote_average.toFixed(1) : null;
  const genresStr = details?.genres?.slice(0, 2).map(g => g.name).join(' • ');

  const currentEp = seasonData?.episodes?.find(e => e.episode_number === episode);

  // Synopsis metadata
  const castMembers = details?.credits?.cast?.slice(0, 5).map(c => c.name).join(', ');
  const director = details?.credits?.crew?.find(c => c.job === 'Director')?.name;
  const creator = details?.created_by?.map(c => c.name).join(', ');
  const activeOverviewText = type === 'tv'
    ? (synopsisTab === 'episode' ? (currentEp?.overview || details?.overview) : details?.overview)
    : details?.overview;

  return (
    <div className="player-page page-enter">
      {/* 2-Row Player Header: Row 1 Title & Server, Row 2 Badges */}
      <div className="player-header glass-panel">
        {/* ROW 1: Title on Left, Server Dropdown on Right */}
        <div className="player-header-top">
          <h1 className="player-title" title={details.title || details.name}>
            {details.title || details.name}
          </h1>

          {/* Server Dropdown Selector on Right */}
          <div className="server-dropdown-wrapper" ref={dropdownRef}>
            <button 
              className={`server-dropdown-trigger ${serverDropdownOpen ? 'active' : ''}`}
              onClick={() => setServerDropdownOpen(prev => !prev)}
              aria-expanded={serverDropdownOpen}
              aria-haspopup="listbox"
              type="button"
            >
              <div className="server-trigger-content">
                <span className="server-live-dot" />
                <span className="server-active-name">{currentProvider?.name || 'Server 1'}</span>
                {currentProvider?.badge && (
                  <span className={`server-trigger-badge ${currentProvider.adLevel || 'clean'}`}>
                    {currentProvider.badge}
                  </span>
                )}
              </div>
              <div className="server-trigger-badge-wrap">
                <span className="server-online-count">{workingProviders.length} Online</span>
                <ChevronDown size={14} className={`server-chevron ${serverDropdownOpen ? 'open' : ''}`} />
              </div>
            </button>

            {/* Dropdown Menu (Desktop) / Bottom Sheet Modal (Mobile) */}
            {serverDropdownOpen && (
              isMobile ? (
                createPortal(
                  <div className="server-modal-root">
                    <div 
                      className="server-dropdown-backdrop" 
                      onClick={() => setServerDropdownOpen(false)} 
                    />
                    <div className="server-dropdown-menu mobile-sheet glass-panel" role="listbox">
                      <div className="server-sheet-drag-handle" />
                      <div className="server-menu-header">
                        <div className="server-menu-title-group">
                          <Server size={18} className="server-menu-icon" />
                          <span className="server-menu-title">Select Server</span>
                        </div>
                        <div className="server-menu-header-right">
                          <span className="server-verified-chip">{workingProviders.length} Online</span>
                          <button 
                            type="button"
                            className="server-sheet-close"
                            onClick={() => setServerDropdownOpen(false)}
                            aria-label="Close"
                          >
                            <X size={18} />
                          </button>
                        </div>
                      </div>

                      <div className="server-menu-list">
                        {workingProviders.map((p) => {
                          const isCurrent = p.name === currentProvider?.name;
                          return (
                            <button
                              key={p.name}
                              type="button"
                              className={`server-menu-item ${isCurrent ? 'selected' : ''}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleServerSelect(p.name);
                                setServerDropdownOpen(false);
                              }}
                              role="option"
                              aria-selected={isCurrent}
                            >
                              <div className="server-item-left">
                                <span className={`server-status-dot ${isCurrent ? 'active' : ''}`} />
                                <div className="server-info-col">
                                  <div className="server-title-row">
                                    <span className="server-item-name">{p.name}</span>
                                    {p.label && <span className="server-item-provider-label">{p.label}</span>}
                                    {p.badge && (
                                      <span className={`server-ad-badge ${p.adLevel || 'clean'}`}>
                                        {p.badge}
                                      </span>
                                    )}
                                  </div>
                                  {p.tag && (
                                    <span className="server-item-subtext">{p.tag}</span>
                                  )}
                                </div>
                              </div>
                              {isCurrent && (
                                <div className="server-item-active-pill">
                                  <Check size={15} />
                                  <span>Active</span>
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>,
                  document.body
                )
              ) : (
                <>
                  <div 
                    className="server-dropdown-backdrop" 
                    onClick={() => setServerDropdownOpen(false)} 
                  />
                  <div className="server-dropdown-menu glass-panel" role="listbox">
                    <div className="server-menu-header">
                      <div className="server-menu-title-group">
                        <Server size={16} className="server-menu-icon" />
                        <span className="server-menu-title">Select Server</span>
                      </div>
                      <div className="server-menu-header-right">
                        <span className="server-verified-chip">{workingProviders.length} Online</span>
                      </div>
                    </div>

                    <div className="server-menu-list">
                      {workingProviders.map((p) => {
                        const isCurrent = p.name === currentProvider?.name;
                        return (
                          <button
                            key={p.name}
                            type="button"
                            className={`server-menu-item ${isCurrent ? 'selected' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleServerSelect(p.name);
                              setServerDropdownOpen(false);
                            }}
                            role="option"
                            aria-selected={isCurrent}
                          >
                            <div className="server-item-left">
                              <span className={`server-status-dot ${isCurrent ? 'active' : ''}`} />
                              <div className="server-info-col">
                                <div className="server-title-row">
                                  <span className="server-item-name">{p.name}</span>
                                  {p.label && <span className="server-item-provider-label">{p.label}</span>}
                                  {p.badge && (
                                    <span className={`server-ad-badge ${p.adLevel || 'clean'}`}>
                                      {p.badge}
                                    </span>
                                  )}
                                </div>
                                {p.tag && (
                                  <span className="server-item-subtext">{p.tag}</span>
                                )}
                              </div>
                            </div>
                            {isCurrent && (
                              <div className="server-item-active-pill">
                                <Check size={14} />
                                <span>Active</span>
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )
            )}
          </div>
        </div>

        {/* ROW 2: Metadata Badges */}
        <div className="player-meta-badges">
          {type === 'tv' ? (
            <>
              <span className="player-badge tv-ep-badge">S{season} : E{episode}</span>
              {currentEp?.name && (
                <span className="player-ep-title" title={currentEp.name}>
                  {currentEp.name}
                </span>
              )}
              {ratingStr && (
                <span className="player-rating-badge">
                  <Star size={11} fill="#eab308" color="#eab308" />
                  {ratingStr}
                </span>
              )}
            </>
          ) : (
            <>
              {releaseYear && <span className="player-meta-item">{releaseYear}</span>}
              {runtimeStr && (
                <>
                  <span className="meta-sep">•</span>
                  <span className="player-meta-item">{runtimeStr}</span>
                </>
              )}
              {ratingStr && (
                <>
                  <span className="meta-sep">•</span>
                  <span className="player-rating-badge">
                    <Star size={11} fill="#eab308" color="#eab308" />
                    {ratingStr}
                  </span>
                </>
              )}
              {genresStr && (
                <>
                  <span className="meta-sep">•</span>
                  <span className="player-meta-genre">{genresStr}</span>
                </>
              )}
            </>
          )}
        </div>
      </div>

      <div className="video-container glass-panel">
        {workingProviders.length === 0 ? (
          <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#000', color: 'var(--text-muted)' }}>
            <h2>No Streams Available</h2>
            <p style={{ marginTop: '1rem' }}>We scanned {STREAM_PROVIDERS.length} servers, but this media is not available yet.</p>
          </div>
        ) : (
          <iframe 
            key={currentProvider?.name || 'player-stream'}
            src={iframeSrc} 
            allowFullScreen 
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="origin"
            title="Video Player"
          ></iframe>
        )}
      </div>
      
      {/* Synopsis / Overview Panel */}
      <div className="player-synopsis-panel glass-panel">
        <div className="synopsis-header">
          {type === 'tv' ? (
            <div className="synopsis-header-left">
              <div className="synopsis-tabs">
                <button 
                  type="button" 
                  className={`synopsis-tab-btn ${synopsisTab === 'episode' ? 'active' : ''}`}
                  onClick={() => { setSynopsisTab('episode'); setIsOverviewExpanded(false); }}
                >
                  Episode {episode}
                </button>
                {details?.overview && (
                  <button 
                    type="button" 
                    className={`synopsis-tab-btn ${synopsisTab === 'series' ? 'active' : ''}`}
                    onClick={() => { setSynopsisTab('series'); setIsOverviewExpanded(false); }}
                  >
                    About Series
                  </button>
                )}
              </div>
              {synopsisTab === 'episode' && currentEp?.name && (
                <div className="synopsis-ep-title-wrap">
                  <span className="synopsis-ep-num">S{season} E{episode}</span>
                  <span className="synopsis-ep-dot">•</span>
                  <h3 className="synopsis-ep-name">{currentEp.name}</h3>
                </div>
              )}
            </div>
          ) : (
            <div className="synopsis-header-left">
              <span className="synopsis-movie-badge">Synopsis</span>
              {details?.tagline && (
                <p className="synopsis-tagline">"{details.tagline}"</p>
              )}
            </div>
          )}

          <div className="synopsis-header-right">
            {type === 'tv' && synopsisTab === 'episode' ? (
              <div className="synopsis-ep-meta">
                {currentEp?.runtime && <span>{currentEp.runtime}m</span>}
                {currentEp?.air_date && (
                  <span>
                    {new Date(currentEp.air_date).toLocaleDateString(undefined, { 
                      month: 'short', 
                      day: 'numeric', 
                      year: 'numeric' 
                    })}
                  </span>
                )}
              </div>
            ) : (
              details?.release_date && (
                <div className="synopsis-ep-meta">
                  <span>
                    {new Date(details.release_date).toLocaleDateString(undefined, { 
                      month: 'short', 
                      day: 'numeric', 
                      year: 'numeric' 
                    })}
                  </span>
                </div>
              )
            )}
          </div>
        </div>

        <div className="synopsis-body">
          <p className={`synopsis-text ${isOverviewExpanded ? 'expanded' : 'clamped'}`}>
            {activeOverviewText || (type === 'tv' ? "No description available for this episode." : "No overview available for this movie.")}
          </p>
          {activeOverviewText && activeOverviewText.length > 200 && (
            <button 
              className="synopsis-expand-btn"
              onClick={() => setIsOverviewExpanded(prev => !prev)}
              type="button"
            >
              {isOverviewExpanded ? 'Show less' : 'Read more'}
            </button>
          )}
        </div>

        {(castMembers || director || creator || (details?.genres && details.genres.length > 0)) && (
          <div className="synopsis-meta-section">
            {castMembers && (
              <div className="synopsis-meta-row">
                <span className="synopsis-meta-label">Starring:</span>
                <span className="synopsis-meta-value">{castMembers}</span>
              </div>
            )}
            {(director || creator) && (
              <div className="synopsis-meta-row">
                <span className="synopsis-meta-label">{type === 'tv' ? 'Created by:' : 'Directed by:'}</span>
                <span className="synopsis-meta-value">{creator || director}</span>
              </div>
            )}
            {details?.genres && details.genres.length > 0 && (
              <div className="synopsis-meta-row">
                <span className="synopsis-meta-label">Genres:</span>
                <div className="synopsis-genres-wrap">
                  {details.genres.map(g => (
                    <span key={g.id} className="synopsis-genre-tag">{g.name}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {type === 'tv' && (
        <div className="tv-controls glass-panel">
          {/* Up Next Banner */}
          {(() => {
            if (!seasonData?.episodes || !progress) return null;
            let upNextEp = null;
            let currentEpIndex = seasonData.episodes.findIndex(e => e.episode_number === progress.episode);
            
            if (progress.season === season && currentEpIndex !== -1 && currentEpIndex < seasonData.episodes.length - 1) {
              upNextEp = seasonData.episodes[currentEpIndex + 1];
            }

            if (!upNextEp) return null;

            return (
              <div className="up-next-banner">
                <div className="up-next-info">
                  <h4>Up Next</h4>
                  <h3>{upNextEp.episode_number}. {upNextEp.name || `Episode ${upNextEp.episode_number}`}</h3>
                  <p>{upNextEp.overview ? (upNextEp.overview.length > 150 ? upNextEp.overview.substring(0, 150) + '...' : upNextEp.overview) : 'No description available.'}</p>
                </div>
                <div className="up-next-action">
                  <button className="btn" onClick={() => setEpisode(upNextEp.episode_number)}>
                    <Play size={16} fill="currentColor" />
                    Play E{upNextEp.episode_number}
                  </button>
                </div>
              </div>
            );
          })()}

          <div className="tv-controls-header">
            <h3>Episodes</h3>
          </div>
          
          <div className="season-tabs">
            {details.seasons?.filter(s => s.season_number > 0).map(s => (
              <button 
                key={s.season_number} 
                className={`season-tab-btn ${s.season_number === season ? 'active' : ''}`}
                onClick={() => { setSeason(s.season_number); setEpisode(1); }}
              >
                Season {s.season_number}
              </button>
            ))}
          </div>

          {/* Episodes — compact on mobile, cards on desktop */}
          {isMobile ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {seasonData?.episodes?.map(ep => {
                const isWatched = progress?.season > season || (progress?.season === season && progress?.episode >= ep.episode_number);
                return (
                  <div
                    key={ep.episode_number}
                    className={`episode-card-compact ${ep.episode_number === episode ? 'active' : ''}`}
                    onClick={() => setEpisode(ep.episode_number)}
                  >
                    <div className="episode-compact-thumb">
                      {ep.still_path ? (
                        <img src={`https://image.tmdb.org/t/p/w300${ep.still_path}`} alt={ep.name} loading="lazy" />
                      ) : (
                        <div style={{width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#555', fontSize: '0.7rem'}}>
                          No Image
                        </div>
                      )}
                      {isWatched && (
                        <div style={{ position: 'absolute', top: '4px', right: '4px' }}>
                          <CheckCircle2 size={14} color="#10b981" />
                        </div>
                      )}
                    </div>
                    <div className="episode-compact-info">
                      <div className="episode-compact-badge">S{season} E{ep.episode_number}</div>
                      <h4>{ep.name || `Episode ${ep.episode_number}`}</h4>
                      {ep.overview && <p>{ep.overview}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="episodes-grid">
              {seasonData?.episodes?.map(ep => {
                const isWatched = progress?.season > season || (progress?.season === season && progress?.episode >= ep.episode_number);
                return (
                  <div
                    key={ep.episode_number}
                    className={`episode-card ${ep.episode_number === episode ? 'active' : ''}`}
                    onClick={() => setEpisode(ep.episode_number)}
                  >
                    <div className="episode-thumbnail">
                      {ep.still_path ? (
                        <img src={`https://image.tmdb.org/t/p/w500${ep.still_path}`} alt={ep.name} loading="lazy" />
                      ) : (
                        <div style={{width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#1a1a1a', color: '#555'}}>
                          No Image
                        </div>
                      )}
                      <div className="episode-number-badge">S{season} E{ep.episode_number}</div>
                      {isWatched && (
                        <div className="episode-watched-badge">
                          <CheckCircle2 size={12} /> Watched
                        </div>
                      )}
                    </div>
                    <div className="episode-info">
                      <h4 className="episode-title">{ep.episode_number}. {ep.name || `Episode ${ep.episode_number}`}</h4>
                      {ep.overview && <p className="episode-overview">{ep.overview}</p>}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
      
      {details?.similar?.results && details.similar.results.length > 0 && (
        <div className="recommendations-section" style={isMobile ? { padding: '0 1rem' } : {}}>
          <h2>More Like This</h2>
          <div className="recommendations-slider">
            {details.similar.results.map(item => (
              <MovieCard key={item.id} item={item} type={type} />
            ))}
          </div>
        </div>
      )}

      {/* Floating Next Episode button on mobile */}
      {isMobile && type === 'tv' && nextEp && (
        <button 
          className="floating-next-btn"
          onClick={() => setEpisode(nextEp.episode_number)}
        >
          <SkipForward size={16} /> Next Ep
        </button>
      )}
    </div>
  );
};
export default Player;
