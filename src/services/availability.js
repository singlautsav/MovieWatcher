import { fetchFromTMDB } from './tmdb';

const AVAILABILITY_CACHE_TTL_MS = 15 * 60 * 1000;
const THEATRICAL_WINDOW_DAYS = 180;
const WATCH_REGION_STORAGE_KEY = 'mw_watch_region';
const OTT_ONLY_STORAGE_KEY = 'mw_ott_only_mode';

const availabilityCache = new Map();

export const WATCH_REGIONS = [
  { code: 'ALL', label: 'All Regions' },
  { code: 'US', label: 'United States' },
  { code: 'IN', label: 'India' },
  { code: 'GB', label: 'United Kingdom' },
  { code: 'CA', label: 'Canada' },
  { code: 'AU', label: 'Australia' },
  { code: 'AE', label: 'UAE' },
];

export const OTT_PLATFORMS = [
  { id: '', label: 'All Platforms' },
  { id: '8', label: 'Netflix' },
  { id: '9|119', label: 'Prime Video' },
  { id: '337|122|2336', label: 'Disney+ / Hotstar' },
  { id: '350|2', label: 'Apple TV+' },
  { id: '1899|384', label: 'Max' },
  { id: '15', label: 'Hulu' },
  { id: '531', label: 'Paramount+' },
  { id: '237', label: 'SonyLIV' },
  { id: '232', label: 'ZEE5' },
];

const PREFERRED_REGION_ORDER = ['US', 'IN', 'GB', 'CA', 'AU', 'AE'];
const UNRELEASED_STATUSES = new Set([
  'Rumored',
  'Planned',
  'In Production',
  'Post Production',
  'Pilot',
]);

export const clearAvailabilityCache = () => {
  availabilityCache.clear();
};

