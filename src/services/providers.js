export const PROBE_CACHE_TTL_MS = 3 * 60 * 1000;

const probeOriginCache = new Map();

export const STREAM_PROVIDERS = [
  // --- TIER 1: ✨ NO ADS / CLEAN & FAST ---
  {
    id: 'vidlink',
    name: 'Server 1',
    tag: 'Fast',
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false,
    isWrapper: false,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://vidlink.pro/movie/${tmdb}?primaryColor=e50914&autoplay=true&nextbutton=true`
      : `https://vidlink.pro/tv/${tmdb}/${s}/${e}?primaryColor=e50914&autoplay=true&nextbutton=true`
  },
  {
    id: 'hexa',
    name: 'Server 2',
    tag: 'HD',
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false,
    isWrapper: false,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://hexa.su/watch/movie/${tmdb}`
      : `https://hexa.su/watch/tv/${tmdb}/${s}/${e}`
  },
  {
    id: 'vidprime',
    name: 'Server 3',
    tag: 'HD',
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false,
    isWrapper: false,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://vidprime.top/movie/${tmdb}`
      : `https://vidprime.top/tv/${tmdb}/${s}/${e}`
  },
  {
    id: 'autoembed-direct',
    name: 'Server 4',
    tag: 'Fast',
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false,
    isWrapper: false,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://player.autoembed.me/embed/movie/${tmdb}`
      : `https://player.autoembed.me/embed/tv/${tmdb}/${s}/${e}`
  },

  // --- TIER 2: 🛡️ LOW ADS & RELIABLE MULTI-SOURCE ---
  {
    id: 'vidmario',
    name: 'Server 5',
    tag: 'HD',
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false,
    isWrapper: false,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://player.vidmario.net/embed/movie/${tmdb}`
      : `https://player.vidmario.net/embed/tv/${tmdb}/${s}/${e}`
  },
  {
    id: 'vidnest',
    name: 'Server 6',
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false,
    isWrapper: false,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://vidnest.pro/movie/${tmdb}`
      : `https://vidnest.pro/tv/${tmdb}/${s}/${e}`
  },
  {
    id: '2embed-streamsrcs',
    name: 'Server 7',
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false,
    isWrapper: false,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://streamsrcs.2embed.cc/vnest?tmdb=${tmdb}`
      : `https://streamsrcs.2embed.cc/xps-tv?tmdb=${tmdb}&s=${s}&e=${e}`
  },
  {
    id: '2embed-cc',
    name: 'Server 8',
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false,
    isWrapper: false,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://www.2embed.cc/embed/${tmdb}`
      : `https://www.2embed.cc/embedtv/${tmdb}&s=${s}&e=${e}`
  },
  {
    id: 'airflix',
    name: 'Server 9',
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false,
    isWrapper: false,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://airflix1.com/embed/movie/${tmdb}`
      : `https://airflix1.com/embed/tv/${tmdb}/${s}/${e}`
  },
  {
    id: 'autoembed-wrapper',
    name: 'Server 10',
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false,
    isWrapper: true,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://autoembed.co/movie/tmdb/${tmdb}`
      : `https://autoembed.co/tv/tmdb/${tmdb}-${s}-${e}`
  },

  // --- TIER 3: ⚡ HAS ADS / MIRROR BACKUPS ---
  {
    id: 'vidsrc-sh',
    name: 'Server 11',
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false,
    isWrapper: false,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://vidsrc.sh/embed/movie/${tmdb}`
      : `https://vidsrc.sh/embed/tv/${tmdb}/${s}/${e}`
  },
  {
    id: 'vidsrc-to',
    name: 'Server 12',
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false,
    isWrapper: true,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://vidsrc.to/embed/movie/${tmdb}`
      : `https://vidsrc.to/embed/tv/${tmdb}/${s}/${e}`
  },
  {
    id: 'nontongo',
    name: 'Server 13',
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false,
    isWrapper: false,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://nontongo.win/embed/movie/${tmdb}`
      : `https://nontongo.win/embed/tv/${tmdb}/${s}/${e}`
  },
  {
    id: 'multiembed',
    name: 'Server 14',
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false,
    isWrapper: false,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://multiembed.mov/?video_id=${tmdb}&tmdb=1`
      : `https://multiembed.mov/?video_id=${tmdb}&tmdb=1&s=${s}&e=${e}`
  },

  // --- TIER 4: 🌐 NETWORK / REGION-DEPENDENT FALLBACKS ---
  {
    id: 'vidfast',
    name: 'Server 15',
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false,
    isWrapper: false,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://vidfast.pro/movie/${tmdb}?autoPlay=true&theme=e50914&title=false&hideServer=false`
      : `https://vidfast.pro/tv/${tmdb}/${s}/${e}?autoPlay=true&theme=e50914&nextButton=true&autoNext=true&title=false`
  },
  {
    id: 'videasy',
    name: 'Server 16',
    badge: '✨ No Ads',
    adLevel: 'clean',
    reqImdb: false,
    isWrapper: false,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://player.videasy.net/movie/${tmdb}`
      : `https://player.videasy.net/tv/${tmdb}/${s}/${e}`
  },
  {
    id: 'vidsrc-cc',
    name: 'Server 17',
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false,
    isWrapper: true,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://vidsrc.cc/v2/embed/movie/${tmdb}`
      : `https://vidsrc.cc/v2/embed/tv/${tmdb}/${s}/${e}`
  },
  {
    id: 'mappletv',
    name: 'Server 18',
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false,
    isWrapper: false,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://mappletv.uk/watch/movie/${tmdb}`
      : `https://mappletv.uk/watch/tv/${tmdb}/${s}/${e}`
  },
  {
    id: 'vidzee',
    name: 'Server 19',
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false,
    isWrapper: false,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://player.vidzee.wtf/embed/movie/${tmdb}`
      : `https://player.vidzee.wtf/embed/tv/${tmdb}/${s}/${e}`
  },
  {
    id: 'vidora',
    name: 'Server 20',
    badge: '🛡️ Low Ads',
    adLevel: 'low',
    reqImdb: false,
    isWrapper: false,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://vidora.su/movie/${tmdb}`
      : `https://vidora.su/tv/${tmdb}/${s}/${e}`
  },
  {
    id: 'cinemaos',
    name: 'Server 21',
    badge: '⚡ Has Ads',
    adLevel: 'ads',
    reqImdb: false,
    isWrapper: false,
    getUrl: (type, tmdb, _imdb, s, e) => type === 'movie'
      ? `https://cinemaos.tech/player/${tmdb}`
      : `https://cinemaos.tech/player/tv/${tmdb}/${s}/${e}`
  }
];

