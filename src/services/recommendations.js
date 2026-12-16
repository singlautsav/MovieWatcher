import {
  buildOttDiscoverParams,
  fetchFromTMDB,
  getTitleRecommendations,
} from './tmdb';
import {
  analyzeAvailability,
  daysSinceDate,
  enrichAndFilterWatchable,
} from './availability';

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

const GENRE_NAMES = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Sci-Fi',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
  10759: 'Action & Adventure',
  10765: 'Sci-Fi & Fantasy',
  10768: 'War & Politics',
  10762: 'Kids',
  10764: 'Reality',
};

const LANGUAGE_LABELS = {
  hi: 'Hindi',
  ko: 'Korean',
  ja: 'Japanese',
  es: 'Spanish',
  fr: 'French',
  ta: 'Tamil',
  te: 'Telugu',
  ml: 'Malayalam',
  de: 'German',
  it: 'Italian',
  zh: 'Chinese',
};

export const MOOD_PROFILES = [
  {
    id: 'tonight',
    label: "🎬 Tonight's Top OTT",
    movieGenres: [],
    tvGenres: [],
    minRating: 7.2,
    sortBy: 'popularity.desc',
  },
  {
    id: 'mind_bending',
    label: '🧠 Mind-Bending',
    movieGenres: [878, 9648, 53],
    tvGenres: [10765, 9648],
    minRating: 7.1,
    sortBy: 'vote_average.desc',
  },
  {
    id: 'adrenaline',
    label: '⚡ High-Octane Action',
    movieGenres: [28, 12, 53],
    tvGenres: [10759, 80],
    minRating: 6.7,
    sortBy: 'popularity.desc',
  },
  {
    id: 'feel_good',
    label: '☀️ Feel-Good & Comedy',
    movieGenres: [35, 10751, 10749],
    tvGenres: [35, 10751],
    minRating: 6.8,
    sortBy: 'popularity.desc',
  },
  {
    id: 'dark_gritty',
    label: '🕵️ Dark Crime & Thriller',
    movieGenres: [80, 53, 18],
    tvGenres: [80, 18, 9648],
    minRating: 7.3,
    sortBy: 'vote_average.desc',
  },
  {
    id: 'hidden_gems',
    label: '💎 Underrated Gems',
    movieGenres: [],
    tvGenres: [],
    minRating: 7.5,
    maxVotes: 3500,
    sortBy: 'vote_average.desc',
  },
];

const getItemType = (item) => {
  if (item?.media_type === 'tv' || item?.media_type === 'movie') return item.media_type;
  return item?.first_air_date && !item?.release_date ? 'tv' : 'movie';
};

const getGenreIds = (item) => {
  if (Array.isArray(item?.genre_ids) && item.genre_ids.length > 0) return item.genre_ids;
  if (Array.isArray(item?.genres)) return item.genres.map((g) => g.id).filter(Boolean);
  return [];
};

const getItemTitle = (item) => item?.title || item?.name || item?.original_name || null;

const getRatingValue = (ratingEntry) => {
  if (typeof ratingEntry === 'number') return ratingEntry;
  if (ratingEntry && typeof ratingEntry === 'object' && typeof ratingEntry.rating === 'number') {
    return ratingEntry.rating;
  }
  return 0;
};

const computeHistoryWeight = (item, now) => {
  const ageMs = item.timestamp ? Math.max(0, now - item.timestamp) : 7 * 86400000;
  const ageDays = ageMs / 86400000;
  const recency = Math.max(0.5, 2.0 * Math.exp(-ageDays / 21));
  const qualityBoost = item.vote_average >= 7.5 ? 1.25 : 1.0;
  const watchedEpCount = Array.isArray(item.watchedEpisodes) ? item.watchedEpisodes.length : 0;
  const engagementBoost =
    watchedEpCount > 1 ? Math.min(1.5, 1 + (watchedEpCount - 1) * 0.1) : 1.0;
  return recency * qualityBoost * engagementBoost;
};

export const MIN_WATCH_PROGRESS_FOR_REC = 0.3;