export const getTodayISO = (now = new Date()) => {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const getPastDateISO = (daysAgo, now = new Date()) => {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
  return getTodayISO(d);
};

const parseDateOnly = (dateStr) => {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const [, y, m, d] = match;
  return new Date(Number(y), Number(m) - 1, Number(d));
};

export const isFutureDate = (dateStr, now = new Date()) => {
  const parsed = parseDateOnly(dateStr);
  if (!parsed) return false;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return parsed.getTime() > today.getTime();
};

export const daysSinceDate = (dateStr, now = new Date()) => {
  const parsed = parseDateOnly(dateStr);
  if (!parsed) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.floor((today.getTime() - parsed.getTime()) / 86400000);
};

export const getStoredWatchRegion = () => {
  try {
    const saved = localStorage.getItem(WATCH_REGION_STORAGE_KEY);
    if (saved && WATCH_REGIONS.some((r) => r.code === saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'ALL';
};

export const setStoredWatchRegion = (regionCode) => {
  try {
    if (WATCH_REGIONS.some((r) => r.code === regionCode)) {
      localStorage.setItem(WATCH_REGION_STORAGE_KEY, regionCode);
    }
  } catch {
    // Ignore storage access errors
  }
};

export const getStoredOttOnlyMode = () => {
  try {
    const saved = localStorage.getItem(OTT_ONLY_STORAGE_KEY);
    if (saved === 'false') return false;
    if (saved === 'true') return true;
  } catch {
    // Ignore storage access errors
  }
  return true;
};

export const setStoredOttOnlyMode = (enabled) => {
  try {
    localStorage.setItem(OTT_ONLY_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage access errors
  }
};

const getItemType = (item, fallbackType) => {
  if (item?.media_type === 'tv' || item?.media_type === 'movie') return item.media_type;
  if (fallbackType === 'tv' || fallbackType === 'movie') return fallbackType;
  return item?.first_air_date && !item?.release_date ? 'tv' : 'movie';
};

const dedupeProviders = (list) => {
  const map = new Map();
  for (const p of list) {
    if (p?.provider_id && !map.has(p.provider_id)) {
      map.set(p.provider_id, p);
    }
  }
  return [...map.values()];
};

const extractWatchProviders = (watchProvidersData, region = 'ALL') => {
  const results = watchProvidersData?.results;
  if (!results || typeof results !== 'object') {
    return {
      streaming: [],
      vod: [],
      all: [],
      matchedRegion: null,
      link: null,
    };
  }

  const candidateRegions =
    region && region !== 'ALL'
      ? [region]
      : [
          ...PREFERRED_REGION_ORDER.filter((r) => results[r]),
          ...Object.keys(results).filter((r) => !PREFERRED_REGION_ORDER.includes(r)),
        ];

  const streaming = [];
  const vod = [];
  let matchedRegion = null;
  let link = null;

  for (const code of candidateRegions) {
    const regionEntry = results[code];
    if (!regionEntry || typeof regionEntry !== 'object') continue;

    const regionStreaming = [
      ...(regionEntry.flatrate || []),
      ...(regionEntry.free || []),
      ...(regionEntry.ads || []),
    ];
    const regionVod = [...(regionEntry.rent || []), ...(regionEntry.buy || [])];

    if (regionStreaming.length > 0 || regionVod.length > 0) {
      if (!matchedRegion) {
        matchedRegion = code;
        link = regionEntry.link || null;
      }
      streaming.push(...regionStreaming);
      vod.push(...regionVod);
      if (region && region !== 'ALL') break;
    }
  }

  const uniqueStreaming = dedupeProviders(streaming);
  const uniqueVod = dedupeProviders(vod);
  const all = dedupeProviders([...uniqueStreaming, ...uniqueVod]);

  return {
    streaming: uniqueStreaming,
    vod: uniqueVod,
    all,
    matchedRegion,
    link,
  };
};

const extractMovieReleaseSignals = (releaseDatesData, now = new Date()) => {
  const countries = Array.isArray(releaseDatesData?.results) ? releaseDatesData.results : [];
  let hasPastTheatrical = false;
  let hasPastDigitalOrPhysical = false;
  let earliestPastDigitalDate = null;
  let earliestFutureDigitalDate = null;

  for (const country of countries) {
    const entries = Array.isArray(country?.release_dates) ? country.release_dates : [];
    for (const rel of entries) {
      const type = Number(rel?.type);
      const dateStr = rel?.release_date ? String(rel.release_date).slice(0, 10) : null;
      if (!dateStr) continue;
      const future = isFutureDate(dateStr, now);

      if (type === 1 || type === 2 || type === 3) {
        if (!future) hasPastTheatrical = true;
      } else if (type === 4 || type === 5 || type === 6) {
        if (!future) {
          hasPastDigitalOrPhysical = true;
          if (!earliestPastDigitalDate || dateStr < earliestPastDigitalDate) {
            earliestPastDigitalDate = dateStr;
          }
        } else if (!earliestFutureDigitalDate || dateStr < earliestFutureDigitalDate) {
          earliestFutureDigitalDate = dateStr;
        }
      }
    }
  }

  return {
    hasReleaseDateEntries: countries.length > 0,
    hasPastTheatrical,
    hasPastDigitalOrPhysical,
    earliestPastDigitalDate,
    earliestFutureDigitalDate,
  };
};

/**
 * Analyzes whether a TMDB item or full details object is actually released on OTT/Digital
 * versus upcoming or still in theaters only (no official OTT / real HD print).
 */
export const analyzeAvailability = (
  item,
  fallbackType = 'movie',
  region = 'ALL',
  now = new Date()
) => {
  if (!item || typeof item !== 'object') {
    return {
      status: 'unknown',
      isWatchableOnOTT: true,
      isReleased: true,
      label: 'Available',
      providers: { streaming: [], vod: [], all: [], matchedRegion: null, link: null },
      releaseDate: null,
      digitalDate: null,
      expectedDigitalDate: null,
    };
  }

  const mediaType = getItemType(item, fallbackType);
  const releaseDate = mediaType === 'tv' ? item.first_air_date || null : item.release_date || null;
  const ageDays = daysSinceDate(releaseDate, now);
  const hasFullReleaseDates = Boolean(item.release_dates && Array.isArray(item.release_dates.results));
  const hasWatchProvidersObj = Boolean(
    item['watch/providers'] && typeof item['watch/providers'].results === 'object'
  );
  const providers = extractWatchProviders(item['watch/providers'], region);

  if (item.status && UNRELEASED_STATUSES.has(item.status)) {
    return {
      status: 'upcoming',
      isWatchableOnOTT: false,
      isReleased: false,
      label: 'Coming Soon',
      providers,
      releaseDate,
      digitalDate: null,
      expectedDigitalDate: null,
    };
  }

  if (releaseDate && isFutureDate(releaseDate, now)) {
    return {
      status: 'upcoming',
      isWatchableOnOTT: false,
      isReleased: false,
      label: 'Coming Soon',
      providers,
      releaseDate,
      digitalDate: null,
      expectedDigitalDate: null,
    };
  }

  if (mediaType === 'tv') {
    const hasProviders = providers.all.length > 0;
    return {
      status: hasProviders ? 'ott_available' : 'released',
      isWatchableOnOTT: true,
      isReleased: true,
      label: hasProviders ? 'Available on OTT' : 'Released Series',
      providers,
      releaseDate,
      digitalDate: releaseDate,
      expectedDigitalDate: null,
    };
  }

  // Movie with detailed release_dates and/or watch/providers
  if (hasFullReleaseDates || hasWatchProvidersObj) {
    const relSignals = extractMovieReleaseSignals(item.release_dates, now);
    const hasProviders = providers.all.length > 0;

    // When a specific region is selected, require provider availability in that region
    // unless global digital/physical release exists and region wasn't restricted solely by providers.
    const isOttConfirmed =
      region && region !== 'ALL'
        ? hasProviders || (!hasWatchProvidersObj && relSignals.hasPastDigitalOrPhysical)
        : hasProviders || relSignals.hasPastDigitalOrPhysical;

    if (isOttConfirmed) {
      return {
        status: 'ott_available',
        isWatchableOnOTT: true,
        isReleased: true,
        label:
          providers.streaming.length > 0
            ? 'Streaming on OTT'
            : providers.vod.length > 0
              ? 'Digital Rent / Buy'
              : 'Digital / HD Release',
        providers,
        releaseDate,
        digitalDate: relSignals.earliestPastDigitalDate,
        expectedDigitalDate: null,
      };
    }

    // No OTT providers and no Digital/Physical release yet:
    // If within theatrical window or explicitly has theatrical release dates only -> Theatrical Only!
    if (
      relSignals.hasPastTheatrical ||
      (ageDays !== null && ageDays <= THEATRICAL_WINDOW_DAYS) ||
      relSignals.earliestFutureDigitalDate
    ) {
      return {
        status: 'theatrical_only',
        isWatchableOnOTT: false,
        isReleased: true,
        label: 'In Theaters Only',
        providers,
        releaseDate,
        digitalDate: null,
        expectedDigitalDate: relSignals.earliestFutureDigitalDate,
      };
    }

    // Older catalog movie (> 180 days) where TMDB lacks digital metadata
    if (ageDays !== null && ageDays > THEATRICAL_WINDOW_DAYS) {
      return {
        status: 'catalog_released',
        isWatchableOnOTT: region === 'ALL',
        isReleased: true,
        label: region === 'ALL' ? 'Catalog Release' : 'Not on OTT in Region',
        providers,
        releaseDate,
        digitalDate: null,
        expectedDigitalDate: null,
      };
    }
  }

  // Summary object (without full details yet)
  if (ageDays !== null && ageDays >= 0 && ageDays <= THEATRICAL_WINDOW_DAYS) {
    return {
      status: 'needs_verification',
      isWatchableOnOTT: true, // provisional until verified
      isReleased: true,
      label: 'Checking OTT...',
      providers,
      releaseDate,
      digitalDate: null,
      expectedDigitalDate: null,
    };
  }

  return {
    status: 'released',
    isWatchableOnOTT: true,
    isReleased: true,
    label: 'Released',
    providers,
    releaseDate,
    digitalDate: null,
    expectedDigitalDate: null,
  };
};

/**
 * Fetches & caches movie/TV availability details from TMDB.
 * Fails open when network/mock doesn't return full release_dates/watch/providers metadata.
 */
export const fetchItemAvailability = async (
  item,
  fallbackType = 'movie',
  region = 'ALL',
  options = {}
) => {
  if (!item?.id) return analyzeAvailability(item, fallbackType, region);

  const mediaType = getItemType(item, fallbackType);
  const cacheKey = `${mediaType}:${item.id}:${region}`;
  const cached = availabilityCache.get(cacheKey);
  if (cached && Date.now() - cached.createdAt < AVAILABILITY_CACHE_TTL_MS) {
    return cached.result;
  }

  const quick = analyzeAvailability(item, mediaType, region);
  if (quick.status === 'upcoming') {
    availabilityCache.set(cacheKey, { createdAt: Date.now(), result: quick });
    return quick;
  }

  const append =
    mediaType === 'movie' ? 'release_dates,watch/providers' : 'watch/providers';
  const details = await fetchFromTMDB(
    `/${mediaType}/${item.id}`,
    { append_to_response: append },
    options
  );

  if (
    !details ||
    typeof details !== 'object' ||
    (!('release_dates' in details) && !('watch/providers' in details) && !details.status)
  ) {
    return quick;
  }

  const merged = {
    ...item,
    ...details,
    media_type: mediaType,
  };
  const analyzed = analyzeAvailability(merged, mediaType, region);
  availabilityCache.set(cacheKey, { createdAt: Date.now(), result: analyzed });
  return analyzed;
};

/**
 * Verifies a batch of items with concurrency limits.
 * Only calls TMDB details for recent movies (within 180 days) or when `verifyAll` is true.
 */
export const enrichAndFilterWatchable = async (
  items,
  {
    fallbackType = 'movie',
    region = 'ALL',
    ottOnly = true,
    verifyAll = false,
    concurrency = 6,
    limit = null,
    signal,
  } = {}
) => {
  if (!Array.isArray(items) || items.length === 0) return [];

  const now = new Date();
  const initialEvaluated = [];
  const indicesToVerify = [];

  items.forEach((item) => {
    if (!item || !item.id) return;
    const mediaType = getItemType(item, fallbackType);
    const analysis = analyzeAvailability(item, mediaType, region, now);

    // Drop upcoming immediately when ottOnly is true
    if (ottOnly && analysis.status === 'upcoming') {
      return;
    }

    const idx = initialEvaluated.length;
    initialEvaluated.push({
      item,
      mediaType,
      analysis,
    });

    const shouldVerify =
      mediaType === 'movie' &&
      (analysis.status === 'needs_verification' ||
        (verifyAll && analysis.status !== 'upcoming' && analysis.status !== 'ott_available'));

    if (shouldVerify) {
      indicesToVerify.push(idx);
    }
  });

  // Run bounded concurrency verification
  if (indicesToVerify.length > 0) {
    let cursor = 0;
    const workerCount = Math.min(concurrency, indicesToVerify.length);
    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        while (cursor < indicesToVerify.length) {
          if (signal?.aborted) return;
          const nextPos = cursor++;
          const targetIdx = indicesToVerify[nextPos];
          const entry = initialEvaluated[targetIdx];
          entry.analysis = await fetchItemAvailability(
            entry.item,
            entry.mediaType,
            region,
            { signal }
          );
        }
      })
    );
  }

  const output = [];
  for (const { item, mediaType, analysis } of initialEvaluated) {
    if (ottOnly && !analysis.isWatchableOnOTT) {
      continue;
    }
    const primaryProvider =
      analysis.providers.streaming[0]?.provider_name ||
      analysis.providers.vod[0]?.provider_name ||
      null;

    output.push({
      ...item,
      media_type: item.media_type || mediaType,
      _availabilityStatus: analysis.status,
      _availabilityLabel: analysis.label,
      _ottProviderName: item._ottProviderName || primaryProvider,
      _expectedDigitalDate: analysis.expectedDigitalDate || null,
    });

    if (limit && output.length >= limit) break;
  }

  return output;
};
