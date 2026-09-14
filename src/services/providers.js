export const STREAM_PROVIDERS = [
  { 
    name: 'Server 1', 
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://streamsrcs.2embed.cc/vnest?tmdb=${tmdb}` 
      : `https://streamsrcs.2embed.cc/xps-tv?tmdb=${tmdb}&s=${s}&e=${e}` 
  },
  { 
    name: 'Server 2', 
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidfast.pro/movie/${tmdb}?autoPlay=true&theme=e50914&title=false&hideServer=false` 
      : `https://vidfast.pro/tv/${tmdb}/${s}/${e}?autoPlay=true&theme=e50914&nextButton=true&autoNext=true&title=false` 
  },
  { 
    name: 'Server 3', 
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: true,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidsrc.to/embed/movie/${tmdb}` 
      : `https://vidsrc.to/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 4', 
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: true, 
    isWrapper: true,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidsrc.me/embed/${imdb}/` 
      : `https://vidsrc.me/embed/${imdb}/${s}-${e}/` 
  },
  { 
    name: 'Server 5', 
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: true,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidsrc.pm/embed/movie/${tmdb}` 
      : `https://vidsrc.pm/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 6', 
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: true,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidsrc.cc/v2/embed/movie/${tmdb}` 
      : `https://vidsrc.cc/v2/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 7', 
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: true,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidsrc.icu/embed/movie/${tmdb}` 
      : `https://vidsrc.icu/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 8', 
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: true,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidsrc.rip/embed/movie/${tmdb}` 
      : `https://vidsrc.rip/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 9', 
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidlink.pro/movie/${tmdb}` 
      : `https://vidlink.pro/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 10', 
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://autoembed.co/movie/tmdb/${tmdb}` 
      : `https://autoembed.co/tv/tmdb/${tmdb}-${s}-${e}` 
  },
  { 
    name: 'Server 11', 
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: true,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://embed.su/embed/movie/${tmdb}` 
      : `https://embed.su/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 12', 
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://multiembed.mov/?video_id=${tmdb}&tmdb=1` 
      : `https://multiembed.mov/?video_id=${tmdb}&tmdb=1&s=${s}&e=${e}` 
  },
  { 
    name: 'Server 13', 
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://moviesapi.to/movie/${tmdb}` 
      : `https://moviesapi.to/tv/${tmdb}-${s}-${e}` 
  },
  { 
    name: 'Server 14', 
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://moviesapi.club/movie/${tmdb}` 
      : `https://moviesapi.club/tv/${tmdb}-${s}-${e}` 
  },
  { 
    name: 'Server 15', 
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://player.smashy.stream/movie/${tmdb}` 
      : `https://player.smashy.stream/tv/${tmdb}?s=${s}&e=${e}` 
  },
  { 
    name: 'Server 16', 
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://nontongo.win/embed/movie/${tmdb}` 
      : `https://nontongo.win/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 17', 
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidcore.org/embed/movie/${tmdb}` 
      : `https://vidcore.org/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 18', 
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://databasegdriveplayer.co/player.php?type=movie&tmdb=${tmdb}` 
      : `https://databasegdriveplayer.co/player.php?type=series&tmdb=${tmdb}&season=${s}&episode=${e}` 
  },
  { 
    name: 'Server 19', 
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: true, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://2embed.ru/embed/imdb/movie?id=${imdb}` 
      : `https://2embed.ru/embed/imdb/series?id=${imdb}&season=${s}&episode=${e}` 
  },
  { 
    name: 'Server 20', 
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidsync.xyz/embed/movie/${tmdb}?autoPlay=false&theme=e50914` 
      : `https://vidsync.xyz/embed/tv/${tmdb}/${s}/${e}?autoPlay=false&theme=e50914` 
  },
  { 
    name: 'Server 21', 
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://www.vidking.net/embed/movie/${tmdb}?autoPlay=false` 
      : `https://www.vidking.net/embed/tv/${tmdb}/${s}/${e}?autoPlay=false` 
  },
  { 
    name: 'Server 22', 
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://111movies.net/movie/${tmdb}` 
      : `https://111movies.net/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 23', 
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://airflix1.com/embed/movie/${tmdb}` 
      : `https://airflix1.com/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 24', 
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://hexa.su/watch/movie/${tmdb}` 
      : `https://hexa.su/watch/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 25', 
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://mappletv.uk/watch/movie/${tmdb}` 
      : `https://mappletv.uk/watch/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 26', 
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://peachify.top/embed/movie/${tmdb}` 
      : `https://peachify.top/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 27', 
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://player.videasy.net/movie/${tmdb}` 
      : `https://player.videasy.net/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 28', 
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://player.vidzee.wtf/embed/movie/${tmdb}` 
      : `https://player.vidzee.wtf/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 29', 
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://rivestream.org/embed?type=movie&id=${tmdb}` 
      : `https://rivestream.org/embed?type=tv&id=${tmdb}&season=${s}&episode=${e}` 
  },
  { 
    name: 'Server 30', 
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidlux.xyz/embed/movie/${tmdb}` 
      : `https://vidlux.xyz/embed/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 31', 
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidora.su/movie/${tmdb}` 
      : `https://vidora.su/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 32', 
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://vidrock.ru/movie/${tmdb}` 
      : `https://vidrock.ru/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 33', 
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://www.fmovies.gd/watch/movie/${tmdb}` 
      : `https://www.fmovies.gd/watch/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 34', 
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://cinemaos.tech/player/${tmdb}` 
      : `https://cinemaos.tech/player/tv/${tmdb}/${s}/${e}` 
  },
  { 
    name: 'Server 35', 
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false, 
    isWrapper: false,
    getUrl: (type, tmdb, imdb, s, e) => type === 'movie' 
      ? `https://cdn.mov2day.xyz/embed/movie/${tmdb}` 
      : `https://cdn.mov2day.xyz/embed/tv/${tmdb}/${s}/${e}` 
  }
];
