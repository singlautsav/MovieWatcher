import { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { getDetails, getSeasonDetails } from '../services/tmdb';
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  Star,
  Server,
  X,
  CheckCircle2,
  Play,
  SkipForward,
  Film,
  Tv,
  Maximize2,
  Minimize2,
  Share2,
  RefreshCw,
  Plus,
  AlertCircle,
  RotateCcw,
  Home,
  Heart,
  ListVideo,
} from 'lucide-react';
import { useUser } from '../context/userContext';
import MovieCard from '../components/MovieCard';
import TrailerModal from '../components/TrailerModal';
import ShareModal from '../components/ShareModal';
import {
  STREAM_PROVIDERS,
  getAvailableProviders,
  probeAllProvidersClientSide,
} from '../services/providers';
import {
  analyzeAvailability,
  isFutureDate,
} from '../services/availability';
import {
  exitAppFullscreen,
  getFullscreenElement,
  requestAppFullscreen,
} from '../utils/fullscreen';

const parsePositiveInt = (value) => {
  if (value == null || value === '') return null;
  const num = Number(value);
  return Number.isInteger(num) && num >= 1 ? num : null;
};

const formatLocalDate = (dateStr) => {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return dateStr;
  const [, y, m, d] = match;
  const localDate = new Date(Number(y), Number(m) - 1, Number(d));
  return localDate.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const useIsMobile = () => {
  const [isMobile, setIsMobile] = useState(
    typeof window !== 'undefined' ? window.innerWidth <= 600 : false
  );
  useEffect(() => {
    let timeoutId = null;
    const handler = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        setIsMobile(window.innerWidth <= 600);
      }, 100);
    };
    window.addEventListener('resize', handler);
    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener('resize', handler);
    };
  }, []);
  return isMobile;
};