export const getAvailableProviders = (imdbId) =>
  STREAM_PROVIDERS.filter((provider) => !provider.reqImdb || Boolean(imdbId));

export const clearProviderProbeCache = () => {
  probeOriginCache.clear();
};

const getNow = () =>
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();

export const probeProviderClientSide = async (url, { timeoutMs = 3500, signal } = {}) => {
  if (signal?.aborted) {
    return { ok: false, ms: 0, reason: 'aborted' };
  }

  let origin;
  try {
    origin = new URL(url).origin;
  } catch {
    return { ok: false, ms: 0, reason: 'unreachable' };
  }

  const cached = probeOriginCache.get(origin);
  if (cached && Date.now() - cached.createdAt < PROBE_CACHE_TTL_MS) {
    return { ...cached.result, cached: true };
  }

  const timeoutController = new AbortController();
  let timedOut = false;
  let abortedExternally = false;

  const timer = setTimeout(() => {
    timedOut = true;
    timeoutController.abort();
  }, timeoutMs);

  const onExternalAbort = () => {
    abortedExternally = true;
    timeoutController.abort();
  };

  if (signal) {
    signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const start = getNow();

  try {
    await fetch(url, {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      signal: timeoutController.signal,
    });
    const ms = Math.max(0, Math.round(getNow() - start));
    const result = { ok: true, ms };
    probeOriginCache.set(origin, { createdAt: Date.now(), result });
    return result;
  } catch {
    const ms = Math.max(0, Math.round(getNow() - start));
    if (abortedExternally || signal?.aborted) {
      return { ok: false, ms, reason: 'aborted' };
    }
    const reason = timedOut ? 'timeout' : 'unreachable';
    const result = { ok: false, ms, reason };
    probeOriginCache.set(origin, { createdAt: Date.now(), result });
    return result;
  } finally {
    clearTimeout(timer);
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }
};

export const probeAllProvidersClientSide = async ({
  type,
  id,
  imdbId,
  season,
  episode,
  onResult,
  signal,
  timeoutMs = 3500,
} = {}) => {
  const candidates = getAvailableProviders(imdbId);
  const statuses = {};

  await Promise.all(
    candidates.map(async (provider) => {
      if (signal?.aborted) return;
      const targetUrl = provider.getUrl(type, id, imdbId, season, episode);
      const result = await probeProviderClientSide(targetUrl, { timeoutMs, signal });
      if (signal?.aborted || result.reason === 'aborted') return;
      statuses[provider.name] = result;
      if (typeof onResult === 'function') {
        onResult(provider, result);
      }
    })
  );

  return statuses;
};
