import { fetchFromTMDB, getTitleRecommendations } from './tmdb';

const CACHE_TTL_MS = 10 * 60 * 1000;
const recommendationCache = new Map();

// TMDB genre IDs differ between movies and TV for several popular categories
const MOVIE_TO_TV_GENRE = {
  28: [10759], // Action -> Action & Adventure
  12: [10759], // Adventure -> Action & Adventure
  878: [10765], // Sci-Fi -> Sci-Fi & Fantasy
  14: [10765], // Fantasy -> Sci-Fi & Fantasy
  10752: [10768], // War -> War & Politics
  27: [9648], // Horror -> Mystery
  53: [9648, 80], // Thriller -> Mystery / Crime
  10749: [18], // Romance -> Drama
};

const TV_TO_MOVIE_GENRE = {
  10759: [28, 12], // Action & Adventure -> Action, Adventure
  10765: [878, 14], // Sci-Fi & Fantasy -> Sci-Fi, Fantasy
  10768: [10752], // War & Politics -> War
  10762: [10751], // Kids -> Family
  10764: [99], // Reality -> Documentary
};

const getItemType = (item) => {
  if (item.media_type === 'tv' || item.media_type === 'movie') return item.media_type;
  return item.first_air_date && !item.release_date ? 'tv' : 'movie';
};

const getGenreIds = (item) => {
  if (Array.isArray(item.genre_ids) && item.genre_ids.length > 0) return item.genre_ids;
  if (Array.isArray(item.genres)) return item.genres.map(g => g.id).filter(Boolean);
  return [];
};

const computeHistoryWeight = (item, now) => {
  const ageMs = item.timestamp ? Math.max(0, now - item.timestamp) : 7 * 86400000;
  const ageDays = ageMs / 86400000;
  const recency = Math.max(0.5, 2.0 * Math.exp(-ageDays / 21));
  const qualityBoost = item.vote_average >= 7.5 ? 1.25 : 1.0;
  return recency * qualityBoost;
};

const computeWatchlistWeight = (item) => {
  const qualityBoost = item.vote_average >= 7.5 ? 1.2 : 1.0;
  return 1.65 * qualityBoost;
};

const mapGenreToTarget = (genreId, fromType, toType) => {
  if (fromType === toType) return [genreId];
  if (fromType === 'movie' && toType === 'tv') {
    return MOVIE_TO_TV_GENRE[genreId] || [genreId];
  }
  return TV_TO_MOVIE_GENRE[genreId] || [genreId];
};