export const isHistoryItemQualified = (item) => {
  if (!item || !item.id) return false;
  if (typeof item.watchProgress === 'number') {
    return item.watchProgress >= MIN_WATCH_PROGRESS_FOR_REC;
  }
  if (
    typeof item.watchedSeconds === 'number' &&
    typeof item.durationSeconds === 'number' &&
    item.durationSeconds > 0
  ) {
    return item.watchedSeconds / item.durationSeconds >= MIN_WATCH_PROGRESS_FOR_REC;
  }
  if (
    getItemType(item) === 'tv' &&
    Array.isArray(item.watchedEpisodes) &&
    item.watchedEpisodes.length >= 2 &&
    Number(item.totalEpisodes) > 0
  ) {
    return item.watchedEpisodes.length / Number(item.totalEpisodes) >= MIN_WATCH_PROGRESS_FOR_REC;
  }
  return false;
};

const computeFavoriteWeight = (item) => {
  const qualityBoost = item.vote_average >= 7.5 ? 1.15 : 1.0;
  return 4.0 * qualityBoost;
};

const mapGenreToTarget = (genreId, fromType, toType) => {
  if (fromType === toType) return [genreId];
  if (fromType === 'movie' && toType === 'tv') {
    return MOVIE_TO_TV_GENRE[genreId] || [genreId];
  }
  return TV_TO_MOVIE_GENRE[genreId] || [genreId];
};

const extractProfileSignals = (profile, now = Date.now()) => {
  const historyMap =
    profile?.history && typeof profile.history === 'object' && !Array.isArray(profile.history)
      ? profile.history
      : {};
  const historyItems = Object.values(historyMap).filter((item) => item && item.id);
  const watchlistItems = Array.isArray(profile?.watchlist)
    ? profile.watchlist.filter((item) => item && item.id)
    : [];
  const favoriteItems = Array.isArray(profile?.favorites)
    ? profile.favorites.filter((item) => item && item.id)
    : [];
  const dismissedMap =
    profile?.dismissed && typeof profile.dismissed === 'object' && !Array.isArray(profile.dismissed)
      ? profile.dismissed
      : {};
  const dismissedItems = Object.values(dismissedMap).filter((item) => item && item.id);
  const ratingsMap =
    profile?.ratings && typeof profile.ratings === 'object' && !Array.isArray(profile.ratings)
      ? profile.ratings
      : {};

  const watchlistById = new Map(watchlistItems.map((w) => [String(w.id), w]));
  const favoriteById = new Map(favoriteItems.map((f) => [String(f.id), f]));
  const combinedById = new Map();

  const upsert = (
    item,
    deltaWeight,
    { fromRating = 0, isFavorite = false, isDismissed = false } = {}
  ) => {
    const key = String(item.id);
    const existing = combinedById.get(key);
    if (!existing) {
      combinedById.set(key, {
        item: { ...item },
        positiveWeight: Math.max(0, deltaWeight),
        negativeWeight: deltaWeight < 0 ? Math.abs(deltaWeight) : 0,
        userRating: fromRating,
        isFavorite,
        isDismissed,
      });
      return;
    }

    const mergedGenres =
      getGenreIds(existing.item).length > 0 ? getGenreIds(existing.item) : getGenreIds(item);
    existing.item = {
      ...item,
      ...existing.item,
      genre_ids: mergedGenres,
      original_language: existing.item.original_language || item.original_language,
      title: getItemTitle(existing.item) || getItemTitle(item),
    };
    if (deltaWeight >= 0) {
      existing.positiveWeight += deltaWeight;
    } else {
      existing.negativeWeight += Math.abs(deltaWeight);
    }
    if (fromRating > 0) existing.userRating = fromRating;
    if (isFavorite) existing.isFavorite = true;
    if (isDismissed) existing.isDismissed = true;
  };

  for (const item of historyItems) {
    if (isHistoryItemQualified(item)) {
      upsert(item, computeHistoryWeight(item, now));
    }
  }

  for (const item of favoriteItems) {
    upsert(item, computeFavoriteWeight(item), { isFavorite: true });
  }

  for (const item of dismissedItems) {
    upsert(item, -0.8, { isDismissed: true });
  }

  for (const [key, rawRating] of Object.entries(ratingsMap)) {
    const stars = getRatingValue(rawRating);
    if (!stars) continue;

    const fallbackItem = historyMap[key] || favoriteById.get(key) || watchlistById.get(key);
    const ratingItem =
      typeof rawRating === 'object' && rawRating !== null
        ? { ...fallbackItem, ...rawRating, id: rawRating.id ?? fallbackItem?.id ?? Number(key) }
        : fallbackItem;

    if (!ratingItem || !ratingItem.id) continue;

    if (stars >= 5) {
      upsert(ratingItem, 3.2, { fromRating: 5 });
    } else if (stars === 4) {
      upsert(ratingItem, 2.0, { fromRating: 4 });
    } else if (stars === 3) {
      upsert(ratingItem, 0.7, { fromRating: 3 });
    } else if (stars === 2) {
      upsert(ratingItem, -1.4, { fromRating: 2 });
    } else if (stars <= 1) {
      upsert(ratingItem, -2.8, { fromRating: 1 });
    }
  }

  const entries = [...combinedById.values()];
  const existingIds = new Set(
    [
      ...entries.map((e) => e.item.id),
      ...historyItems.map((h) => h.id),
      ...watchlistItems.map((w) => w.id),
      ...dismissedItems.map((d) => d.id),
    ].filter(Boolean)
  );

  return {
    historyItems,
    watchlistItems,
    favoriteItems,
    dismissedItems,
    ratingsMap,
    entries,
    existingIds,
  };
};

