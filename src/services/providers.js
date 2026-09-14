export const STREAM_PROVIDERS = [
  // --- TIER 1: ✨ NO ADS ---
  { 
    name: 'Server 1',
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidlink.pro/movie/${tmdb}?primaryColor=e50914&autoplay=true&nextbutton=true` 
      : `https://vidlink.pro/tv/${tmdb}/${s}/${e}?primaryColor=e50914&autoplay=true&nextbutton=true` 
  },
  { 
    name: 'Server 2',
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidsrc.su/embed/movie/${tmdb}` 
      : `https://vidsrc.su/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 3',
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://player.videasy.net/movie/${tmdb}` 
      : `https://player.videasy.net/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 4',
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://anyembed.xyz/movie/${tmdb}` 
      : `https://anyembed.xyz/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 5',
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidjoy.pro/embed/movie/${tmdb}` 
      : `https://vidjoy.pro/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 6',
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://cinescratch.com/movie/${tmdb}` 
      : `https://cinescratch.com/tv/${tmdb}/${s}/${e}` 
  },

  // --- TIER 2: 🛡️ LOW ADS ---
  { 
    name: 'Server 7',
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://hexa.su/watch/movie/${tmdb}` 
      : `https://hexa.su/watch/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 8',
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://smashystream.top/embed/movie/${tmdb}` 
      : `https://smashystream.top/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 9',
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://www.vidking.net/embed/movie/${tmdb}?autoPlay=false` 
      : `https://www.vidking.net/embed/tv/${tmdb}/${s}/${e}?autoPlay=false` 
  },
  { 
    name: 'Server 10',
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://111movies.net/movie/${tmdb}` 
      : `https://111movies.net/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 11',
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://peachify.top/embed/movie/${tmdb}` 
      : `https://peachify.top/embed/tv/${tmdb}/${s}/${e}` 
  },

  // --- TIER 3: ⚡ HAS ADS ---
  { 
    name: 'Server 12',
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://streamsrcs.2embed.cc/vnest?tmdb=${tmdb}` 
      : `https://streamsrcs.2embed.cc/xps-tv?tmdb=${tmdb}&s=${s}&e=${e}` 
  },
  { 
    name: 'Server 13',
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://www.2embed.skin/embed/${tmdb}` 
      : `https://www.2embed.skin/embedtv/${tmdb}&s=${s}&e=${e}` 
  },
  { 
    name: 'Server 14',
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidfast.pro/movie/${tmdb}?autoPlay=true&theme=e50914&title=false&hideServer=false` 
      : `https://vidfast.pro/tv/${tmdb}/${s}/${e}?autoPlay=true&theme=e50914&nextButton=true&autoNext=true&title=false` 
  },
  { 
    name: 'Server 15',
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://autoembed.co/movie/tmdb/${tmdb}` 
      : `https://autoembed.co/tv/tmdb/${tmdb}-${s}-${e}` 
  },
  { 
    name: 'Server 16',
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidsrc.pm/embed/movie/${tmdb}` 
      : `https://vidsrc.pm/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 17',
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://nontongo.win/embed/movie/${tmdb}` 
      : `https://nontongo.win/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 18',
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://airflix1.com/embed/movie/${tmdb}` 
      : `https://airflix1.com/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 19',
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://cdn.mov2day.xyz/embed/movie/${tmdb}` 
      : `https://cdn.mov2day.xyz/embed/tv/${tmdb}/${s}/${e}` 
  }
];
