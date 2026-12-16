const BASE_URL = 'https://api.themoviedb.org/3';
const TMDB_CACHE_TTL_MS = 5 * 60 * 1000;
const tmdbCache = new Map();

const getCredentials = () => ({
  apiKey: import.meta.env.VITE_TMDB_API_KEY?.trim() || '',
  readAccessToken: import.meta.env.VITE_TMDB_READ_ACCESS_TOKEN?.trim() || '',
});

export const hasTMDBCredentials = () => {
  const { apiKey, readAccessToken } = getCredentials();
  return Boolean(apiKey || readAccessToken);
};

export const clearTMDBCache = () => {
  tmdbCache.clear();
};

export const fetchTMDBResult = async (endpoint, params = {}, options = {}) => {
  const { apiKey, readAccessToken } = getCredentials();
  if (!apiKey && !readAccessToken) {
    return {
      ok: false,
      data: null,
      error: 'missing_credentials',
      status: null,
    };
  }

  const searchParams = new URLSearchParams();
  if (params && typeof params === 'object') {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) {
        searchParams.set(key, String(value));
      }
    }
  }

  const headers = { accept: 'application/json' };
  if (readAccessToken) {
    headers.Authorization = `Bearer ${readAccessToken}`;
  } else if (apiKey) {
    searchParams.set('api_key', apiKey);
  }

  const query = searchParams.toString();
  const separator = endpoint.includes('?') ? '&' : '?';
  const url = `${BASE_URL}${endpoint}${query ? `${separator}${query}` : ''}`;

  const cached = tmdbCache.get(url);
  if (cached && Date.now() - cached.createdAt < TMDB_CACHE_TTL_MS) {
    return {
      ok: true,
      data: cached.data,
      error: null,
      status: 200,
    };
  }

  try {
    const fetchOptions = { method: 'GET', headers };
    if (options?.signal) {
      fetchOptions.signal = options.signal;
    }

    const response = await fetch(url, fetchOptions);
    if (!response.ok) {
      return {
        ok: false,
        data: null,
        error: 'http_error',
        status: response.status ?? null,
      };
    }

    const data = await response.json();
    tmdbCache.set(url, { createdAt: Date.now(), data });
    return {
      ok: true,
      data,
      error: null,
      status: response.status ?? 200,
    };
  } catch {
    return {
      ok: false,
      data: null,
      error: 'network_error',
      status: null,
    };
  }
};

export const fetchFromTMDB = async (endpoint, params = {}, options = {}) => {
  const result = await fetchTMDBResult(endpoint, params, options);
  return result.ok ? result.data : null;
};

export const getTrending = (type = 'all', time = 'day') => fetchFromTMDB(`/trending/${type}/${time}`);
export const getPopular = (type = 'movie') => fetchFromTMDB(`/${type}/popular`);
export const getDetails = (type, id, options) => {
  const append =
    type === 'movie'
      ? 'videos,credits,similar,recommendations,external_ids,watch/providers,release_dates'
      : 'videos,credits,similar,recommendations,external_ids,watch/providers';
  return fetchFromTMDB(`/${type}/${id}`, { append_to_response: append }, options);
};

const getTodayDateStr = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const buildOttDiscoverParams = (
  type = 'movie',
  extraParams = {},
  { ottOnly = true, region = 'ALL', platformId = '' } = {}
) => {
  const today = getTodayDateStr();
  const params = { ...extraParams };

  if (ottOnly) {
    if (type === 'tv') {
      if (!params['first_air_date.lte']) {
        params['first_air_date.lte'] = today;
      }
    } else {
      if (!params['primary_release_date.lte']) {
        params['primary_release_date.lte'] = today;
      }
      if (!params['release_date.lte']) {
        params['release_date.lte'] = today;
      }
      if (!params.with_release_type && !platformId) {
        params.with_release_type = '4|5';
      }
    }
  }

  if (platformId) {
    params.with_watch_providers = platformId;
    params.watch_region = region && region !== 'ALL' ? region : 'US';
    if (!params.with_watch_monetization_types) {
      params.with_watch_monetization_types = 'flatrate|free|ads|rent|buy';
    }
  } else if (ottOnly && region && region !== 'ALL') {
    params.watch_region = region;
    if (!params.with_watch_monetization_types) {
      params.with_watch_monetization_types = 'flatrate|free|ads|rent|buy';
    }
  }

  return params;
};
export const getTitleRecommendations = (type, id, page = 1) => fetchFromTMDB(`/${type}/${id}/recommendations`, { page });
export const getVideos = (type, id) => fetchFromTMDB(`/${type}/${id}/videos`);
export const searchContent = (query, page = 1) => fetchFromTMDB(`/search/multi`, { query, page });
export const getSeasonDetails = (seriesId, seasonNumber, options) =>
  fetchFromTMDB(`/tv/${seriesId}/season/${seasonNumber}`, {}, options);
export const discoverContent = (type, params = {}) => fetchFromTMDB(`/discover/${type}`, params);
export const getGenres = (type) => fetchFromTMDB(`/genre/${type}/list`);

