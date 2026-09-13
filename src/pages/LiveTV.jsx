import { useEffect, useState, useRef } from 'react';
import Hls from 'hls.js';
import { getIndianChannels } from '../services/iptv';

const LiveTV = () => {
  const [channels, setChannels] = useState([]);
  const [filteredChannels, setFilteredChannels] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  
  const [activeChannel, setActiveChannel] = useState(null);
  const [loading, setLoading] = useState(true);
  const videoRef = useRef(null);
  const hlsRef = useRef(null);

  useEffect(() => {
    getIndianChannels().then(data => {
      setChannels(data);
      setFilteredChannels(data);
      
      const uniqueCats = [...new Set(data.map(c => c.category))].filter(Boolean);
      setCategories(['All', ...uniqueCats.sort()]);
      setLoading(false);
    });
    
    return () => {
      if (hlsRef.current) hlsRef.current.destroy();
    };
  }, []);

  useEffect(() => {
    if (selectedCategory === 'All') {
      setFilteredChannels(channels);
    } else {
      setFilteredChannels(channels.filter(c => c.category === selectedCategory));
    }
  }, [selectedCategory, channels]);

  const playChannel = (channel) => {
    setActiveChannel(channel);
    const m3u8Url = channel.url;

    if (!m3u8Url) {
      alert("Stream not available for this channel.");
      return;
    }

    if (videoRef.current) {
      if (Hls.isSupported()) {
        if (hlsRef.current) hlsRef.current.destroy();
        const hls = new Hls();
        hlsRef.current = hls;
        hls.loadSource(m3u8Url);
        hls.attachMedia(videoRef.current);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          videoRef.current.play().catch(e => console.log("Auto-play prevented", e));
        });
      } else if (videoRef.current.canPlayType('application/vnd.apple.mpegurl')) {
        videoRef.current.src = m3u8Url;
        videoRef.current.addEventListener('loadedmetadata', () => {
          videoRef.current.play();
        });
      }
    }
  };

  if (loading) {
    return (
      <div className="livetv-page page-enter" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        <div className="loading-spinner" />
        <p style={{ color: 'var(--text-muted)', marginTop: '1rem' }}>Loading Live TV Channels...</p>
      </div>
    );
  }

  return (
    <div className="livetv-page page-enter">
      <div className="livetv-layout">
        {/* Player */}
        <div className="player-container glass-panel">
          {activeChannel ? (
            <>
              <h2 className="channel-title">{activeChannel.name}</h2>
              <div className="video-wrapper">
                <video ref={videoRef} controls></video>
              </div>
            </>
          ) : (
            <div className="placeholder-text">
              Select a channel to start watching
            </div>
          )}
        </div>

        {/* Channel List */}
        <aside className="channel-list glass-panel">
          <h2 style={{ marginBottom: '0.75rem', fontSize: '1.3rem' }}>Channels</h2>
          
          {/* Category Chips — scrollable horizontal */}
          <div className="category-chips">
            {categories.map(cat => (
              <button
                key={cat}
                className={`category-chip ${selectedCategory === cat ? 'active' : ''}`}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="channel-buttons">
            {filteredChannels.map(c => (
              <button 
                key={c.id || c.name} 
                className={`btn channel-btn ${activeChannel?.name === c.name ? 'active' : ''}`}
                onClick={() => playChannel(c)}
              >
                {c.name}
              </button>
            ))}
            {filteredChannels.length === 0 && <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '1rem' }}>No channels found.</p>}
          </div>
        </aside>
      </div>
    </div>
  );
};
export default LiveTV;