const buildTypeProfile = (entries, targetType) => {
  const genreWeights = {};
  const langWeights = {};
  const seeds = [];
  let totalLangWeight = 0;

  for (const { item, weight } of entries) {
    const srcType = getItemType(item);
    const isSameType = srcType === targetType;
    const typeMultiplier = isSameType ? 1.0 : 0.45;
    const genres = getGenreIds(item);

    for (const gId of genres) {
      const mappedIds = mapGenreToTarget(gId, srcType, targetType);
      for (const mapped of mappedIds) {
        genreWeights[mapped] = (genreWeights[mapped] || 0) + weight * typeMultiplier;
      }
    }

    if (item.original_language) {
      langWeights[item.original_language] = (langWeights[item.original_language] || 0) + weight * typeMultiplier;
      totalLangWeight += weight * typeMultiplier;
    }

    if (isSameType && item.id) {
      seeds.push({ id: item.id, weight });
    }
  }

  const sortedGenres = Object.entries(genreWeights)
    .sort(([, a], [, b]) => b - a)
    .map(([id, w]) => ({ id: Number(id), weight: w }));

  const maxGenreWeight = sortedGenres[0]?.weight || 1;
  const normalizedGenres = {};
  for (const { id, weight } of sortedGenres) {
    normalizedGenres[id] = weight / maxGenreWeight;
  }

  const topNonEnglishLang = Object.entries(langWeights)
    .filter(([lang]) => lang !== 'en')
    .sort(([, a], [, b]) => b - a)[0];

  const preferredNonEnLang =
    topNonEnglishLang && totalLangWeight > 0 && topNonEnglishLang[1] / totalLangWeight >= 0.25
      ? topNonEnglishLang[0]
      : null;

  // Deduplicate seeds, keeping highest weight per ID
  const seedMap = new Map();
  for (const s of seeds) {
    const prev = seedMap.get(s.id) || 0;
    if (s.weight > prev) seedMap.set(s.id, s.weight);
  }
  const topSeeds = [...seedMap.entries()]
    .map(([id, weight]) => ({ id, weight }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3);

  return {
    topGenreIds: sortedGenres.slice(0, 3).map(g => g.id),
    normalizedGenres,
    langWeights,
    totalLangWeight,
    preferredNonEnLang,
    topSeeds,
  };
};

const generateForMediaType = async (type, entries, existingIds) => {
  const profile = buildTypeProfile(entries, type);
  if (profile.topGenreIds.length === 0 && profile.topSeeds.length === 0) {
    return [];
  }

  const requests = [];

  // 1. Seeded title-level TMDB recommendations (highest relevance)
  for (const seed of profile.topSeeds) {
    requests.push(
      getTitleRecommendations(type, seed.id, 1).then(data => ({
        source: 'seed',
        seedWeight: seed.weight,
        results: data?.results || [],
      }))
    );
  }

  // 2. OR-combined top genres popularity discovery
  if (profile.topGenreIds.length > 0) {
    requests.push(
      fetchFromTMDB(`/discover/${type}`, {
        with_genres: profile.topGenreIds.join('|'),
        sort_by: 'popularity.desc',
        'vote_count.gte': type === 'tv' ? 80 : 150,
        'vote_average.gte': 6.2,
        page: 1,
      }).then(data => ({
        source: 'discover_pop',
        results: data?.results || [],
      }))
    );

    // 3. Top-2 genres high-rated quality discovery
    requests.push(
      fetchFromTMDB(`/discover/${type}`, {
        with_genres: profile.topGenreIds.slice(0, 2).join('|'),
        sort_by: 'vote_average.desc',
        'vote_count.gte': type === 'tv' ? 200 : 400,
        'vote_average.gte': 7.2,
        page: 1,
      }).then(data => ({
        source: 'discover_top',
        results: data?.results || [],
      }))
    );
  }

  // 4. Regional / language affinity discovery if user watches non-English content
  if (profile.preferredNonEnLang) {
    requests.push(
      fetchFromTMDB(`/discover/${type}`, {
        with_original_language: profile.preferredNonEnLang,
        ...(profile.topGenreIds.length > 0 ? { with_genres: profile.topGenreIds.slice(0, 2).join('|') } : {}),
        sort_by: 'popularity.desc',
        'vote_count.gte': 30,
        page: 1,
      }).then(data => ({
        source: 'language',
        results: data?.results || [],
      }))
    );
  }

  const responses = await Promise.all(requests);
  const candidateMap = new Map();

  for (const resp of responses) {
    resp.results.forEach((item, idx) => {
      if (!item || !item.id || existingIds.has(item.id)) return;
      if (item.adult || (!item.poster_path && !item.backdrop_path)) return;
      if (resp.source !== 'seed' && (item.vote_count || 0) < 25) return;

      let entry = candidateMap.get(item.id);
      if (!entry) {
        entry = {
          item: { ...item, media_type: type },
          seedScore: 0,
          fromLanguageMatch: false,
        };
        candidateMap.set(item.id, entry);
      }

      if (resp.source === 'seed') {
        const rankDecay = Math.max(0.25, 1 - idx * 0.035);
        entry.seedScore += Math.min(2.0, resp.seedWeight) * rankDecay * 1.4;
      } else if (resp.source === 'language') {
        entry.fromLanguageMatch = true;
      }
    });
  }

  // Score every candidate across multiple signals
  const scored = [];
  const PRIOR_MEAN = 6.8;
  const PRIOR_COUNT = 250;

  for (const entry of candidateMap.values()) {
    const { item, seedScore, fromLanguageMatch } = entry;
    const itemGenres = getGenreIds(item);

    // Genre affinity dot product
    let genreMatch = 0;
    if (itemGenres.length > 0) {
      let sum = 0;
      for (const gId of itemGenres) {
        sum += profile.normalizedGenres[gId] || 0;
      }
      genreMatch = Math.min(3.0, (sum / Math.sqrt(itemGenres.length)) * 1.8);
    }

    // Bayesian-smoothed rating score (0..2.0)
    const v = item.vote_count || 0;
    const r = item.vote_average || 0;
    const bayesianRating = (v * r + PRIOR_COUNT * PRIOR_MEAN) / (v + PRIOR_COUNT);
    const qualityScore = Math.max(0, Math.min(2.0, (bayesianRating - 5.5) * 0.75));

    // Language affinity bonus (0..1.0)
    let langScore = 0;
    if (item.original_language && profile.totalLangWeight > 0) {
      const share = (profile.langWeights[item.original_language] || 0) / profile.totalLangWeight;
      langScore = share * 1.0 + (fromLanguageMatch ? 0.25 : 0);
    }

    // Popularity balance + light freshness jitter
    const popScore = Math.min(0.6, Math.log10((item.popularity || 1) + 1) / 4);
    const jitter = Math.random() * 0.35;

    const totalScore =
      Math.min(4.5, seedScore) +
      genreMatch +
      qualityScore +
      langScore +
      popScore +
      jitter;

    scored.push({
      item,
      score: totalScore,
      primaryGenre: itemGenres[0] || 0,
    });
  }

  scored.sort((a, b) => b.score - a.score);

  // Greedy diversity selection: avoid flooding the row with >4 of the exact same primary genre
  const selected = [];
  const overflow = [];
  const primaryGenreCounts = {};

  for (const candidate of scored) {
    const pg = candidate.primaryGenre;
    const count = primaryGenreCounts[pg] || 0;
    if (pg && count >= 4) {
      overflow.push(candidate.item);
    } else {
      if (pg) primaryGenreCounts[pg] = count + 1;
      selected.push(candidate.item);
    }
    if (selected.length >= 20) break;
  }

  while (selected.length < 20 && overflow.length > 0) {
    selected.push(overflow.shift());
  }

  return selected;
};

const getCacheKey = (profile, historyItems, watchlistItems) => {
  const histKey = historyItems
    .map(h => `${h.id}:${h.timestamp || 0}`)
    .sort()
    .join(',');
  const watchKey = watchlistItems
    .map(w => w.id)
    .sort()
    .join(',');
  return `${profile.id || 'default'}|${histKey}|${watchKey}`;
};

export const clearRecommendationCache = () => {
  recommendationCache.clear();
};

export const generateRecommendations = async (profile) => {
  if (!profile) return { movies: [], tv: [] };

  const historyItems =
    profile.history && typeof profile.history === 'object' ? Object.values(profile.history) : [];
  const watchlistItems = Array.isArray(profile.watchlist) ? profile.watchlist : [];

  if (historyItems.length === 0 && watchlistItems.length === 0) {
    return { movies: [], tv: [] };
  }

  const cacheKey = getCacheKey(profile, historyItems, watchlistItems);
  const cached = recommendationCache.get(cacheKey);
  if (cached && Date.now() - cached.createdAt < CACHE_TTL_MS) {
    return cached.data;
  }

  const now = Date.now();
  const entries = [
    ...historyItems.map(item => ({ item, weight: computeHistoryWeight(item, now) })),
    ...watchlistItems.map(item => ({ item, weight: computeWatchlistWeight(item) })),
  ];

  const existingIds = new Set(entries.map(e => e.item.id).filter(Boolean));

  const [movies, tv] = await Promise.all([
    generateForMediaType('movie', entries, existingIds),
    generateForMediaType('tv', entries, existingIds),
  ]);

  const result = { movies, tv };
  recommendationCache.set(cacheKey, { createdAt: Date.now(), data: result });
  return result;
};