// Network / curated rows
export const getNetflixOriginals = () => fetchFromTMDB('/discover/tv', buildOttDiscoverParams('tv', { with_networks: 213, sort_by: 'popularity.desc' }));
export const getAmazonOriginals = () => fetchFromTMDB('/discover/tv', buildOttDiscoverParams('tv', { with_networks: 1024, sort_by: 'popularity.desc' }));
export const getTopRated = (type = 'movie') => fetchFromTMDB(`/${type}/top_rated`);
export const getActionMovies = () => fetchFromTMDB('/discover/movie', buildOttDiscoverParams('movie', { with_genres: 28, sort_by: 'popularity.desc' }));
export const getComedyMovies = () => fetchFromTMDB('/discover/movie', buildOttDiscoverParams('movie', { with_genres: 35, sort_by: 'popularity.desc' }));
export const getHorrorMovies = () => fetchFromTMDB('/discover/movie', buildOttDiscoverParams('movie', { with_genres: 27, sort_by: 'popularity.desc' }));
export const getRomanceMovies = () => fetchFromTMDB('/discover/movie', buildOttDiscoverParams('movie', { with_genres: 10749, sort_by: 'popularity.desc' }));
export const getDocumentaries = () => fetchFromTMDB('/discover/movie', buildOttDiscoverParams('movie', { with_genres: 99, sort_by: 'popularity.desc' }));
export const getAnime = () => fetchFromTMDB('/discover/tv', buildOttDiscoverParams('tv', { with_genres: 16, with_original_language: 'ja', sort_by: 'popularity.desc' }));
export const getKDramas = () => fetchFromTMDB('/discover/tv', buildOttDiscoverParams('tv', { with_original_language: 'ko', sort_by: 'popularity.desc' }));

export const getNetworkContent = (networkId, type = 'tv') =>
  fetchFromTMDB(
    `/discover/${type}`,
    buildOttDiscoverParams(type, {
      with_networks: networkId,
      sort_by: 'popularity.desc',
    })
  );

// Region Specific
export const getBollywoodHits = () =>
  fetchFromTMDB('/discover/movie', {
    with_original_language: 'hi',
    'primary_release_date.lte': getTodayDateStr(),
    sort_by: 'popularity.desc',
  });
export const getHollywoodBlockbusters = (region = 'ALL') =>
  fetchFromTMDB(
    '/discover/movie',
    buildOttDiscoverParams(
      'movie',
      { with_original_language: 'en', sort_by: 'popularity.desc' },
      { ottOnly: true, region }
    )
  );

// Fresh Digital / OTT Releases (actually released on Digital/Physical OTT, not cam/theatrical-only)
export const getFreshOTTReleases = (type = 'movie', page = 1, region = 'ALL') => {
  if (type === 'tv') {
    const d = new Date();
    const minDate = new Date(d.getFullYear(), d.getMonth() - 3, d.getDate())
      .toISOString()
      .slice(0, 10);
    return discoverContent(
      'tv',
      buildOttDiscoverParams(
        'tv',
        {
          'first_air_date.gte': minDate,
          'first_air_date.lte': getTodayDateStr(),
          'vote_count.gte': 15,
          sort_by: 'popularity.desc',
          page,
        },
        { ottOnly: true, region }
      )
    );
  }
  return discoverContent(
    'movie',
    buildOttDiscoverParams(
      'movie',
      {
        with_release_type: '4|5',
        'vote_count.gte': 20,
        sort_by: 'primary_release_date.desc',
        page,
      },
      { ottOnly: true, region }
    )
  );
};

// More Movie Genres
export const getSciFiMovies = () => fetchFromTMDB('/discover/movie', buildOttDiscoverParams('movie', { with_genres: 878, sort_by: 'popularity.desc' }));
export const getCrimeMovies = () => fetchFromTMDB('/discover/movie', buildOttDiscoverParams('movie', { with_genres: 80, sort_by: 'popularity.desc' }));
export const getFamilyMovies = () => fetchFromTMDB('/discover/movie', buildOttDiscoverParams('movie', { with_genres: 10751, sort_by: 'popularity.desc' }));
export const getAnimationMovies = () => fetchFromTMDB('/discover/movie', buildOttDiscoverParams('movie', { with_genres: 16, sort_by: 'popularity.desc' }));

// More TV Genres
export const getSciFiTV = () => fetchFromTMDB('/discover/tv', buildOttDiscoverParams('tv', { with_genres: 10765, sort_by: 'popularity.desc' }));
export const getRealityTV = () => fetchFromTMDB('/discover/tv', buildOttDiscoverParams('tv', { with_genres: 10764, sort_by: 'popularity.desc' }));
export const getCrimeTV = () => fetchFromTMDB('/discover/tv', buildOttDiscoverParams('tv', { with_genres: 80, sort_by: 'popularity.desc' }));

// Curated Discovery Filters for High Engagement
export const getTopRated8Plus = (type = 'movie', page = 1) =>
  discoverContent(
    type,
    buildOttDiscoverParams(type, {
      'vote_average.gte': 8,
      'vote_count.gte': type === 'tv' ? 150 : 300,
      sort_by: 'vote_average.desc',
      page,
    })
  );

export const getNewReleases = (type = 'movie', page = 1, region = 'ALL') => {
  const year = new Date().getFullYear();
  return discoverContent(
    type,
    buildOttDiscoverParams(
      type,
      {
        [type === 'tv' ? 'first_air_date_year' : 'primary_release_year']: year,
        'vote_count.gte': type === 'tv' ? 10 : 20,
        sort_by: 'popularity.desc',
        page,
      },
      { ottOnly: true, region }
    )
  );
};

export const getFamilyNight = (type = 'movie', page = 1) =>
  discoverContent(
    type,
    buildOttDiscoverParams(type, {
      with_genres: '10751,16',
      'vote_average.gte': 7.0,
      sort_by: 'popularity.desc',
      page,
    })
  );

export const getHiddenGems = (type = 'movie', page = 1) =>
  discoverContent(
    type,
    buildOttDiscoverParams(type, {
      'vote_average.gte': 7.5,
      'vote_count.gte': type === 'tv' ? 60 : 100,
      'vote_count.lte': 3500,
      sort_by: 'vote_average.desc',
      page,
    })
  );