const Player = () => {
  const { type, id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const mediaType = type === 'tv' ? 'tv' : 'movie';
  const mediaKey = `${mediaType}:${id}`;
  const [searchParams, setSearchParams] = useSearchParams();
  const isMobile = useIsMobile();
  const startFullscreenRequested = Boolean(location.state?.startFullscreen);

  const {
    markWatched,
    updateWatchProgress,
    getWatchedProgress,
    toggleWatchlist,
    isInWatchlist,
    toggleFavorite,
    isFavorite,
    rateTitle,
    getTitleRating,
    watchRegion,
  } = useUser();

  const [details, setDetails] = useState(null);
  const [detailsError, setDetailsError] = useState(false);
  const [detailsRetryCount, setDetailsRetryCount] = useState(0);

  const [season, setSeason] = useState(1);
  const [episode, setEpisode] = useState(1);
  const [resolvedMediaKey, setResolvedMediaKey] = useState(null);

  const [seasonData, setSeasonData] = useState(null);
  const [seasonLoading, setSeasonLoading] = useState(false);
  const [seasonError, setSeasonError] = useState(false);
  const [seasonRetryCount, setSeasonRetryCount] = useState(0);

  const [selectedServerName, setSelectedServerName] = useState(() => {
    try {
      return localStorage.getItem('preferredServer') || '';
    } catch {
      return '';
    }
  });
  const [serverAdFilter, setServerAdFilter] = useState('all'); // 'all' | 'clean' | 'low'
  const [serverStatuses, setServerStatuses] = useState({});
  const [probing, setProbing] = useState(false);
  const manualServerPickRef = useRef(false);
  const autoFailoverEpisodeRef = useRef('');

  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [showSlowHelper, setShowSlowHelper] = useState(false);

  const [serverDropdownOpen, setServerDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);
  const [isOverviewExpanded, setIsOverviewExpanded] = useState(false);
  const [synopsisTab, setSynopsisTab] = useState('episode');

  // Cinema Player features: Trailer, Theater mode, Fullscreen mode, Sticky Mini-player, Share modal
  const [trailerModalOpen, setTrailerModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [theaterMode, setTheaterMode] = useState(false);
  const [isImmersive, setIsImmersive] = useState(startFullscreenRequested);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(() =>
    Boolean(getFullscreenElement())
  );
  const [hudVisible, setHudVisible] = useState(true);
  const [episodeDrawerOpen, setEpisodeDrawerOpen] = useState(false);
  const [drawerSeason, setDrawerSeason] = useState(1);
  const [drawerSeasonData, setDrawerSeasonData] = useState(null);
  const [drawerSeasonLoading, setDrawerSeasonLoading] = useState(false);
  const hudTimerRef = useRef(null);
  const wasNativeFullscreenRef = useRef(Boolean(getFullscreenElement()));
  const [isMiniPlayer, setIsMiniPlayer] = useState(false);
  const [miniDismissed, setMiniDismissed] = useState(false);
  const videoContainerRef = useRef(null);
  const isMiniPlayerRef = useRef(false);
  const miniDismissedRef = useRef(false);
  const isImmersiveRef = useRef(isImmersive);
  isImmersiveRef.current = isImmersive;
  const theaterModeRef = useRef(theaterMode);
  theaterModeRef.current = theaterMode;

  const searchParamsRef = useRef(searchParams);
  searchParamsRef.current = searchParams;
  const locationRef = useRef(location);
  locationRef.current = location;
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const locationStateRef = useRef(location.state);
  locationStateRef.current = location.state;
  const startFullscreenRef = useRef(startFullscreenRequested);
  startFullscreenRef.current = startFullscreenRequested;
  const setSearchParamsRef = useRef(setSearchParams);
  setSearchParamsRef.current = setSearchParams;
  const getWatchedProgressRef = useRef(getWatchedProgress);
  getWatchedProgressRef.current = getWatchedProgress;
  const seasonRef = useRef(season);
  seasonRef.current = season;
  const episodeRef = useRef(episode);
  episodeRef.current = episode;
  const activeMediaKeyRef = useRef(mediaKey);
  activeMediaKeyRef.current = mediaKey;
  const prevEpisodeAbortRef = useRef(null);

  const progress = getWatchedProgress(id);

  useEffect(() => {
    isMiniPlayerRef.current = isMiniPlayer;
  }, [isMiniPlayer]);

  useEffect(() => {
    miniDismissedRef.current = miniDismissed;
  }, [miniDismissed]);

  const syncTvQueryParams = useCallback(
    (nextSeason, nextEpisode) => {
      if (mediaType !== 'tv') return;
      const current = searchParamsRef.current;
      if (
        current.get('s') === String(nextSeason) &&
        current.get('e') === String(nextEpisode)
      ) {
        return;
      }
      const updated = new URLSearchParams(current);
      updated.set('s', String(nextSeason));
      updated.set('e', String(nextEpisode));
      setSearchParamsRef.current(updated, { replace: true, state: locationStateRef.current });
    },
    [mediaType]
  );

  const syncTvQueryParamsRef = useRef(syncTvQueryParams);
  syncTvQueryParamsRef.current = syncTvQueryParams;

  const selectTvPosition = useCallback(
    (nextSeason, nextEpisode) => {
      if (prevEpisodeAbortRef.current) {
        prevEpisodeAbortRef.current.abort();
        prevEpisodeAbortRef.current = null;
      }
      seasonRef.current = nextSeason;
      episodeRef.current = nextEpisode;
      setSeason(nextSeason);
      setEpisode(nextEpisode);
      syncTvQueryParams(nextSeason, nextEpisode);
    },
    [syncTvQueryParams]
  );

  // High-performance, hysteresis-protected Sticky Mini-Player scroll handler
  useEffect(() => {
    let ticking = false;

    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          if (isImmersiveRef.current || theaterModeRef.current) {
            ticking = false;
            return;
          }
          const scrollY = window.scrollY || window.pageYOffset;
          if (scrollY > 480) {
            if (!isMiniPlayerRef.current && !miniDismissedRef.current) {
              isMiniPlayerRef.current = true;
              setIsMiniPlayer(true);
            }
          } else if (scrollY < 220) {
            if (isMiniPlayerRef.current) {
              isMiniPlayerRef.current = false;
              setIsMiniPlayer(false);
            }
            if (miniDismissedRef.current) {
              miniDismissedRef.current = false;
              setMiniDismissed(false);
            }
          }
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToPlayer = () => {
    setIsMiniPlayer(false);
    isMiniPlayerRef.current = false;
    videoContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  useEffect(() => {
    setIsOverviewExpanded(false);
    setSynopsisTab('episode');
  }, [mediaType, id, season, episode]);

  // Close server dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        event.target.closest &&
        (event.target.closest('.server-dropdown-menu') ||
          event.target.closest('.server-modal-root') ||
          event.target.closest('.server-dropdown-trigger'))
      ) {
        return;
      }
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setServerDropdownOpen(false);
      }
    };
    if (serverDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [serverDropdownOpen]);

  // Prevent background scroll when mobile bottom sheet or immersive fullscreen player is open
  useEffect(() => {
    if ((serverDropdownOpen && isMobile) || isImmersive) {
      document.body.style.overflow = 'hidden';
    } else if (!trailerModalOpen && !shareModalOpen) {
      document.body.style.overflow = '';
    }
    return () => {
      if (!trailerModalOpen && !shareModalOpen) {
        document.body.style.overflow = '';
      }
    };
  }, [serverDropdownOpen, isMobile, trailerModalOpen, shareModalOpen, isImmersive]);

  const clearStartFullscreenState = useCallback(() => {
    const currentLocation = locationRef.current;
    if (!currentLocation?.state?.startFullscreen) return;
    const nextState = { ...currentLocation.state, startFullscreen: false };
    locationRef.current = { ...currentLocation, state: nextState };
    locationStateRef.current = nextState;
    startFullscreenRef.current = false;
    navigateRef.current(`${currentLocation.pathname}${currentLocation.search}`, {
      replace: true,
      state: nextState,
    });
  }, []);

  const enterFullscreenPlayer = useCallback(() => {
    isMiniPlayerRef.current = false;
    setIsMiniPlayer(false);
    setTheaterMode(false);
    setServerDropdownOpen(false);
    setIsImmersive(true);
    setHudVisible(true);
    requestAppFullscreen();
  }, []);

  const exitFullscreenPlayer = useCallback(() => {
    setEpisodeDrawerOpen(false);
    setIsImmersive(false);
    clearStartFullscreenState();
    exitAppFullscreen();
  }, [clearStartFullscreenState]);

  const toggleTheaterMode = useCallback(() => {
    if (isImmersiveRef.current) return;
    isMiniPlayerRef.current = false;
    setIsMiniPlayer(false);
    setTheaterMode((prev) => !prev);
  }, []);

  const revealHudTemporarily = useCallback(() => {
    setHudVisible(true);
    if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
    hudTimerRef.current = setTimeout(() => {
      setHudVisible(false);
    }, 3200);
  }, []);

  useEffect(() => {
    if (!isImmersive) {
      if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
      setHudVisible(true);
      setEpisodeDrawerOpen(false);
      return undefined;
    }
    revealHudTemporarily();
    return () => {
      if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
    };
  }, [isImmersive, revealHudTemporarily]);

  // Sync native browser Fullscreen API state with immersive cinema overlay (Chrome + Safari)
  useEffect(() => {
    const syncNativeState = () => {
      const active = Boolean(getFullscreenElement());
      setIsNativeFullscreen(active);
      if (active) {
        wasNativeFullscreenRef.current = true;
      } else if (wasNativeFullscreenRef.current) {
        wasNativeFullscreenRef.current = false;
        setIsImmersive(false);
        clearStartFullscreenState();
      }
    };
    syncNativeState();
    document.addEventListener('fullscreenchange', syncNativeState);
    document.addEventListener('webkitfullscreenchange', syncNativeState);
    return () => {
      document.removeEventListener('fullscreenchange', syncNativeState);
      document.removeEventListener('webkitfullscreenchange', syncNativeState);
      exitAppFullscreen();
    };
  }, [clearStartFullscreenState]);

  // Reset overlay, scroll, mini-player, theater, and initial immersive state only when navigating to a different title
  useEffect(() => {
    isMiniPlayerRef.current = false;
    miniDismissedRef.current = false;
    setIsMiniPlayer(false);
    setMiniDismissed(false);
    setTheaterMode(false);
    setServerDropdownOpen(false);
    setTrailerModalOpen(false);
    setShareModalOpen(false);
    setIsImmersive(startFullscreenRef.current);

    if (typeof window !== 'undefined' && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    if (!startFullscreenRef.current && getFullscreenElement()) {
      exitAppFullscreen();
    }

    return () => {
      if (prevEpisodeAbortRef.current) {
        prevEpisodeAbortRef.current.abort();
        prevEpisodeAbortRef.current = null;
      }
    };
  }, [mediaKey]);

  // Cross-title state isolation, synchronous TV episode resolution & details fetch
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    manualServerPickRef.current = false;
    autoFailoverEpisodeRef.current = '';
    setEpisodeDrawerOpen(false);
    setDrawerSeasonData(null);
    setDetails(null);
    setDetailsError(false);
    setSeasonData(null);
    setSeasonError(false);
    setServerStatuses({});
    setProbing(false);
    setIframeLoaded(false);
    setShowSlowHelper(false);

    if (mediaType === 'tv') {
      const currentParams = searchParamsRef.current;
      const urlSeason = parsePositiveInt(currentParams.get('s'));
      const urlEpisode = parsePositiveInt(currentParams.get('e'));
      const savedProgress = getWatchedProgressRef.current(id);
      const savedSeason = parsePositiveInt(savedProgress?.season);
      const savedEpisode = parsePositiveInt(savedProgress?.episode);

      const initialSeason = urlSeason || savedSeason || 1;
      let initialEpisode = 1;
      if (urlEpisode) {
        initialEpisode = urlEpisode;
      } else if (!urlSeason && savedEpisode) {
        initialEpisode = savedEpisode;
      } else if (urlSeason && savedSeason === urlSeason && savedEpisode) {
        initialEpisode = savedEpisode;
      }

      seasonRef.current = initialSeason;
      episodeRef.current = initialEpisode;
      setSeason(initialSeason);
      setEpisode(initialEpisode);
      setResolvedMediaKey(mediaKey);
      syncTvQueryParamsRef.current(initialSeason, initialEpisode);
    } else {
      seasonRef.current = 1;
      episodeRef.current = 1;
      setSeason(1);
      setEpisode(1);
      setResolvedMediaKey(mediaKey);
    }

    getDetails(mediaType, id, { signal: controller.signal })
      .then((data) => {
        if (cancelled || controller.signal.aborted) return;
        if (!data) {
          setDetails(null);
          setDetailsError(true);
          return;
        }
        setDetails(data);
        setDetailsError(false);
      })
      .catch(() => {
        if (cancelled || controller.signal.aborted) return;
        setDetails(null);
        setDetailsError(true);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [mediaType, id, mediaKey, detailsRetryCount]);

  // Sync external URL query param changes (e.g. browser Back/Forward) on the same TV series
  useEffect(() => {
    if (mediaType !== 'tv' || resolvedMediaKey !== mediaKey) return;
    const urlS = parsePositiveInt(searchParams.get('s'));
    const urlE = parsePositiveInt(searchParams.get('e'));
    let changed = false;
    if (urlS != null && urlS !== seasonRef.current) {
      seasonRef.current = urlS;
      setSeason(urlS);
      changed = true;
    }
    if (urlE != null && urlE !== episodeRef.current) {
      episodeRef.current = urlE;
      setEpisode(urlE);
      changed = true;
    }
    if (changed && prevEpisodeAbortRef.current) {
      prevEpisodeAbortRef.current.abort();
      prevEpisodeAbortRef.current = null;
    }
  }, [mediaType, mediaKey, resolvedMediaKey, searchParams]);

  // Fetch TV season details with AbortController & explicit error/retry state
  useEffect(() => {
    if (mediaType !== 'tv' || !details || String(details.id) !== String(id)) return;
    if (resolvedMediaKey !== mediaKey) return;

    const controller = new AbortController();
    let cancelled = false;
    setSeasonData(null);
    setSeasonLoading(true);
    setSeasonError(false);

    getSeasonDetails(id, season, { signal: controller.signal })
      .then((data) => {
        if (cancelled || controller.signal.aborted) return;
        if (!data) {
          setSeasonData(null);
          setSeasonError(true);
        } else {
          setSeasonData(data);
          setSeasonError(false);
        }
      })
      .catch(() => {
        if (cancelled || controller.signal.aborted) return;
        setSeasonData(null);
        setSeasonError(true);
      })
      .finally(() => {
        if (!cancelled && !controller.signal.aborted) {
          setSeasonLoading(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [mediaType, id, mediaKey, resolvedMediaKey, season, details, seasonRetryCount]);

  // Fetch season episodes for the in-fullscreen Episode Drawer without interrupting active playback
  useEffect(() => {
    if (
      mediaType !== 'tv' ||
      !episodeDrawerOpen ||
      resolvedMediaKey !== mediaKey ||
      !details ||
      String(details.id) !== String(id)
    ) {
      return undefined;
    }
    if (drawerSeason === season) {
      setDrawerSeasonData(seasonData);
      setDrawerSeasonLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    let cancelled = false;
    setDrawerSeasonLoading(true);
    getSeasonDetails(id, drawerSeason, { signal: controller.signal })
      .then((data) => {
        if (!cancelled && !controller.signal.aborted) {
          setDrawerSeasonData(data || null);
        }
      })
      .catch(() => {
        if (!cancelled && !controller.signal.aborted) {
          setDrawerSeasonData(null);
        }
      })
      .finally(() => {
        if (!cancelled && !controller.signal.aborted) {
          setDrawerSeasonLoading(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [mediaType, id, mediaKey, resolvedMediaKey, details, episodeDrawerOpen, drawerSeason, season, seasonData]);

  // Save to Continue Watching history ONLY after details for active (type, id) load & TV pos resolves
  useEffect(() => {
    if (!details || String(details.id) !== String(id)) return;
    if (resolvedMediaKey !== mediaKey) return;

    if (mediaType === 'tv') {
      markWatched(details, 'tv', season, episode);
    } else {
      markWatched(details, 'movie', null, null);
    }
  }, [details, id, mediaType, mediaKey, resolvedMediaKey, season, episode, markWatched]);

  // Track active visible playback time & embed postMessage progress for 30% recommendation gating
  useEffect(() => {
    if (!details || String(details.id) !== String(id)) return undefined;
    if (resolvedMediaKey !== mediaKey) return undefined;

    const activeEpisodeObj = seasonData?.episodes?.find((e) => e.episode_number === episode);
    const epRuntimeMin =
      mediaType === 'tv'
        ? activeEpisodeObj?.runtime || details.episode_run_time?.[0] || 42
        : details.runtime || 90;
    const durationSeconds = Math.max(60, Math.round(Number(epRuntimeMin) * 60));
    const totalEpisodes =
      mediaType === 'tv' && Number(details.number_of_episodes) > 0
        ? Number(details.number_of_episodes)
        : null;

    let lastTick = Date.now();
    let wasVisible = document.visibilityState === 'visible';
    const flushElapsed = (force = false) => {
      const now = Date.now();
      const elapsedSec = Math.floor((now - lastTick) / 1000);
      lastTick = now;
      if (elapsedSec > 0 && (force || wasVisible)) {
        updateWatchProgress(details.id, {
          deltaSeconds: elapsedSec,
          duration: durationSeconds,
          totalEpisodes,
        });
      }
    };

    const interval = setInterval(() => flushElapsed(false), 15000);
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (wasVisible) {
          flushElapsed(true);
        }
        wasVisible = false;
      } else {
        wasVisible = true;
        lastTick = Date.now();
      }
    };
    const handleMessage = (event) => {
      try {
        const raw = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (!raw || typeof raw !== 'object') return;
        const payload = raw.data && typeof raw.data === 'object' ? raw.data : raw;
        const cur = Number(payload.currentTime ?? payload.progress?.watched);
        const dur = Number(payload.duration ?? payload.progress?.duration);
        if (Number.isFinite(cur) && cur > 0 && Number.isFinite(dur) && dur >= 60) {
          updateWatchProgress(details.id, {
            currentTime: cur,
            duration: dur,
            totalEpisodes,
          });
        }
      } catch {
        // Ignore non-JSON or unrelated cross-origin postMessage events
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('message', handleMessage);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('message', handleMessage);
      flushElapsed();
    };
  }, [details, id, mediaType, mediaKey, resolvedMediaKey, seasonData, episode, updateWatchProgress]);

  const imdbId = details?.imdb_id || details?.external_ids?.imdb_id || null;
  const activeSeasonParam = mediaType === 'tv' ? season : null;
  const activeEpisodeParam = mediaType === 'tv' ? episode : null;

  // Advisory non-blocking client-side probe of stream providers
  useEffect(() => {
    if (!details || String(details.id) !== String(id)) return;
    if (resolvedMediaKey !== mediaKey) return;

    const controller = new AbortController();
    let cancelled = false;
    setServerStatuses({});
    setProbing(true);

    probeAllProvidersClientSide({
      type: mediaType,
      id,
      imdbId,
      season: activeSeasonParam,
      episode: activeEpisodeParam,
      signal: controller.signal,
      onResult: (provider, result) => {
        if (cancelled || controller.signal.aborted) return;
        setServerStatuses((prev) => ({
          ...prev,
          [provider.name]: result,
        }));
      },
    })
      .finally(() => {
        if (!cancelled && !controller.signal.aborted) {
          setProbing(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [details, mediaType, id, mediaKey, resolvedMediaKey, imdbId, activeSeasonParam, activeEpisodeParam]);

  const availableProviders = useMemo(() => getAvailableProviders(imdbId), [imdbId]);

  const workingProviders = useMemo(() => {
    return [...availableProviders].sort((a, b) => {
      const aOff = serverStatuses[a.name]?.ok === false ? 1 : 0;
      const bOff = serverStatuses[b.name]?.ok === false ? 1 : 0;
      return aOff - bOff;
    });
  }, [availableProviders, serverStatuses]);

  const filteredProviders = useMemo(() => {
    if (serverAdFilter === 'all') return workingProviders;
    if (serverAdFilter === 'clean') {
      return workingProviders.filter((p) => p.adLevel === 'clean');
    }
    return workingProviders.filter((p) => p.adLevel === 'clean' || p.adLevel === 'low');
  }, [workingProviders, serverAdFilter]);

  const reachableProvidersCount = useMemo(
    () => workingProviders.filter((p) => serverStatuses[p.name]?.ok === true).length,
    [workingProviders, serverStatuses]
  );

  const serverCountLabel =
    reachableProvidersCount > 0
      ? `${reachableProvidersCount} Reachable`
      : `${workingProviders.length} Available`;

  const currentProvider = useMemo(
    () =>
      (selectedServerName &&
        workingProviders.find(
          (p) => p.name === selectedServerName || p.id === selectedServerName
        )) ||
      workingProviders[0],
    [selectedServerName, workingProviders]
  );

  const iframeSrc = useMemo(() => {
    if (resolvedMediaKey !== mediaKey || !details || String(details.id) !== String(id) || !currentProvider) {
      return '';
    }
    return currentProvider.getUrl(
      mediaType,
      id,
      imdbId,
      activeSeasonParam,
      activeEpisodeParam
    );
  }, [resolvedMediaKey, mediaKey, details, currentProvider, mediaType, id, imdbId, activeSeasonParam, activeEpisodeParam]);

  // Auto-failover triggers at most once per title/episode when active server fails reachability
  // while a higher-tier reachable server exists and user hasn't manually picked a server
  useEffect(() => {
    if (resolvedMediaKey !== mediaKey || !details || String(details.id) !== String(id) || manualServerPickRef.current) {
      return;
    }
    const episodeKey = `${mediaType}-${id}-${activeSeasonParam ?? 'm'}-${activeEpisodeParam ?? 'm'}`;
    if (autoFailoverEpisodeRef.current === episodeKey) return;

    const activeName = currentProvider?.name;
    if (activeName && serverStatuses[activeName]?.ok === false) {
      const bestReachable = availableProviders.find((p) => serverStatuses[p.name]?.ok === true);
      if (bestReachable && bestReachable.name !== activeName) {
        autoFailoverEpisodeRef.current = episodeKey;
        setSelectedServerName(bestReachable.name);
      }
    }
  }, [
    resolvedMediaKey,
    mediaKey,
    details,
    mediaType,
    id,
    activeSeasonParam,
    activeEpisodeParam,
    currentProvider,
    serverStatuses,
    availableProviders,
  ]);

  // Reset iframeLoaded + start 7000ms slow-load helper timer whenever iframeSrc changes
  useEffect(() => {
    if (!iframeSrc) return;
    setIframeLoaded(false);
    setShowSlowHelper(false);

    const timer = setTimeout(() => {
      setShowSlowHelper(true);
    }, 7000);

    return () => clearTimeout(timer);
  }, [iframeSrc]);

  const handleServerSelect = useCallback((serverName) => {
    manualServerPickRef.current = true;
    setSelectedServerName(serverName);
    setShowSlowHelper(false);
    try {
      localStorage.setItem('preferredServer', serverName);
    } catch {
      // Ignore localStorage write errors
    }
  }, []);

  const handleNextServer = useCallback(() => {
    const reachable = workingProviders.filter((p) => serverStatuses[p.name]?.ok !== false);
    const pool = reachable.length > 1 ? reachable : workingProviders;
    if (pool.length <= 1) return;
    const idx = pool.findIndex((p) => p.name === currentProvider?.name);
    const next = pool[(idx + 1) % pool.length];
    handleServerSelect(next.name);
  }, [workingProviders, serverStatuses, currentProvider, handleServerSelect]);

  // Compute valid seasons and Prev / Next episode targets (including season rollover)
  const validSeasons = useMemo(() => {
    if (!details?.seasons) return [];
    return details.seasons
      .filter((s) => s.season_number > 0)
      .sort((a, b) => a.season_number - b.season_number);
  }, [details]);

  const episodeNavigation = useMemo(() => {
    if (
      mediaType !== 'tv' ||
      seasonLoading ||
      !Array.isArray(seasonData?.episodes) ||
      seasonData.episodes.length === 0 ||
      (seasonData.season_number != null && Number(seasonData.season_number) !== Number(season))
    ) {
      return { prev: null, next: null };
    }

    const episodes = seasonData.episodes;
    const currentIdx = episodes.findIndex((e) => e.episode_number === episode);
    const seasonIdx = validSeasons.findIndex((s) => s.season_number === season);

    let nextTarget = null;
    if (currentIdx !== -1 && currentIdx < episodes.length - 1) {
      const nextAiredEp = episodes
        .slice(currentIdx + 1)
        .find((ep) => !ep.air_date || !isFutureDate(ep.air_date));
      if (nextAiredEp) {
        nextTarget = {
          season,
          episode: nextAiredEp.episode_number,
          epObj: nextAiredEp,
          isNextSeason: false,
        };
      }
    }
    if (!nextTarget && seasonIdx !== -1 && seasonIdx < validSeasons.length - 1) {
      for (let i = seasonIdx + 1; i < validSeasons.length; i++) {
        const candidate = validSeasons[i];
        const seasonAired = !candidate.air_date || !isFutureDate(candidate.air_date);
        if (seasonAired && (candidate.episode_count == null || candidate.episode_count > 0)) {
          nextTarget = {
            season: candidate.season_number,
            episode: 1,
            epObj: null,
            isNextSeason: true,
          };
          break;
        }
      }
    }

    let prevTarget = null;
    if (currentIdx > 0) {
      prevTarget = {
        season,
        episode: episodes[currentIdx - 1].episode_number,
        isPrevSeason: false,
      };
    } else if (currentIdx === -1 && episode > 1) {
      prevTarget = {
        season,
        episode: episode - 1,
        isPrevSeason: false,
      };
    } else if (seasonIdx > 0) {
      for (let i = seasonIdx - 1; i >= 0; i--) {
        const candidate = validSeasons[i];
        const seasonAired = !candidate.air_date || !isFutureDate(candidate.air_date);
        if (seasonAired && (candidate.episode_count == null || candidate.episode_count > 0)) {
          prevTarget = {
            season: candidate.season_number,
            episode:
              Number.isInteger(candidate.episode_count) && candidate.episode_count >= 1
                ? candidate.episode_count
                : null,
            isPrevSeason: true,
          };
          break;
        }
      }
    }

    return { prev: prevTarget, next: nextTarget };
  }, [mediaType, seasonLoading, seasonData, episode, validSeasons, season]);

  const handleNextEpisode = useCallback(() => {
    if (mediaType !== 'tv' || !episodeNavigation.next) return;
    selectTvPosition(episodeNavigation.next.season, episodeNavigation.next.episode);
  }, [mediaType, episodeNavigation.next, selectTvPosition]);

  const handlePrevEpisode = useCallback(async () => {
    if (mediaType !== 'tv' || !episodeNavigation.prev) return;
    const target = episodeNavigation.prev;
    if (target.episode != null) {
      selectTvPosition(target.season, target.episode);
      return;
    }

    if (prevEpisodeAbortRef.current) {
      prevEpisodeAbortRef.current.abort();
    }
    const controller = new AbortController();
    prevEpisodeAbortRef.current = controller;
    const targetMediaKey = mediaKey;

    try {
      const prevSeasonData = await getSeasonDetails(id, target.season, {
        signal: controller.signal,
      });
      if (
        prevEpisodeAbortRef.current !== controller ||
        activeMediaKeyRef.current !== targetMediaKey ||
        controller.signal.aborted ||
        !prevSeasonData?.episodes?.length
      ) {
        return;
      }
      const lastEp =
        prevSeasonData.episodes[prevSeasonData.episodes.length - 1]?.episode_number || 1;
      selectTvPosition(target.season, lastEp);
    } catch {
      // Ignore aborted or failed previous-season lookup
    } finally {
      if (prevEpisodeAbortRef.current === controller) {
        prevEpisodeAbortRef.current = null;
      }
    }
  }, [mediaType, episodeNavigation.prev, id, mediaKey, selectTvPosition]);

  // Keyboard shortcuts (f: Fullscreen, e: Episodes Drawer, t: Theater, n: Next Server, [/]: Prev/Next Episode, Escape: exit)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (episodeDrawerOpen) {
          setEpisodeDrawerOpen(false);
          return;
        }
        if (serverDropdownOpen) {
          setServerDropdownOpen(false);
          return;
        }
        if (theaterMode) {
          setTheaterMode(false);
          return;
        }
        if (isImmersive) exitFullscreenPlayer();
        return;
      }

      const target = e.target;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const lower = e.key.toLowerCase();
      if (lower === 'f') {
        e.preventDefault();
        if (isImmersive) exitFullscreenPlayer();
        else enterFullscreenPlayer();
      } else if (lower === 'e' && mediaType === 'tv' && isImmersive) {
        e.preventDefault();
        setEpisodeDrawerOpen((prev) => {
          const next = !prev;
          if (next) setDrawerSeason(season);
          return next;
        });
      } else if (lower === 't') {
        e.preventDefault();
        toggleTheaterMode();
      } else if (lower === 'n') {
        e.preventDefault();
        handleNextServer();
      } else if (e.key === '[' && mediaType === 'tv') {
        e.preventDefault();
        handlePrevEpisode();
      } else if (e.key === ']' && mediaType === 'tv') {
        e.preventDefault();
        handleNextEpisode();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    serverDropdownOpen,
    theaterMode,
    isImmersive,
    episodeDrawerOpen,
    season,
    mediaType,
    enterFullscreenPlayer,
    exitFullscreenPlayer,
    toggleTheaterMode,
    handleNextServer,
    handlePrevEpisode,
    handleNextEpisode,
  ]);

  const availability = useMemo(
    () =>
      resolvedMediaKey === mediaKey && details && String(details.id) === String(id)
        ? analyzeAvailability(details, mediaType, watchRegion)
        : null,
    [resolvedMediaKey, mediaKey, details, id, mediaType, watchRegion]
  );

  // If a title turns out to be unreleased/theatrical-only or details fail, drop out of immersive fullscreen
  useEffect(() => {
    if (
      isImmersive &&
      (detailsError ||
        (availability &&
          (availability.status === 'theatrical_only' || availability.status === 'upcoming')))
    ) {
      exitFullscreenPlayer();
    }
  }, [isImmersive, detailsError, availability, exitFullscreenPlayer]);

  if (detailsError) {
    return (
      <div className="player-page page-enter">
        <div className="error-state-panel glass-panel" role="alert">
          <AlertCircle size={42} color="var(--primary)" />
          <h2>Could not load media details</h2>
          <p>We couldn&apos;t fetch this title from TMDB right now. Check your connection and try again.</p>
          <div className="home-error-actions">
            <button
              type="button"
              className="btn"
              onClick={() => setDetailsRetryCount((c) => c + 1)}
            >
              <RotateCcw size={16} />
              <span>Retry</span>
            </button>
            <Link to="/" className="home-error-secondary">
              <Home size={16} />
              <span>Back to Home</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (resolvedMediaKey !== mediaKey || !details || String(details.id) !== String(id)) {
    return (
      <div
        className={`player-page ${isImmersive ? 'immersive-loading' : 'page-enter'}`}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: isImmersive ? '100vh' : '60vh',
        }}
      >
        <div className="loading-spinner" />
        <p style={{ color: 'var(--text-muted)', marginTop: '1rem', fontSize: '0.95rem' }}>
          {isImmersive ? 'Starting Playback...' : 'Loading Media Details...'}
        </p>
      </div>
    );
  }

  const rawReleaseDate = details?.release_date || details?.first_air_date;
  const releaseYear = rawReleaseDate ? String(rawReleaseDate).slice(0, 4) : null;
  const showMiniPlayer = isMiniPlayer && !isImmersive && !theaterMode;

  const runtimeStr = details?.runtime
    ? `${Math.floor(details.runtime / 60)}h ${details.runtime % 60}m`
    : null;

  const ratingStr = details?.vote_average ? details.vote_average.toFixed(1) : null;
  const genresStr = details?.genres?.slice(0, 2).map((g) => g.name).join(' • ');

  const currentEp = seasonData?.episodes?.find((e) => e.episode_number === episode);
  const savedInWatchlist = isInWatchlist(details.id);
  const savedInFavorites = isFavorite(details.id);
  const personalRating = getTitleRating(details.id);

  // Watched episode status using watchedEpisodes array (fallback to legacy season/episode)
  const hasWatchedArray = Array.isArray(progress?.watchedEpisodes);
  const isEpisodeWatched = (epNum, targetSeason = season) => {
    if (hasWatchedArray) {
      return progress.watchedEpisodes.includes(`${targetSeason}-${epNum}`);
    }
    return Boolean(
      progress &&
        (progress.season > targetSeason ||
          (progress.season === targetSeason && progress.episode >= epNum))
    );
  };

  // Synopsis metadata
  const castMembers = details?.credits?.cast?.slice(0, 5).map((c) => c.name).join(', ');
  const director = details?.credits?.crew?.find((c) => c.job === 'Director')?.name;
  const creator = details?.created_by?.map((c) => c.name).join(', ');
  const activeOverviewText =
    mediaType === 'tv'
      ? synopsisTab === 'episode'
        ? currentEp?.overview || details?.overview
        : details?.overview
      : details?.overview;

  const trailerVideo =
    details?.videos?.results?.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ||
    details?.videos?.results?.find((v) => v.site === 'YouTube');
  const trailerKey = trailerVideo?.key || null;

  const renderServerOption = (p, iconSize) => {
    const isCurrent = p.name === currentProvider?.name;
    const status = serverStatuses[p.name];
    const isReachable = status?.ok === true;
    const isUnreachable = status?.ok === false;
    return (
      <button
        key={p.name}
        type="button"
        className={`server-menu-item ${isCurrent ? 'selected' : ''} ${isUnreachable ? 'offline' : ''}`}
        onClick={(e) => {
          e.stopPropagation();
          handleServerSelect(p.name);
          setServerDropdownOpen(false);
        }}
        role="option"
        aria-selected={isCurrent}
      >
        <div className="server-item-left">
          <span
            className={`server-status-dot ${
              isCurrent ? 'active' : isReachable ? 'online' : isUnreachable ? 'offline' : ''
            }`}
          />
          <span className="server-item-name">{p.name}</span>
          {p.badge && (
            <span className={`server-ad-badge ${p.adLevel || 'clean'}`}>{p.badge}</span>
          )}
          {p.tag && !isUnreachable && (
            <span className={p.tag === 'Fast' ? 'server-tag-fast' : 'server-tag-hd'}>
              {p.tag}
            </span>
          )}
          {isUnreachable && <span className="server-offline-tag">Unreachable</span>}
        </div>
        {isCurrent ? (
          <div className="server-item-active-pill">
            <Check size={iconSize} />
            <span>Active</span>
          </div>
        ) : isReachable && status?.ms != null ? (
          <span className="server-latency">{status.ms}ms</span>
        ) : null}
      </button>
    );
  };

  const renderAdFilterTabs = () => (
    <div className="server-ad-filter-bar" role="group" aria-label="Filter servers by ad level">
      {[
        { id: 'all', label: 'All' },
        { id: 'clean', label: '✨ No Ads' },
        { id: 'low', label: '🛡️ Low Ads+' },
      ].map((tab) => (
        <button
          key={tab.id}
          type="button"
          className={`server-ad-filter-pill ${serverAdFilter === tab.id ? 'active' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            setServerAdFilter(tab.id);
          }}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );

  const iframeKey = `${mediaType}-${id}-${activeSeasonParam ?? 'm'}-${activeEpisodeParam ?? 'm'}-${currentProvider?.id || currentProvider?.name || 'default'}`;

  return (
    <div className={`player-page ${isImmersive ? 'immersive-page' : 'page-enter'} ${theaterMode ? 'theater-active' : ''}`}>
      {theaterMode && (
        <div
          className="theater-backdrop"
          onClick={() => setTheaterMode(false)}
          title="Click to Exit Theater Mode"
        />
      )}

      {/* 2-Row Player Header: Row 1 Title & Server, Row 2 Badges & Action Toolbar */}
      <div className="player-header glass-panel">
        {/* ROW 1: Title on Left, Server Dropdown on Right */}
        <div className="player-header-top">
          <h1 className="player-title" title={details.title || details.name}>
            {details.title || details.name}
          </h1>

          {/* Server Dropdown Selector on Right */}
          <div className="server-dropdown-wrapper" ref={dropdownRef}>
            <button
              className={`server-dropdown-trigger ${serverDropdownOpen ? 'active' : ''}`}
              onClick={() => setServerDropdownOpen((prev) => !prev)}
              aria-expanded={serverDropdownOpen}
              aria-haspopup="listbox"
              aria-label={`Server selector, active ${currentProvider?.name || 'Server 1'}`}
              type="button"
            >
              <div className="server-trigger-content">
                <span className="server-live-dot" />
                <span className="server-active-name">{currentProvider?.name || 'Server 1'}</span>
                {currentProvider?.badge && (
                  <span className={`server-trigger-badge ${currentProvider.adLevel || 'clean'}`}>
                    {currentProvider.badge}
                  </span>
                )}
              </div>
              <div className="server-trigger-badge-wrap">
                <span className="server-online-count">{serverCountLabel}</span>
                <ChevronDown
                  size={14}
                  className={`server-chevron ${serverDropdownOpen ? 'open' : ''}`}
                />
              </div>
            </button>

            {/* Dropdown Menu (Desktop) / Bottom Sheet Modal (Mobile) */}
            {serverDropdownOpen &&
              (isMobile ? (
                createPortal(
                  <div className="server-modal-root">
                    <div
                      className="server-dropdown-backdrop"
                      onClick={() => setServerDropdownOpen(false)}
                    />
                    <div
                      className="server-dropdown-menu mobile-sheet glass-panel"
                      role="listbox"
                      aria-label="Available stream servers"
                    >
                      <div className="server-sheet-drag-handle" />
                      <div className="server-menu-header">
                        <div className="server-menu-title-group">
                          <Server size={18} className="server-menu-icon" />
                          <span className="server-menu-title">Select Server</span>
                        </div>
                        <div className="server-menu-header-right">
                          <span className="server-verified-chip">
                            {probing ? 'Checking...' : serverCountLabel}
                          </span>
                          <button
                            type="button"
                            className="server-sheet-close"
                            onClick={() => setServerDropdownOpen(false)}
                            aria-label="Close server list"
                          >
                            <X size={18} />
                          </button>
                        </div>
                      </div>

                      {renderAdFilterTabs()}

                      <div className="server-menu-list">
                        {filteredProviders.map((p) => renderServerOption(p, 15))}
                      </div>
                    </div>
                  </div>,
                  document.body
                )
              ) : (
                <>
                  <div
                    className="server-dropdown-backdrop"
                    onClick={() => setServerDropdownOpen(false)}
                  />
                  <div
                    className="server-dropdown-menu glass-panel"
                    role="listbox"
                    aria-label="Available stream servers"
                  >
                    <div className="server-menu-header">
                      <div className="server-menu-title-group">
                        <Server size={16} className="server-menu-icon" />
                        <span className="server-menu-title">Select Server</span>
                      </div>
                      <div className="server-menu-header-right">
                        <span className="server-verified-chip">
                          {probing ? 'Checking...' : serverCountLabel}
                        </span>
                      </div>
                    </div>

                    {renderAdFilterTabs()}

                    <div className="server-menu-list">
                      {filteredProviders.map((p) => renderServerOption(p, 14))}
                    </div>
                  </div>
                </>
              ))}
          </div>
        </div>

        {/* ROW 2: Metadata Badges on Left, Action Pills on Right */}
        <div className="player-meta-badges">
          <div className="player-meta-left">
            {mediaType === 'tv' ? (
              <>
                <span className="player-badge tv-ep-badge">
                  S{season} : E{episode}
                </span>
                {currentEp?.name && (
                  <span className="player-ep-title" title={currentEp.name}>
                    {currentEp.name}
                  </span>
                )}
                {ratingStr && (
                  <span className="player-rating-badge">
                    <Star size={11} fill="#eab308" color="#eab308" />
                    {ratingStr}
                  </span>
                )}
              </>
            ) : (
              <>
                {releaseYear && <span className="player-meta-item">{releaseYear}</span>}
                {runtimeStr && (
                  <>
                    <span className="meta-sep">•</span>
                    <span className="player-meta-item">{runtimeStr}</span>
                  </>
                )}
                {ratingStr && (
                  <>
                    <span className="meta-sep">•</span>
                    <span className="player-rating-badge">
                      <Star size={11} fill="#eab308" color="#eab308" />
                      {ratingStr}
                    </span>
                  </>
                )}
                {genresStr && (
                  <>
                    <span className="meta-sep">•</span>
                    <span className="player-meta-genre">{genresStr}</span>
                  </>
                )}
              </>
            )}
          </div>

          <div className="player-actions-toolbar">
            {/* Watchlist Toggle */}
            <button
              type="button"
              className={`player-watchlist-btn ${savedInWatchlist ? 'in-list' : ''}`}
              onClick={() => toggleWatchlist({ ...details, media_type: mediaType })}
              aria-label={
                savedInWatchlist ? 'Remove from My List' : 'Add to My List'
              }
              aria-pressed={savedInWatchlist}
            >
              {savedInWatchlist ? <Check size={14} /> : <Plus size={14} />}
              <span>{savedInWatchlist ? 'In List' : '+ My List'}</span>
            </button>

            {/* Favorite Toggle (feeds best-favorites recommendations) */}
            <button
              type="button"
              className={`player-favorite-btn ${savedInFavorites ? 'in-favorites' : ''}`}
              onClick={() => toggleFavorite({ ...details, media_type: mediaType })}
              aria-label={
                savedInFavorites ? 'Remove from Favorites' : 'Add to Favorites'
              }
              aria-pressed={savedInFavorites}
              title={savedInFavorites ? 'In Best Favorites' : 'Add to Best Favorites'}
            >
              <Heart size={14} fill={savedInFavorites ? 'currentColor' : 'none'} />
              <span>{savedInFavorites ? 'Favorited' : 'Favorite'}</span>
            </button>

            {/* Personal 1-5 Star Rating */}
            <div className="player-personal-rating" role="group" aria-label="Rate this title">
              {[1, 2, 3, 4, 5].map((starNum) => {
                const filled = personalRating >= starNum;
                return (
                  <button
                    key={starNum}
                    type="button"
                    className={`player-rate-star ${filled ? 'filled' : ''}`}
                    onClick={() =>
                      rateTitle(
                        { ...details, media_type: mediaType },
                        personalRating === starNum ? 0 : starNum
                      )
                    }
                    aria-label={`Rate ${starNum} out of 5 stars`}
                    aria-pressed={filled}
                    title={
                      personalRating === starNum
                        ? `Clear ${starNum}-star rating`
                        : `Rate ${starNum}/5`
                    }
                  >
                    <Star
                      size={13}
                      fill={filled ? '#eab308' : 'none'}
                      color={filled ? '#eab308' : 'currentColor'}
                    />
                  </button>
                );
              })}
            </div>

            {mediaType === 'tv' && (
              <div className="player-ep-nav-group" role="group" aria-label="Episode navigation">
                <button
                  type="button"
                  className="player-tool-pill"
                  onClick={handlePrevEpisode}
                  disabled={!episodeNavigation.prev}
                  title="Previous Episode ([)"
                  aria-label="Previous Episode"
                >
                  <ChevronLeft size={13} />
                  <span>Prev Ep</span>
                </button>
                <button
                  type="button"
                  className="player-tool-pill"
                  onClick={handleNextEpisode}
                  disabled={!episodeNavigation.next}
                  title="Next Episode (])"
                  aria-label="Next Episode"
                >
                  <span>Next Ep</span>
                  <ChevronRight size={13} />
                </button>
              </div>
            )}

            {workingProviders.length > 1 && (
              <button
                type="button"
                className="player-tool-pill"
                onClick={handleNextServer}
                title="Switch to Next Available Server (n)"
              >
                <RefreshCw size={13} />
                <span>Next Server</span>
              </button>
            )}
            {trailerKey && (
              <button
                type="button"
                className="player-tool-pill"
                onClick={() => setTrailerModalOpen(true)}
                title="Watch Official HD Trailer"
              >
                <Film size={13} />
                <span>Trailer</span>
              </button>
            )}
            <button
              type="button"
              className={`player-tool-pill ${isImmersive ? 'active' : ''}`}
              onClick={() => (isImmersive ? exitFullscreenPlayer() : enterFullscreenPlayer())}
              title="Fullscreen Player (f)"
            >
              {isImmersive ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              <span>Fullscreen</span>
            </button>
            <button
              type="button"
              className={`player-tool-pill player-tool-theater ${theaterMode ? 'active' : ''}`}
              onClick={toggleTheaterMode}
              title={theaterMode ? 'Exit Theater Mode (Esc / t)' : 'Cinematic Theater Mode (t)'}
            >
              <Tv size={13} />
              <span>{theaterMode ? 'Cinema On' : 'Theater'}</span>
            </button>
            <button
              type="button"
              className="player-tool-pill"
              onClick={() => setShareModalOpen(true)}
              title="Share & Mobile QR Code"
            >
              <Share2 size={13} />
              <span>Share</span>
            </button>
          </div>
        </div>
      </div>

      {/* Availability Warning Banner when title is not yet on OTT / Digital */}
      {availability &&
        (availability.status === 'theatrical_only' || availability.status === 'upcoming') && (
          <div className={`player-availability-banner glass-panel ${availability.status}`} role="status">
            <div className="player-availability-info">
              <AlertCircle
                size={18}
                color={availability.status === 'upcoming' ? '#f87171' : '#fbbf24'}
                style={{ flexShrink: 0 }}
              />
              <div>
                <strong>
                  {availability.status === 'upcoming'
                    ? 'Not Released Yet — Coming Soon'
                    : 'In Theaters Only — Not on OTT Yet'}
                </strong>
                <p>
                  {availability.status === 'upcoming'
                    ? `This title has not been released yet${availability.releaseDate ? ` (scheduled ${availability.releaseDate})` : ''}.`
                    : 'No official Digital, OTT, or Blu-ray print is available yet. Third-party servers may only have low-quality cam prints or fail to load.'}
                  {availability.expectedDigitalDate &&
                    ` Expected Digital release: ${availability.expectedDigitalDate}.`}
                </p>
              </div>
            </div>
            <div className="player-availability-actions">
              {trailerKey && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => setTrailerModalOpen(true)}
                >
                  <Film size={14} />
                  <span>Watch Trailer</span>
                </button>
              )}
              <button
                type="button"
                className={`player-watchlist-btn ${savedInWatchlist ? 'in-list' : ''}`}
                onClick={() => toggleWatchlist({ ...details, media_type: mediaType })}
              >
                {savedInWatchlist ? <Check size={14} /> : <Plus size={14} />}
                <span>{savedInWatchlist ? 'In List' : 'Save for OTT'}</span>
              </button>
            </div>
          </div>
        )}

      {/* Non-blocking Slow-Load Helper Bar */}
      {showSlowHelper && !iframeLoaded && workingProviders.length > 1 && (
        <div className="player-slow-helper glass-panel" role="status">
          <div className="player-slow-helper-text">
            <AlertCircle size={16} color="#fbbf24" />
            <span>Player taking a while? Try Next Server</span>
          </div>
          <div className="player-slow-helper-actions">
            <button
              type="button"
              className="btn player-slow-next-btn"
              onClick={handleNextServer}
            >
              <RefreshCw size={14} />
              <span>Next Server</span>
            </button>
            <button
              type="button"
              className="player-slow-dismiss-btn"
              onClick={() => setShowSlowHelper(false)}
              aria-label="Dismiss slow load helper"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Video Container with Immersive Fullscreen, Sticky Mini-Player & Theater Mode */}
      <div
        ref={videoContainerRef}
        onMouseMove={isImmersive ? revealHudTemporarily : undefined}
        onTouchStart={isImmersive ? revealHudTemporarily : undefined}
        className={`video-container-wrapper ${showMiniPlayer ? 'mini-active' : ''} ${
          theaterMode ? 'theater-player' : ''
        } ${isImmersive ? 'immersive-fullscreen' : ''}`}
      >
        {showMiniPlayer && <div className="video-container-spacer" />}

        <div
          className={`video-container glass-panel ${showMiniPlayer ? 'sticky-mini-player' : ''}`}
        >
          {isImmersive && (
            <div
              className={`immersive-player-hud ${hudVisible || episodeDrawerOpen ? 'visible' : 'hidden'}`}
              onMouseEnter={() => {
                if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
                setHudVisible(true);
              }}
              onMouseLeave={revealHudTemporarily}
            >
              <div className="immersive-hud-left">
                <button
                  type="button"
                  className="immersive-hud-btn"
                  onClick={exitFullscreenPlayer}
                  aria-label="Exit fullscreen to details"
                >
                  <ArrowLeft size={16} />
                  <span>Details</span>
                </button>
                <div className="immersive-hud-title">
                  <span>{details.title || details.name}</span>
                  {mediaType === 'tv' && (
                    <span className="immersive-hud-ep">
                      S{season} E{episode}
                    </span>
                  )}
                </div>
              </div>

              <div className="immersive-hud-actions">
                {mediaType === 'tv' && validSeasons.length > 0 && (
                  <button
                    type="button"
                    className={`immersive-hud-btn ${episodeDrawerOpen ? 'active' : ''}`}
                    onClick={() => {
                      setEpisodeDrawerOpen((prev) => {
                        const next = !prev;
                        if (next) setDrawerSeason(season);
                        return next;
                      });
                    }}
                    aria-expanded={episodeDrawerOpen}
                    aria-label="Toggle episodes picker"
                    title="Select Season & Episode (e)"
                  >
                    <ListVideo size={15} />
                    <span>Episodes</span>
                  </button>
                )}
                {mediaType === 'tv' && episodeNavigation.next && (
                  <button
                    type="button"
                    className="immersive-hud-btn"
                    onClick={handleNextEpisode}
                    aria-label="Next Episode in fullscreen"
                  >
                    <SkipForward size={14} />
                    <span>Next Ep</span>
                  </button>
                )}
                {workingProviders.length > 1 && (
                  <button
                    type="button"
                    className="immersive-hud-btn"
                    onClick={handleNextServer}
                    title={`Active: ${currentProvider?.name || 'Server 1'} — click to switch`}
                  >
                    <RefreshCw size={14} />
                    <span>{currentProvider?.name || 'Server 1'}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="immersive-hud-btn"
                  onClick={() =>
                    isNativeFullscreen ? exitAppFullscreen() : requestAppFullscreen()
                  }
                  aria-label={isNativeFullscreen ? 'Exit OS fullscreen' : 'Enter OS fullscreen'}
                  title={isNativeFullscreen ? 'Exit OS Fullscreen' : 'OS Fullscreen'}
                >
                  {isNativeFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                </button>
              </div>
            </div>
          )}

          {isImmersive && mediaType === 'tv' && episodeDrawerOpen && (
            <aside
              className="immersive-episodes-drawer glass-panel"
              aria-label="Fullscreen episode selector"
              onMouseEnter={() => {
                if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
                setHudVisible(true);
              }}
            >
              <div className="immersive-drawer-header">
                <div className="immersive-drawer-heading">
                  <ListVideo size={17} color="var(--primary)" />
                  <h3>Seasons &amp; Episodes</h3>
                </div>
                <button
                  type="button"
                  className="immersive-drawer-close"
                  onClick={() => setEpisodeDrawerOpen(false)}
                  aria-label="Close episodes drawer"
                >
                  <X size={17} />
                </button>
              </div>

              <div className="immersive-drawer-seasons" role="tablist" aria-label="Seasons">
                {validSeasons.map((s) => (
                  <button
                    key={s.season_number}
                    type="button"
                    role="tab"
                    aria-selected={s.season_number === drawerSeason}
                    className={`season-tab-btn ${s.season_number === drawerSeason ? 'active' : ''}`}
                    onClick={() => setDrawerSeason(s.season_number)}
                  >
                    Season {s.season_number}
                  </button>
                ))}
              </div>

              <div className="immersive-drawer-list">
                {drawerSeasonLoading ? (
                  <div className="loading-spinner" />
                ) : (drawerSeasonData?.episodes || []).length === 0 ? (
                  <p className="immersive-drawer-empty">No episodes available for Season {drawerSeason}.</p>
                ) : (
                  (drawerSeasonData?.episodes || []).map((ep) => {
                    const isCurrent =
                      drawerSeason === season && ep.episode_number === episode;
                    const watched = isEpisodeWatched(ep.episode_number, drawerSeason);
                    const unaired = Boolean(ep.air_date && isFutureDate(ep.air_date));

                    return (
                      <button
                        key={`${drawerSeason}-${ep.episode_number}`}
                        type="button"
                        disabled={unaired}
                        className={`immersive-drawer-ep ${isCurrent ? 'active' : ''} ${unaired ? 'unaired' : ''}`}
                        onClick={() => {
                          selectTvPosition(drawerSeason, ep.episode_number);
                          setEpisodeDrawerOpen(false);
                        }}
                      >
                        <div className="immersive-drawer-thumb">
                          {ep.still_path ? (
                            <img
                              src={`https://image.tmdb.org/t/p/w300${ep.still_path}`}
                              alt={ep.name || `Episode ${ep.episode_number}`}
                              loading="lazy"
                            />
                          ) : (
                            <div className="immersive-drawer-thumb-empty">E{ep.episode_number}</div>
                          )}
                          {isCurrent && <span className="immersive-drawer-playing">Playing</span>}
                        </div>
                        <div className="immersive-drawer-ep-info">
                          <div className="immersive-drawer-ep-top">
                            <span className="immersive-drawer-ep-num">
                              S{drawerSeason} E{ep.episode_number}
                            </span>
                            {unaired ? (
                              <span className="immersive-drawer-unaired">Airs {ep.air_date}</span>
                            ) : watched ? (
                              <span className="immersive-drawer-watched">
                                <CheckCircle2 size={12} /> Watched
                              </span>
                            ) : null}
                          </div>
                          <h4>{ep.name || `Episode ${ep.episode_number}`}</h4>
                          {ep.overview && <p>{ep.overview}</p>}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>
          )}

          {isImmersive && showSlowHelper && !iframeLoaded && workingProviders.length > 1 && (
            <div className="immersive-slow-toast glass-panel" role="status">
              <AlertCircle size={15} color="#fbbf24" />
              <span>Buffering or taking a while?</span>
              <button
                type="button"
                className="btn immersive-slow-btn"
                onClick={handleNextServer}
              >
                <RefreshCw size={13} />
                <span>Next Server</span>
              </button>
              <button
                type="button"
                className="immersive-slow-dismiss"
                onClick={() => setShowSlowHelper(false)}
                aria-label="Dismiss fullscreen slow server notice"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {showMiniPlayer && (
            <div className="mini-player-topbar">
              <span className="mini-player-title" title={details.title || details.name}>
                {details.title || details.name}{' '}
                {mediaType === 'tv' ? `• S${season} E${episode}` : ''}
              </span>
              <div className="mini-player-actions">
                <button
                  type="button"
                  onClick={scrollToPlayer}
                  title="Expand to Full View"
                  className="mini-player-btn"
                  aria-label="Expand Player"
                >
                  <Maximize2 size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMiniPlayer(false);
                    setMiniDismissed(true);
                  }}
                  title="Close Mini Player"
                  className="mini-player-btn close"
                  aria-label="Close Mini Player"
                >
                  <X size={13} />
                </button>
              </div>
            </div>
          )}

          {workingProviders.length === 0 ? (
            <div
              style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                background: '#000',
                color: 'var(--text-muted)',
              }}
            >
              <h2>No Streams Available</h2>
              <p style={{ marginTop: '1rem' }}>
                We checked {STREAM_PROVIDERS.length} servers, but this media is not available yet.
              </p>
            </div>
          ) : (
            <iframe
              key={iframeKey}
              src={iframeSrc}
              allowFullScreen
              allow="autoplay; fullscreen; encrypted-media; accelerometer; clipboard-write; gyroscope; picture-in-picture; web-share"
              referrerPolicy="origin"
              title="Video Player"
              loading="eager"
              onLoad={() => {
                setIframeLoaded(true);
                setShowSlowHelper(false);
              }}
            />
          )}
        </div>
      </div>

      {/* Synopsis / Overview Panel */}
      <div className="player-synopsis-panel glass-panel">
        <div className="synopsis-header">
          {mediaType === 'tv' ? (
            <div className="synopsis-header-left">
              <div className="synopsis-tabs">
                <button
                  type="button"
                  className={`synopsis-tab-btn ${synopsisTab === 'episode' ? 'active' : ''}`}
                  onClick={() => {
                    setSynopsisTab('episode');
                    setIsOverviewExpanded(false);
                  }}
                >
                  Episode {episode}
                </button>
                {details?.overview && (
                  <button
                    type="button"
                    className={`synopsis-tab-btn ${synopsisTab === 'series' ? 'active' : ''}`}
                    onClick={() => {
                      setSynopsisTab('series');
                      setIsOverviewExpanded(false);
                    }}
                  >
                    About Series
                  </button>
                )}
              </div>
              {synopsisTab === 'episode' && currentEp?.name && (
                <div className="synopsis-ep-title-wrap">
                  <span className="synopsis-ep-num">
                    S{season} E{episode}
                  </span>
                  <span className="synopsis-ep-dot">•</span>
                  <h3 className="synopsis-ep-name">{currentEp.name}</h3>
                </div>
              )}
            </div>
          ) : (
            <div className="synopsis-header-left">
              <span className="synopsis-movie-badge">Synopsis</span>
              {details?.tagline && <p className="synopsis-tagline">&quot;{details.tagline}&quot;</p>}
            </div>
          )}

          <div className="synopsis-header-right">
            {mediaType === 'tv' && synopsisTab === 'episode' ? (
              <div className="synopsis-ep-meta">
                {currentEp?.runtime && <span>{currentEp.runtime}m</span>}
                {currentEp?.air_date && <span>{formatLocalDate(currentEp.air_date)}</span>}
              </div>
            ) : (
              details?.release_date && (
                <div className="synopsis-ep-meta">
                  <span>{formatLocalDate(details.release_date)}</span>
                </div>
              )
            )}
          </div>
        </div>

        <div className="synopsis-body">
          <p className={`synopsis-text ${isOverviewExpanded ? 'expanded' : 'clamped'}`}>
            {activeOverviewText ||
              (mediaType === 'tv'
                ? 'No description available for this episode.'
                : 'No overview available for this movie.')}
          </p>
          {activeOverviewText && activeOverviewText.length > 200 && (
            <button
              className="synopsis-expand-btn"
              onClick={() => setIsOverviewExpanded((prev) => !prev)}
              type="button"
            >
              {isOverviewExpanded ? 'Show less' : 'Read more'}
            </button>
          )}
        </div>

        {(castMembers || director || creator || (details?.genres && details.genres.length > 0)) && (
          <div className="synopsis-meta-section">
            {castMembers && (
              <div className="synopsis-meta-row">
                <span className="synopsis-meta-label">Starring:</span>
                <span className="synopsis-meta-value">{castMembers}</span>
              </div>
            )}
            {(director || creator) && (
              <div className="synopsis-meta-row">
                <span className="synopsis-meta-label">
                  {mediaType === 'tv' ? 'Created by:' : 'Directed by:'}
                </span>
                <span className="synopsis-meta-value">{creator || director}</span>
              </div>
            )}
            {details?.genres && details.genres.length > 0 && (
              <div className="synopsis-meta-row">
                <span className="synopsis-meta-label">Genres:</span>
                <div className="synopsis-genres-wrap">
                  {details.genres.map((g) => (
                    <span key={g.id} className="synopsis-genre-tag">
                      {g.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Top Cast Avatar Scroller */}
      {details?.credits?.cast && details.credits.cast.length > 0 && (
        <div className="player-cast-panel glass-panel">
          <div className="player-cast-header">
            <h3 className="player-cast-title">Top Cast</h3>
            <span className="player-cast-count">
              {Math.min(details.credits.cast.length, 16)} Actors
            </span>
          </div>
          <div className="player-cast-scroller">
            {details.credits.cast.slice(0, 16).map((actor) => (
              <div key={actor.id} className="player-cast-card">
                <div className="player-cast-avatar-box">
                  {actor.profile_path ? (
                    <img
                      src={`https://image.tmdb.org/t/p/w185${actor.profile_path}`}
                      srcSet={`https://image.tmdb.org/t/p/w185${actor.profile_path} 185w, https://image.tmdb.org/t/p/w300${actor.profile_path} 300w`}
                      sizes="64px"
                      alt={actor.name}
                      loading="lazy"
                      className="player-cast-avatar-img"
                    />
                  ) : (
                    <div className="player-cast-avatar-empty">
                      {actor.name ? actor.name.charAt(0) : '?'}
                    </div>
                  )}
                </div>
                <div className="player-cast-info">
                  <h4 className="player-cast-name" title={actor.name}>
                    {actor.name}
                  </h4>
                  <p className="player-cast-role" title={actor.character || 'Cast'}>
                    {actor.character || 'Cast'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {mediaType === 'tv' && (
        <div className="tv-controls glass-panel">
          {/* Up Next Banner — shown whenever a next episode exists (even on first visit) */}
          {episodeNavigation.next && (
            <div className="up-next-banner">
              <div className="up-next-info">
                <h4>
                  {episodeNavigation.next.isNextSeason
                    ? `Up Next • Season ${episodeNavigation.next.season}`
                    : 'Up Next'}
                </h4>
                <h3>
                  {episodeNavigation.next.isNextSeason
                    ? `S${episodeNavigation.next.season} E1 — Season Premiere`
                    : `${episodeNavigation.next.episode}. ${
                        episodeNavigation.next.epObj?.name ||
                        `Episode ${episodeNavigation.next.episode}`
                      }`}
                </h3>
                <p>
                  {episodeNavigation.next.isNextSeason
                    ? `Continue watching Season ${episodeNavigation.next.season}, Episode 1.`
                    : episodeNavigation.next.epObj?.overview
                      ? episodeNavigation.next.epObj.overview.length > 150
                        ? `${episodeNavigation.next.epObj.overview.substring(0, 150)}...`
                        : episodeNavigation.next.epObj.overview
                      : 'No description available.'}
                </p>
              </div>
              <div className="up-next-action">
                <button type="button" className="btn" onClick={handleNextEpisode}>
                  <Play size={16} fill="currentColor" />
                  <span>
                    {episodeNavigation.next.isNextSeason
                      ? `Play S${episodeNavigation.next.season} E1`
                      : `Play E${episodeNavigation.next.episode}`}
                  </span>
                </button>
              </div>
            </div>
          )}

          <div className="tv-controls-header">
            <h3>Episodes</h3>
            <div className="tv-controls-ep-buttons">
              <button
                type="button"
                className="player-tool-pill"
                onClick={handlePrevEpisode}
                disabled={!episodeNavigation.prev}
              >
                <ChevronLeft size={14} />
                <span>Previous</span>
              </button>
              <button
                type="button"
                className="player-tool-pill"
                onClick={handleNextEpisode}
                disabled={!episodeNavigation.next}
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>

          <div className="season-tabs">
            {validSeasons.map((s) => (
              <button
                key={s.season_number}
                type="button"
                className={`season-tab-btn ${s.season_number === season ? 'active' : ''}`}
                onClick={() => selectTvPosition(s.season_number, 1)}
              >
                Season {s.season_number}
              </button>
            ))}
          </div>

          {seasonError ? (
            <div className="row-error-box glass-panel" role="alert">
              <span>Unable to load episodes for Season {season}.</span>
              <button
                type="button"
                className="row-retry-btn"
                onClick={() => setSeasonRetryCount((c) => c + 1)}
              >
                <RotateCcw size={14} />
                <span>Retry</span>
              </button>
            </div>
          ) : seasonLoading && !seasonData ? (
            <div className="loading-spinner" />
          ) : isMobile ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {seasonData?.episodes?.map((ep) => {
                const watched = isEpisodeWatched(ep.episode_number);
                const unaired = Boolean(ep.air_date && isFutureDate(ep.air_date));
                return (
                  <button
                    key={ep.episode_number}
                    type="button"
                    disabled={unaired}
                    className={`episode-card-compact ${
                      ep.episode_number === episode ? 'active' : ''
                    } ${unaired ? 'unaired' : ''}`}
                    onClick={() => selectTvPosition(season, ep.episode_number)}
                  >
                    <div className="episode-compact-thumb">
                      {ep.still_path ? (
                        <img
                          src={`https://image.tmdb.org/t/p/w300${ep.still_path}`}
                          alt={ep.name}
                          loading="lazy"
                        />
                      ) : (
                        <div
                          style={{
                            width: '100%',
                            height: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#555',
                            fontSize: '0.7rem',
                          }}
                        >
                          No Image
                        </div>
                      )}
                      {watched && (
                        <div style={{ position: 'absolute', top: '4px', right: '4px' }}>
                          <CheckCircle2 size={14} color="#10b981" />
                        </div>
                      )}
                    </div>
                    <div className="episode-compact-info">
                      <div className="episode-compact-badge">
                        S{season} E{ep.episode_number}
                        {unaired ? ` • Airs ${ep.air_date}` : ''}
                      </div>
                      <h4>{ep.name || `Episode ${ep.episode_number}`}</h4>
                      {ep.overview && <p>{ep.overview}</p>}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="episodes-grid">
              {seasonData?.episodes?.map((ep) => {
                const watched = isEpisodeWatched(ep.episode_number);
                const unaired = Boolean(ep.air_date && isFutureDate(ep.air_date));
                return (
                  <button
                    key={ep.episode_number}
                    type="button"
                    disabled={unaired}
                    className={`episode-card ${ep.episode_number === episode ? 'active' : ''} ${unaired ? 'unaired' : ''}`}
                    onClick={() => selectTvPosition(season, ep.episode_number)}
                  >
                    <div className="episode-thumbnail">
                      {ep.still_path ? (
                        <img
                          src={`https://image.tmdb.org/t/p/w500${ep.still_path}`}
                          alt={ep.name}
                          loading="lazy"
                        />
                      ) : (
                        <div
                          style={{
                            width: '100%',
                            height: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: '#1a1a1a',
                            color: '#555',
                          }}
                        >
                          No Image
                        </div>
                      )}
                      <div className="episode-number-badge">
                        S{season} E{ep.episode_number}
                      </div>
                      {unaired ? (
                        <div className="episode-unaired-badge">Airs {ep.air_date}</div>
                      ) : watched ? (
                        <div className="episode-watched-badge">
                          <CheckCircle2 size={12} /> Watched
                        </div>
                      ) : null}
                    </div>
                    <div className="episode-info">
                      <h4 className="episode-title">
                        {ep.episode_number}. {ep.name || `Episode ${ep.episode_number}`}
                      </h4>
                      {ep.overview && <p className="episode-overview">{ep.overview}</p>}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {(() => {
        const recs = details?.recommendations?.results || [];
        const sim = details?.similar?.results || [];
        const seen = new Set();
        const combined = [];
        for (const item of [...recs, ...sim]) {
          if (!item?.id || seen.has(item.id)) continue;
          const relDate = item.release_date || item.first_air_date;
          if (relDate && isFutureDate(relDate)) continue;
          seen.add(item.id);
          combined.push(item);
        }
        if (combined.length === 0) return null;
        return (
          <div className="recommendations-section" style={isMobile ? { padding: '0 1rem' } : {}}>
            <h2>More Like This</h2>
            <div className="recommendations-slider">
              {combined.slice(0, 20).map((item) => (
                <MovieCard key={item.id} item={item} type={item.media_type || mediaType} />
              ))}
            </div>
          </div>
        );
      })()}

      {/* Floating Next Episode button on mobile */}
      {isMobile && mediaType === 'tv' && episodeNavigation.next && (
        <button type="button" className="floating-next-btn" onClick={handleNextEpisode}>
          <SkipForward size={16} />{' '}
          {episodeNavigation.next.isNextSeason
            ? `S${episodeNavigation.next.season} E1`
            : 'Next Ep'}
        </button>
      )}

      {/* Official HD Trailer Modal */}
      <TrailerModal
        isOpen={trailerModalOpen}
        onClose={() => setTrailerModalOpen(false)}
        title={details?.title || details?.name}
        videoKey={trailerKey}
      />

      {/* Share & Mobile QR Code Modal */}
      <ShareModal
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        title={details?.title || details?.name}
      />
    </div>
  );
};
export default Player;