const buildTypeProfile = (entries, targetType) => {
  const genreWeights = {};
  const dislikedGenreWeights = {};
  const langWeights = {};
  const seeds = [];
  const negativeSeeds = [];
  let totalLangWeight = 0;
  let lovedCount = 0;

  for (const entry of entries) {
    const { item, positiveWeight, negativeWeight, userRating, isFavorite, isDismissed } = entry;
    const srcType = getItemType(item);
    const isSameType = srcType === targetType;
    const typeMultiplier = isSameType ? 1.0 : 0.45;
    const genres = getGenreIds(item);
    const isDisliked = isDismissed || (userRating > 0 && userRating <= 2);

    if (userRating >= 4 || isFavorite) lovedCount += 1;

    if (isDisliked) {
      const penaltyWeight = Math.max(1.0, negativeWeight) * typeMultiplier;
      for (const gId of genres) {
        const mappedIds = mapGenreToTarget(gId, srcType, targetType);
        for (const mapped of mappedIds) {
          dislikedGenreWeights[mapped] = (dislikedGenreWeights[mapped] || 0) + penaltyWeight;
        }
      }
      if (isSameType && item.id) {
        negativeSeeds.push({ id: item.id, weight: penaltyWeight });
      }
      continue;
    }

    if (positiveWeight <= 0) continue;

    for (const gId of genres) {
      const mappedIds = mapGenreToTarget(gId, srcType, targetType);
      for (const mapped of mappedIds) {
        genreWeights[mapped] = (genreWeights[mapped] || 0) + positiveWeight * typeMultiplier;
      }
    }

    if (item.original_language) {
      langWeights[item.original_language] =
        (langWeights[item.original_language] || 0) + positiveWeight * typeMultiplier;
      totalLangWeight += positiveWeight * typeMultiplier;
    }

    if (isSameType && item.id) {
      seeds.push({
        id: item.id,
        title: getItemTitle(item),
        weight: positiveWeight,
        userRating,
        isFavorite: Boolean(isFavorite),
      });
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

  const maxDislikedWeight = Math.max(1, ...Object.values(dislikedGenreWeights));
  const normalizedDislikedGenres = {};
  for (const [id, w] of Object.entries(dislikedGenreWeights)) {
    // Only treat as a negative genre if user doesn't strongly like it overall
    const positiveShare = normalizedGenres[id] || 0;
    if (positiveShare < 0.45) {
      normalizedDislikedGenres[id] = Math.min(1, w / maxDislikedWeight);
    }
  }

  const topNonEnglishLang = Object.entries(langWeights)
    .filter(([lang]) => lang !== 'en')
    .sort(([, a], [, b]) => b - a)[0];

  const preferredNonEnLang =
    topNonEnglishLang && totalLangWeight > 0 && topNonEnglishLang[1] / totalLangWeight >= 0.25
      ? topNonEnglishLang[0]
      : null;

  const seedMap = new Map();
  for (const s of seeds) {
    const prev = seedMap.get(s.id);
    if (!prev || s.weight > prev.weight || (s.isFavorite && !prev.isFavorite)) {
      seedMap.set(s.id, {
        ...s,
        isFavorite: Boolean(s.isFavorite || prev?.isFavorite),
      });
    }
  }
  const topSeeds = [...seedMap.values()]
    .sort((a, b) => {
      if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
      return b.weight - a.weight;
    })
    .slice(0, 5);

  const topNegativeSeeds = negativeSeeds
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 2);

  return {
    topGenreIds: sortedGenres.slice(0, 3).map((g) => g.id),
    normalizedGenres,
    normalizedDislikedGenres,
    langWeights,
    totalLangWeight,
    preferredNonEnLang,
    topSeeds,
    topNegativeSeeds,
    lovedCount,
  };
};

const getSimilarTitles = (type, id, page = 1) =>
  fetchFromTMDB(`/${type}/${id}/similar`, { page });

const fetchLovedSeedTasteDiscoveries = async (type, lovedSeeds, { ottOnly, region }) => {
  if (!Array.isArray(lovedSeeds) || lovedSeeds.length === 0) return [];

  const detailList = await Promise.all(
    lovedSeeds.slice(0, 2).map((seed) =>
      fetchFromTMDB(`/${type}/${seed.id}`, { append_to_response: 'credits,keywords' }).catch(
        () => null
      )
    )
  );

  const personIds = [];
  const keywordIds = [];

  for (const det of detailList) {
    if (!det || typeof det !== 'object') continue;
    if (type === 'movie') {
      const director = det.credits?.crew?.find((c) => c.job === 'Director' && c.id);
      if (director) personIds.push(director.id);
      const lead = det.credits?.cast?.[0];
      if (lead?.id) personIds.push(lead.id);
    }
    const rawKeywords = det.keywords?.keywords || det.keywords?.results || [];
    for (const kw of rawKeywords.slice(0, 3)) {
      if (kw?.id) keywordIds.push(kw.id);
    }
  }

  const uniquePeople = [...new Set(personIds)].slice(0, 3);
  const uniqueKeywords = [...new Set(keywordIds)].slice(0, 5);
  const discoveryRequests = [];

  if (type === 'movie' && uniquePeople.length > 0) {
    discoveryRequests.push(
      fetchFromTMDB(
        '/discover/movie',
        buildOttDiscoverParams(
          'movie',
          {
            with_people: uniquePeople.join('|'),
            sort_by: 'vote_average.desc',
            'vote_count.gte': 150,
            'vote_average.gte': 6.8,
            page: 1,
          },
          { ottOnly, region }
        )
      ).then((data) => ({
        source: 'people_match',
        results: data?.results || [],
      }))
    );
  }

  if (uniqueKeywords.length > 0) {
    discoveryRequests.push(
      fetchFromTMDB(
        `/discover/${type}`,
        buildOttDiscoverParams(
          type,
          {
            with_keywords: uniqueKeywords.join('|'),
            sort_by: 'popularity.desc',
            'vote_count.gte': type === 'tv' ? 60 : 120,
            'vote_average.gte': 6.6,
            page: 1,
          },
          { ottOnly, region }
        )
      ).then((data) => ({
        source: 'keyword_match',
        results: data?.results || [],
      }))
    );
  }

  if (discoveryRequests.length === 0) return [];
  return Promise.all(discoveryRequests);
};

const formatRecReason = ({ entry, matchedGenres, profile }) => {
  if (entry.bestSeedTitle) {
    return entry.bestSeedRating >= 4
      ? `Because you loved ${entry.bestSeedTitle}`
      : `Because you watched ${entry.bestSeedTitle}`;
  }
  const topGenreId = matchedGenres[0];
  const topGenreName = topGenreId ? GENRE_NAMES[topGenreId] : null;
  if (entry.isHiddenGem && topGenreName) {
    return `Hidden Gem • ${topGenreName}`;
  }
  if (entry.fromLanguageMatch && profile.preferredNonEnLang) {
    const langName = LANGUAGE_LABELS[profile.preferredNonEnLang];
    if (langName) return `${langName} Pick For You`;
  }
  if (topGenreName) {
    return `Top ${topGenreName} Pick`;
  }
  return 'Picked For You';
};

const generateForMediaType = async (
  type,
  entries,
  existingIds,
  { ottOnly = true, region = 'ALL', jitterFactor = 0.15 } = {}
) => {
  const profile = buildTypeProfile(entries, type);
  if (profile.topGenreIds.length === 0 && profile.topSeeds.length === 0) {
    return [];
  }

  const requests = [];

  // 1. Seeded title-level TMDB recommendations (top 4 positive seeds)
  for (const seed of profile.topSeeds) {
    requests.push(
      getTitleRecommendations(type, seed.id, 1).then((data) => ({
        source: 'seed_rec',
        seedWeight: seed.weight,
        seedTitle: seed.title,
        seedRating: seed.userRating || 0,
        results: data?.results || [],
      }))
    );
  }

  // 2. Seeded TMDB /similar for top 2 seeds (captures tonal/thematic matches)
  for (const seed of profile.topSeeds.slice(0, 2)) {
    requests.push(
      getSimilarTitles(type, seed.id, 1).then((data) => ({
        source: 'seed_similar',
        seedWeight: seed.weight * 0.72,
        seedTitle: seed.title,
        seedRating: seed.userRating || 0,
        results: data?.results || [],
      }))
    );
  }

  // 3. Negative seeds (used purely to penalize close matches of 1-2 star titles)
  for (const negSeed of profile.topNegativeSeeds) {
    requests.push(
      getTitleRecommendations(type, negSeed.id, 1).then((data) => ({
        source: 'negative_seed',
        seedWeight: negSeed.weight,
        results: data?.results || [],
      }))
    );
  }

  // 4. OTT-verified genre popularity discovery
  if (profile.topGenreIds.length > 0) {
    requests.push(
      fetchFromTMDB(
        `/discover/${type}`,
        buildOttDiscoverParams(
          type,
          {
            with_genres: profile.topGenreIds.join('|'),
            sort_by: 'popularity.desc',
            'vote_count.gte': type === 'tv' ? 80 : 150,
            'vote_average.gte': 6.2,
            page: 1,
          },
          { ottOnly, region }
        )
      ).then((data) => ({
        source: 'discover_pop',
        results: data?.results || [],
      }))
    );

    // 5. OTT-verified high-rated quality discovery
    requests.push(
      fetchFromTMDB(
        `/discover/${type}`,
        buildOttDiscoverParams(
          type,
          {
            with_genres: profile.topGenreIds.slice(0, 2).join('|'),
            sort_by: 'vote_average.desc',
            'vote_count.gte': type === 'tv' ? 200 : 400,
            'vote_average.gte': 7.2,
            page: 1,
          },
          { ottOnly, region }
        )
      ).then((data) => ({
        source: 'discover_top',
        results: data?.results || [],
      }))
    );

    // 6. OTT-verified hidden gems matching user's favorite genres
    requests.push(
      fetchFromTMDB(
        `/discover/${type}`,
        buildOttDiscoverParams(
          type,
          {
            with_genres: profile.topGenreIds.slice(0, 3).join('|'),
            sort_by: 'vote_average.desc',
            'vote_count.gte': type === 'tv' ? 60 : 120,
            'vote_count.lte': 3500,
            'vote_average.gte': 7.4,
            page: 1,
          },
          { ottOnly, region }
        )
      ).then((data) => ({
        source: 'hidden_gem',
        results: data?.results || [],
      }))
    );
  }

  // 7. Regional / language affinity discovery if user watches non-English content
  if (profile.preferredNonEnLang) {
    requests.push(
      fetchFromTMDB(
        `/discover/${type}`,
        buildOttDiscoverParams(
          type,
          {
            with_original_language: profile.preferredNonEnLang,
            ...(profile.topGenreIds.length > 0
              ? { with_genres: profile.topGenreIds.slice(0, 2).join('|') }
              : {}),
            sort_by: 'popularity.desc',
            'vote_count.gte': 30,
            page: 1,
          },
          { ottOnly, region }
        )
      ).then((data) => ({
        source: 'language',
        results: data?.results || [],
      }))
    );
  }

  const lovedSeeds = profile.topSeeds.filter((s) => s.isFavorite || s.userRating >= 4);
  const [responses, lovedDiscoveryResponses] = await Promise.all([
    Promise.all(requests),
    fetchLovedSeedTasteDiscoveries(type, lovedSeeds, { ottOnly, region }),
  ]);
  const allResponses = [...responses, ...lovedDiscoveryResponses];
  const candidateMap = new Map();
  const negativeMatches = new Map();

  for (const resp of allResponses) {
    const list = Array.isArray(resp?.results) ? resp.results : [];
    list.forEach((item, idx) => {
      if (!item || !item.id || existingIds.has(item.id)) return;
      if (item.adult || (!item.poster_path && !item.backdrop_path)) return;

      if (resp.source === 'negative_seed') {
        const decay = Math.max(0.25, 1 - idx * 0.04);
        negativeMatches.set(
          item.id,
          (negativeMatches.get(item.id) || 0) + resp.seedWeight * decay
        );
        return;
      }

      const isSeedSource = resp.source === 'seed_rec' || resp.source === 'seed_similar';
      if (!isSeedSource && (item.vote_count || 0) < 25) return;

      // Immediately filter out unreleased / future items when ottOnly is true
      if (ottOnly) {
        const quickAvail = analyzeAvailability(item, type, region);
        if (quickAvail.status === 'upcoming') return;
      }

      let entry = candidateMap.get(item.id);
      if (!entry) {
        entry = {
          item: { ...item, media_type: type },
          seedScore: 0,
          seedIds: new Set(),
          bestSeedWeight: 0,
          bestSeedTitle: null,
          bestSeedRating: 0,
          fromLanguageMatch: false,
          isHiddenGem: false,
          fromPeopleMatch: false,
          fromKeywordMatch: false,
        };
        candidateMap.set(item.id, entry);
      }

      if (isSeedSource) {
        const rankDecay = Math.max(0.25, 1 - idx * 0.035);
        const contribution = Math.min(3.0, resp.seedWeight) * rankDecay * 1.35;
        entry.seedScore += contribution;
        if (resp.seedTitle) {
          entry.seedIds.add(resp.seedTitle);
          if (contribution > entry.bestSeedWeight) {
            entry.bestSeedWeight = contribution;
            entry.bestSeedTitle = resp.seedTitle;
            entry.bestSeedRating = resp.seedRating || 0;
          }
        }
      } else if (resp.source === 'language') {
        entry.fromLanguageMatch = true;
      } else if (resp.source === 'hidden_gem') {
        entry.isHiddenGem = true;
      } else if (resp.source === 'people_match') {
        entry.fromPeopleMatch = true;
      } else if (resp.source === 'keyword_match') {
        entry.fromKeywordMatch = true;
      }
    });
  }

  const scored = [];
  const PRIOR_MEAN = 6.9;
  const PRIOR_COUNT = 250;

  for (const entry of candidateMap.values()) {
    const { item, seedScore, seedIds, fromLanguageMatch } = entry;
    const itemGenres = getGenreIds(item);

    // Genre affinity dot product + dislike penalty
    let genreMatch = 0;
    let dislikePenalty = 0;
    const matchedGenres = [];

    if (itemGenres.length > 0) {
      let sum = 0;
      let negSum = 0;
      for (const gId of itemGenres) {
        const pos = profile.normalizedGenres[gId] || 0;
        if (pos > 0) matchedGenres.push(gId);
        sum += pos;
        negSum += profile.normalizedDislikedGenres[gId] || 0;
      }
      genreMatch = Math.min(3.2, (sum / Math.sqrt(itemGenres.length)) * 1.9);
      dislikePenalty = Math.min(2.0, (negSum / Math.sqrt(itemGenres.length)) * 1.5);
      matchedGenres.sort(
        (a, b) => (profile.normalizedGenres[b] || 0) - (profile.normalizedGenres[a] || 0)
      );
    }

    // Seed consensus bonus when multiple watched/loved titles point to the same title
    const consensusBonus = Math.min(1.5, Math.max(0, seedIds.size - 1) * 0.65);

    // Bayesian-smoothed rating score (0..2.2)
    const v = item.vote_count || 0;
    const r = item.vote_average || 0;
    const bayesianRating = (v * r + PRIOR_COUNT * PRIOR_MEAN) / (v + PRIOR_COUNT);
    const qualityScore = Math.max(0, Math.min(2.2, (bayesianRating - 5.5) * 0.8));

    // Language affinity bonus (0..1.1)
    let langScore = 0;
    if (item.original_language && profile.totalLangWeight > 0) {
      const share = (profile.langWeights[item.original_language] || 0) / profile.totalLangWeight;
      langScore = share * 1.0 + (fromLanguageMatch ? 0.25 : 0);
    }

    // Freshness balance for recent watchable OTT releases (last 3 years)
    const relDate = type === 'tv' ? item.first_air_date : item.release_date;
    const ageDays = daysSinceDate(relDate);
    const freshnessScore =
      ageDays !== null && ageDays >= 0 && ageDays <= 1095 ? 0.25 : 0;

    // Popularity balance + light tie-breaker jitter
    const popScore = Math.min(0.55, Math.log10((item.popularity || 1) + 1) / 4);
    const tasteAffinityBonus =
      (entry.fromPeopleMatch ? 0.9 : 0) + (entry.fromKeywordMatch ? 0.75 : 0);
    const negSeedPenalty = Math.min(2.5, (negativeMatches.get(item.id) || 0) * 0.9);
    const jitter = Math.random() * jitterFactor;

    const totalScore =
      Math.min(5.0, seedScore) +
      consensusBonus +
      genreMatch +
      qualityScore +
      langScore +
      freshnessScore +
      popScore +
      tasteAffinityBonus +
      jitter -
      dislikePenalty -
      negSeedPenalty;

    const matchPct = Math.max(72, Math.min(99, Math.round(68 + totalScore * 3.1)));
    const reason = formatRecReason({ entry, matchedGenres, profile });

    scored.push({
      item: {
        ...item,
        _recReason: reason,
        _recMatch: matchPct,
      },
      score: totalScore,
      primaryGenre: itemGenres[0] || 0,
    });
  }

  scored.sort((a, b) => b.score - a.score);

  // Greedy diversity selection: keep top 36 candidates (headroom for OTT filtering)
  const selected = [];
  const overflow = [];
  const primaryGenreCounts = {};
  const targetPoolSize = ottOnly ? 36 : 20;

  for (const candidate of scored) {
    const pg = candidate.primaryGenre;
    const count = primaryGenreCounts[pg] || 0;
    if (pg && count >= 4) {
      overflow.push(candidate.item);
    } else {
      if (pg) primaryGenreCounts[pg] = count + 1;
      selected.push(candidate.item);
    }
    if (selected.length >= targetPoolSize) break;
  }

  while (selected.length < targetPoolSize && overflow.length > 0) {
    selected.push(overflow.shift());
  }

  if (!ottOnly) {
    return selected.slice(0, 20);
  }

  // Verify recent movies (<= 180 days old) actually have OTT / Digital / Physical prints
  return enrichAndFilterWatchable(selected, {
    fallbackType: type,
    region,
    ottOnly: true,
    limit: 20,
  });
};

const getCacheKey = (profile, signals, { ottOnly, region }) => {
  const histKey = signals.historyItems
    .map((h) => `${h.id}:${isHistoryItemQualified(h) ? '1' : '0'}`)
    .sort()
    .join(',');
  const watchKey = signals.watchlistItems
    .map((w) => w.id)
    .sort()
    .join(',');
  const favKey = signals.favoriteItems
    .map((f) => f.id)
    .sort()
    .join(',');
  const dismissedKey = signals.dismissedItems
    .map((d) => d.id)
    .sort()
    .join(',');
  const ratingKey = Object.entries(signals.ratingsMap)
    .map(([id, val]) => `${id}:${getRatingValue(val)}`)
    .sort()
    .join(',');
  return `${profile.id || 'default'}|${region}|${ottOnly ? 'ott' : 'all'}|${histKey}|${watchKey}|${favKey}|${dismissedKey}|${ratingKey}`;
};

export const clearRecommendationCache = () => {
  recommendationCache.clear();
};

export const getUserTasteSummary = (profile) => {
  if (!profile) return { topGenres: [], topLanguage: null, signalCount: 0, favoritesCount: 0 };
  const signals = extractProfileSignals(profile);
  if (signals.entries.length === 0) {
    return { topGenres: [], topLanguage: null, signalCount: 0, favoritesCount: 0 };
  }

  const movieProfile = buildTypeProfile(signals.entries, 'movie');
  const tvProfile = buildTypeProfile(signals.entries, 'tv');
  const topGenreNames = [...new Set([...movieProfile.topGenreIds, ...tvProfile.topGenreIds])]
    .map((id) => GENRE_NAMES[id])
    .filter(Boolean)
    .slice(0, 3);

  const prefLang = movieProfile.preferredNonEnLang || tvProfile.preferredNonEnLang;
  return {
    topGenres: topGenreNames,
    topLanguage: prefLang ? LANGUAGE_LABELS[prefLang] || prefLang.toUpperCase() : null,
    signalCount: signals.entries.length,
    favoritesCount: signals.favoriteItems.length,
    lovedCount: Math.max(movieProfile.lovedCount, tvProfile.lovedCount),
  };
};

export const generateRecommendations = async (
  profile,
  { ottOnly = true, region = 'ALL', forceRefresh = false } = {}
) => {
  if (!profile) return { movies: [], tv: [] };

  const signals = extractProfileSignals(profile);
  if (signals.entries.length === 0) {
    return { movies: [], tv: [] };
  }

  const cacheKey = getCacheKey(profile, signals, { ottOnly, region });
  if (!forceRefresh) {
    const cached = recommendationCache.get(cacheKey);
    if (cached && Date.now() - cached.createdAt < CACHE_TTL_MS) {
      return cached.data;
    }
  }

  const jitterFactor = forceRefresh ? 0.55 : 0.15;
  const [movies, tv] = await Promise.all([
    generateForMediaType('movie', signals.entries, signals.existingIds, {
      ottOnly,
      region,
      jitterFactor,
    }),
    generateForMediaType('tv', signals.entries, signals.existingIds, {
      ottOnly,
      region,
      jitterFactor,
    }),
  ]);

  const result = { movies, tv };
  recommendationCache.set(cacheKey, { createdAt: Date.now(), data: result });
  return result;
};

/**
 * Generates OTT-verified mood picks ("What are you in the mood for?").
 * Works both for cold-start users and personalized users by blending profile preferences.
 */
export const generateMoodRecommendations = async (
  moodId = 'tonight',
  profile = null,
  { mediaType = 'movie', region = 'ALL', ottOnly = true } = {}
) => {
  const mood = MOOD_PROFILES.find((m) => m.id === moodId) || MOOD_PROFILES[0];
  const signals = profile ? extractProfileSignals(profile) : { entries: [], existingIds: new Set() };
  const type = mediaType === 'tv' ? 'tv' : 'movie';
  const genres = type === 'tv' ? mood.tvGenres : mood.movieGenres;

  const params = buildOttDiscoverParams(
    type,
    {
      ...(genres.length > 0 ? { with_genres: genres.join('|') } : {}),
      'vote_average.gte': mood.minRating,
      'vote_count.gte': type === 'tv' ? 80 : 120,
      ...(mood.maxVotes ? { 'vote_count.lte': mood.maxVotes } : {}),
      sort_by: mood.sortBy,
      page: 1,
    },
    { ottOnly, region }
  );

  const data = await fetchFromTMDB(`/discover/${type}`, params);
  const raw = Array.isArray(data?.results) ? data.results : [];
  const filtered = raw
    .filter((item) => item && item.id && !item.adult && (item.poster_path || item.backdrop_path))
    .filter((item) => !signals.existingIds.has(item.id))
    .map((item) => ({
      ...item,
      media_type: type,
      _recReason: mood.label.replace(/^[^\w]+/, '').trim(),
    }));

  if (!ottOnly) return filtered.slice(0, 20);

  return enrichAndFilterWatchable(filtered, {
    fallbackType: type,
    region,
    ottOnly: true,
    limit: 20,
  });
};
