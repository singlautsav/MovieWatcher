import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getDetails, getSeasonDetails } from '../services/tmdb';
import { ChevronLeft, Plus, Check, CheckCircle2, Play, SkipForward } from 'lucide-react';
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
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [details, setDetails] = useState(null);
  
  const [providerIndex, setProviderIndex] = useState(0);
  const [season, setSeason] = useState(1);
  const [episode, setEpisode] = useState(1);
  const [seasonData, setSeasonData] = useState(null);
  
  const [workingProviders, setWorkingProviders] = useState([]);
  const [probing, setProbing] = useState(true);

  const { toggleWatchlist, isInWatchlist, markWatched, getWatchedProgress } = useUser();
  const isSaved = isInWatchlist(Number(id));
  const progress = getWatchedProgress(id);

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
                // Keep them sorted by original priority
                const sorted = available.filter(p => newArr.includes(p));
                
                let pref = null;
                try { pref = localStorage.getItem('preferredServer'); } catch(e) {}
                
                if (pref) {
                  const prefIdx = sorted.findIndex(p => p.name === pref);
                  if (prefIdx !== -1) {
                    setProviderIndex(prefIdx);
                  }
                }
                
                return sorted;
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
  const currentProvider = workingProviders[providerIndex] || workingProviders[0];
  const iframeSrc = currentProvider ? currentProvider.getUrl(type, id, imdbId, season, episode) : '';

  const handleNextEpisode = () => {
    if (seasonData && episode < seasonData.episodes.length) {
      setEpisode(e => e + 1);
    } else {
      const nextSeason = details.seasons.find(s => s.season_number === season + 1);
      if (nextSeason) {
        setSeason(season + 1);
        setEpisode(1);
      } else {
        alert("No more episodes!");
      }
    }
  };

  // Calculate next episode for floating button
  let nextEp = null;
  if (type === 'tv' && seasonData?.episodes && progress) {
    const currentEpIndex = seasonData.episodes.findIndex(e => e.episode_number === episode);
    if (currentEpIndex !== -1 && currentEpIndex < seasonData.episodes.length - 1) {
      nextEp = seasonData.episodes[currentEpIndex + 1];
    }
  }

  const handleServerSelect = (idx) => {
    setProviderIndex(idx);
    if (workingProviders[idx]) {
      try {
        localStorage.setItem('preferredServer', workingProviders[idx].name);
      } catch(err) {}
    }
  };

  return (
    <div className="player-page page-enter">
      <div className="player-header">
        <div className="player-title-section">
          <button className="btn back-btn" onClick={() => navigate(-1)}><ChevronLeft size={18} /> Back</button>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <h1>{details.title || details.name}</h1>
            <button 
              className="btn" 
              style={{ 
                padding: '0.35rem 0.8rem', 
                fontSize: '0.85rem',
                background: isSaved ? 'var(--primary)' : 'rgba(255,255,255,0.1)' 
              }} 
              onClick={() => toggleWatchlist({ ...details, media_type: type })}
            >
              {isSaved ? <><Check size={14}/> In My List</> : <><Plus size={14}/> Add to List</>}
            </button>
          </div>
          {type === 'tv' && <h3>Season {season} Episode {episode}</h3>}
        </div>
        
        {/* Server selector — pills on mobile, dropdown on desktop */}
        <div className="server-selector">
          <span>Server:</span>
          {isMobile ? (
            <div className="server-pills">
              {workingProviders.map((p, idx) => (
                <button
                  key={p.name}
                  className={`server-pill ${idx === providerIndex ? 'active' : ''}`}
                  onClick={() => handleServerSelect(idx)}
                >
                  {p.name}
                </button>
              ))}
            </div>
          ) : (
            <select 
              className="custom-select" 
              value={providerIndex} 
              onChange={(e) => handleServerSelect(Number(e.target.value))}
              style={{ minWidth: '200px' }}
            >
              {workingProviders.map((p, idx) => (
                <option key={p.name} value={idx}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="video-container glass-panel">
        {workingProviders.length === 0 ? (
          <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#000', color: 'var(--text-muted)' }}>
            <h2>No Streams Available</h2>
            <p style={{ marginTop: '1rem' }}>We scanned 37 servers, but this media is not available yet.</p>
          </div>
        ) : (
          <iframe 
            src={iframeSrc} 
            allowFullScreen 
            title="Video Player"
          ></iframe>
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
            <button className="btn next-btn" onClick={handleNextEpisode}>Mark Watched & Next ⏭</button>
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
