export const STREAM_PROVIDERS = [
  // --- TIER 1: ✨ AD-FREE (ZERO POPUPS, CLEANEST STREAMING) ---
  { 
    name: 'Server 1',
    label: 'VidLink',
    badge: '✨ No Ads',
    adLevel: 'clean',
    quality: '1080p HD',
    tag: 'Zero Popups • Smooth HTML5',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidlink.pro/movie/${tmdb}?primaryColor=e50914&autoplay=true&nextbutton=true` 
      : `https://vidlink.pro/tv/${tmdb}/${s}/${e}?primaryColor=e50914&autoplay=true&nextbutton=true` 
  },
  { 
    name: 'Server 2',
    label: 'VidSrc Pro',
    badge: '✨ No Ads',
    adLevel: 'clean',
    quality: '1080p HD',
    tag: 'Direct HTML5 • Fast CDN',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidsrc.su/embed/movie/${tmdb}` 
      : `https://vidsrc.su/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 3',
    label: 'Videasy',
    badge: '✨ No Ads',
    adLevel: 'clean',
    quality: '1080p HD',
    tag: 'Clean Interface • Fast',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://player.videasy.net/movie/${tmdb}` 
      : `https://player.videasy.net/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 4',
    label: 'AnyEmbed',
    badge: '✨ No Ads',
    adLevel: 'clean',
    quality: '1080p HD',
    tag: 'Cast Enabled • Ad-Free',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://anyembed.xyz/movie/${tmdb}` 
      : `https://anyembed.xyz/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 5',
    label: 'VidJoy',
    badge: '✨ No Ads',
    adLevel: 'clean',
    quality: '1080p HD',
    tag: 'Direct Stream • Clean',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidjoy.pro/embed/movie/${tmdb}` 
      : `https://vidjoy.pro/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 6',
    label: 'CineScratch',
    badge: '✨ No Ads',
    adLevel: 'clean',
    quality: '1080p HD',
    tag: 'Ultra-Fast Load',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://cinescratch.com/movie/${tmdb}` 
      : `https://cinescratch.com/tv/${tmdb}/${s}/${e}` 
  },

  // --- TIER 2: 🛡️ LOW ADS (HIGH SPEED, MINIMAL/NO DISRUPTIONS) ---
  { 
    name: 'Server 7',
    label: 'Hexa Stream',
    badge: '🛡️ Low Ads',
    adLevel: 'minimal',
    quality: '1080p HD',
    tag: 'High Bitrate Stream',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://hexa.su/watch/movie/${tmdb}` 
      : `https://hexa.su/watch/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 8',
    label: 'SmashyStream',
    badge: '🛡️ Low Ads',
    adLevel: 'minimal',
    quality: '1080p HD',
    tag: 'Multi-Source Fallback',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://smashystream.top/embed/movie/${tmdb}` 
      : `https://smashystream.top/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 9',
    label: 'VidKing',
    badge: '🛡️ Low Ads',
    adLevel: 'minimal',
    quality: '1080p HD',
    tag: 'Videasy Engine',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://www.vidking.net/embed/movie/${tmdb}?autoPlay=false` 
      : `https://www.vidking.net/embed/tv/${tmdb}/${s}/${e}?autoPlay=false` 
  },
  { 
    name: 'Server 10',
    label: '111Movies',
    badge: '🛡️ Low Ads',
    adLevel: 'minimal',
    quality: '1080p HD',
    tag: 'Fast Cloud Buffer',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://111movies.net/movie/${tmdb}` 
      : `https://111movies.net/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 11',
    label: 'Peachify',
    badge: '🛡️ Low Ads',
    adLevel: 'minimal',
    quality: '1080p HD',
    tag: 'HD CDN Stream',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://peachify.top/embed/movie/${tmdb}` 
      : `https://peachify.top/embed/tv/${tmdb}/${s}/${e}` 
  },

  // --- TIER 3: ⚡ FAST STABLE BACKUPS ---
  { 
    name: 'Server 12',
    label: '2Embed Vnest',
    badge: '⚡ Fast',
    adLevel: 'standard',
    quality: '1080p HD',
    tag: 'Global Streaming CDN',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://streamsrcs.2embed.cc/vnest?tmdb=${tmdb}` 
      : `https://streamsrcs.2embed.cc/xps-tv?tmdb=${tmdb}&s=${s}&e=${e}` 
  },
  { 
    name: 'Server 13',
    label: '2Embed Skin',
    badge: '⚡ Fast',
    adLevel: 'standard',
    quality: '1080p HD',
    tag: 'High Availability Mirror',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://www.2embed.skin/embed/${tmdb}` 
      : `https://www.2embed.skin/embedtv/${tmdb}&s=${s}&e=${e}` 
  },
  { 
    name: 'Server 14',
    label: 'VidFast',
    badge: '⚡ Fast',
    adLevel: 'standard',
    quality: '1080p HD',
    tag: 'High Speed Server',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidfast.pro/movie/${tmdb}?autoPlay=true&theme=e50914&title=false&hideServer=false` 
      : `https://vidfast.pro/tv/${tmdb}/${s}/${e}?autoPlay=true&theme=e50914&nextButton=true&autoNext=true&title=false` 
  },
  { 
    name: 'Server 15',
    label: 'AutoEmbed',
    badge: '⚡ Fast',
    adLevel: 'standard',
    quality: '1080p HD',
    tag: 'Multi-Host Resolver',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://autoembed.co/movie/tmdb/${tmdb}` 
      : `https://autoembed.co/tv/tmdb/${tmdb}-${s}-${e}` 
  },
  { 
    name: 'Server 16',
    label: 'VidSrc PM',
    badge: '⚡ Fast',
    adLevel: 'standard',
    quality: '1080p HD',
    tag: 'Classic Mirror',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidsrc.pm/embed/movie/${tmdb}` 
      : `https://vidsrc.pm/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 17',
    label: 'NontonGo',
    badge: '⚡ Fast',
    adLevel: 'standard',
    quality: '1080p HD',
    tag: 'Open Frame Provider',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://nontongo.win/embed/movie/${tmdb}` 
      : `https://nontongo.win/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 18',
    label: 'AirFlix',
    badge: '⚡ Fast',
    adLevel: 'standard',
    quality: '1080p HD',
    tag: 'Direct AirFlix Stream',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://airflix1.com/embed/movie/${tmdb}` 
      : `https://airflix1.com/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 19',
    label: 'Mov2Day',
    badge: '⚡ Fast',
    adLevel: 'standard',
    quality: '1080p HD',
    tag: 'Cloud Stream Network',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://cdn.mov2day.xyz/embed/movie/${tmdb}` 
      : `https://cdn.mov2day.xyz/embed/tv/${tmdb}/${s}/${e}` 
  }
];
