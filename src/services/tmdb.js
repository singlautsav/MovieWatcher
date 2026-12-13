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
export const getDetails = (type, id, options) =>
  fetchFromTMDB(
    `/${type}/${id}`,
    { append_to_response: 'videos,credits,similar,recommendations,external_ids,watch/providers' },
    options
  );
export const getTitleRecommendations = (type, id, page = 1) => fetchFromTMDB(`/${type}/${id}/recommendations`, { page });
export const getVideos = (type, id) => fetchFromTMDB(`/${type}/${id}/videos`);
export const searchContent = (query, page = 1) => fetchFromTMDB(`/search/multi`, { query, page });
export const getSeasonDetails = (seriesId, seasonNumber, options) =>
  fetchFromTMDB(`/tv/${seriesId}/season/${seasonNumber}`, {}, options);
export const discoverContent = (type, params = {}) => fetchFromTMDB(`/discover/${type}`, params);
export const getGenres = (type) => fetchFromTMDB(`/genre/${type}/list`);

// Network / curated rows
export const getNetflixOriginals = () => fetchFromTMDB('/discover/tv', { with_networks: 213, sort_by: 'popularity.desc' });
export const getAmazonOriginals = () => fetchFromTMDB('/discover/tv', { with_networks: 1024, sort_by: 'popularity.desc' });
export const getTopRated = (type = 'movie') => fetchFromTMDB(`/${type}/top_rated`);
export const getActionMovies = () => fetchFromTMDB('/discover/movie', { with_genres: 28 });
export const getComedyMovies = () => fetchFromTMDB('/discover/movie', { with_genres: 35 });
export const getHorrorMovies = () => fetchFromTMDB('/discover/movie', { with_genres: 27 });
export const getRomanceMovies = () => fetchFromTMDB('/discover/movie', { with_genres: 10749 });
export const getDocumentaries = () => fetchFromTMDB('/discover/movie', { with_genres: 99 });
export const getAnime = () => fetchFromTMDB('/discover/tv', { with_genres: 16, with_original_language: 'ja', sort_by: 'popularity.desc' });
export const getKDramas = () => fetchFromTMDB('/discover/tv', { with_original_language: 'ko', sort_by: 'popularity.desc' });

export const getNetworkContent = (networkId, type = 'tv') =>
  fetchFromTMDB(`/discover/${type}`, {
    with_networks: networkId,
    sort_by: 'popularity.desc',
  });

// Region Specific
export const getBollywoodHits = () => fetchFromTMDB('/discover/movie', { with_original_language: 'hi', sort_by: 'popularity.desc' });
export const getHollywoodBlockbusters = () => fetchFromTMDB('/discover/movie', { with_original_language: 'en', sort_by: 'popularity.desc' });

// More Movie Genres
export const getSciFiMovies = () => fetchFromTMDB('/discover/movie', { with_genres: 878 });
export const getCrimeMovies = () => fetchFromTMDB('/discover/movie', { with_genres: 80 });
export const getFamilyMovies = () => fetchFromTMDB('/discover/movie', { with_genres: 10751 });
export const getAnimationMovies = () => fetchFromTMDB('/discover/movie', { with_genres: 16 });

// More TV Genres
export const getSciFiTV = () => fetchFromTMDB('/discover/tv', { with_genres: 10765 });
export const getRealityTV = () => fetchFromTMDB('/discover/tv', { with_genres: 10764 });
export const getCrimeTV = () => fetchFromTMDB('/discover/tv', { with_genres: 80 });

// Curated Discovery Filters for High Engagement
export const getTopRated8Plus = (type = 'movie', page = 1) =>
  discoverContent(type, {
    'vote_average.gte': 8,
    'vote_count.gte': type === 'tv' ? 150 : 300,
    sort_by: 'vote_average.desc',
    page,
  });

export const getNewReleases = (type = 'movie', page = 1) =>
  discoverContent(type, {
    [type === 'tv' ? 'first_air_date_year' : 'primary_release_year']: new Date().getFullYear(),
    'vote_count.gte': 10,
    sort_by: 'popularity.desc',
    page,
  });

export const getFamilyNight = (type = 'movie', page = 1) =>
  discoverContent(type, {
    with_genres: '10751,16',
    'vote_average.gte': 7.0,
    sort_by: 'popularity.desc',
    page,
  });

export const getHiddenGems = (type = 'movie', page = 1) =>
  discoverContent(type, {
    'vote_average.gte': 7.5,
    'vote_count.gte': type === 'tv' ? 60 : 100,
    'vote_count.lte': 3500,
    sort_by: 'vote_average.desc',
    page,
  });
