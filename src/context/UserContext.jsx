import { useState, useCallback, useRef, useEffect, useLayoutEffect } from 'react';
import { ensurePersonalProfile, loadUserData, saveUserData } from '../services/storage';
import {
  getStoredOttOnlyMode,
  getStoredWatchRegion,
  setStoredOttOnlyMode,
  setStoredWatchRegion,
  WATCH_REGIONS,
} from '../services/availability';
import { UserContext } from './userContext';

const ACTIVE_PROFILE_KEY = 'activeProfileId';
let fallbackIdCounter = 0;

const generateProfileId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  fallbackIdCounter += 1;
  return `profile-${Date.now()}-${fallbackIdCounter}`;
};

const readStoredActiveProfileId = () => {
  try {
    return localStorage.getItem(ACTIVE_PROFILE_KEY) || null;
  } catch {
    return null;
  }
};

const writeStoredActiveProfileId = (id) => {
  try {
    if (id) {
      localStorage.setItem(ACTIVE_PROFILE_KEY, id);
    } else {
      localStorage.removeItem(ACTIVE_PROFILE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
};

export const UserProvider = ({ children }) => {
  const [state, setState] = useState(() => {
    const loaded = loadUserData();
    const ensured = ensurePersonalProfile(loaded, readStoredActiveProfileId());
    return {
      data: { profiles: ensured.profiles },
      activeProfileId: ensured.activeProfileId,
    };
  });

  const [ottOnly, setOttOnlyState] = useState(() => getStoredOttOnlyMode());

  const { data, activeProfileId } = state;

  useEffect(() => {
    saveUserData(data);
    writeStoredActiveProfileId(activeProfileId);
  }, [data, activeProfileId]);

  const activeProfile =
    data.profiles.find((p) => p.id === activeProfileId) || data.profiles[0] || null;

  const watchRegion =
    activeProfile?.region && WATCH_REGIONS.some((r) => r.code === activeProfile.region)
      ? activeProfile.region
      : getStoredWatchRegion();

  const activeProfileRef = useRef(activeProfile);
  useLayoutEffect(() => {
    activeProfileRef.current = activeProfile;
  }, [activeProfile]);

  const updateState = useCallback((updater) => {
    setState((prev) => {
      const next = updater(prev);
      if (!next || next === prev) return prev;
      const nextProfile =
        next.data.profiles.find((p) => p.id === next.activeProfileId) ||
        next.data.profiles[0] ||
        null;
      activeProfileRef.current = nextProfile;
      saveUserData(next.data);
      writeStoredActiveProfileId(next.activeProfileId);
      return next;
    });
  }, []);

  const setActiveProfileId = useCallback(
    (id) => {
      updateState((prev) => {
        if (!id) {
          const fallbackId = prev.data.profiles[0]?.id || null;
          return { ...prev, activeProfileId: fallbackId };
        }
        const exists = prev.data.profiles.some((p) => p.id === id);
        if (!exists) return prev;
        return { ...prev, activeProfileId: id };
      });
    },
    [updateState]
  );

  const createProfile = useCallback(
    (name, color = '#e50914') => {
      const trimmed = typeof name === 'string' ? name.trim() : '';
      if (!trimmed) return null;
      const newProfile = {
        id: generateProfileId(),
        name: trimmed,
        color: color || '#e50914',
        watchlist: [],
        history: {},
        ratings: {},
      };
      updateState((prev) => {
        if (prev.data.profiles.length >= 5) return prev;
        return {
          ...prev,
          data: { ...prev.data, profiles: [...prev.data.profiles, newProfile] },
        };
      });
      return newProfile;
    },
    [updateState]
  );

  const renameProfile = useCallback(
    (id, newName, newColor) => {
      const trimmed = typeof newName === 'string' ? newName.trim() : '';
      if (!id || !trimmed) return;
      updateState((prev) => ({
        ...prev,
        data: {
          ...prev.data,
          profiles: prev.data.profiles.map((p) =>
            p.id === id
              ? {
                  ...p,
                  name: trimmed,
                  ...(typeof newColor === 'string' && newColor.trim() ? { color: newColor } : {}),
                }
              : p
          ),
        },
      }));
    },
    [updateState]
  );

  const deleteProfile = useCallback(
    (id) => {
      updateState((prev) => {
        const remaining = prev.data.profiles.filter((p) => p.id !== id);
        const preferred = prev.activeProfileId === id ? remaining[0]?.id : prev.activeProfileId;
        const ensured = ensurePersonalProfile({ profiles: remaining }, preferred);
        return {
          data: { profiles: ensured.profiles },
          activeProfileId: ensured.activeProfileId,
        };
      });
    },
    [updateState]
  );

  const toggleWatchlist = useCallback(
    (item) => {
      if (!item?.id) return;
      updateState((prev) => {
        const currentProfile =
          prev.data.profiles.find((p) => p.id === prev.activeProfileId) || prev.data.profiles[0];
        if (!currentProfile) return prev;

        const normalizedItem = { ...item };
        if (!normalizedItem.genre_ids && Array.isArray(normalizedItem.genres)) {
          normalizedItem.genre_ids = normalizedItem.genres.map((g) => g.id).filter(Boolean);
        }
        if (!normalizedItem.media_type) {
          normalizedItem.media_type =
            normalizedItem.first_air_date && !normalizedItem.release_date ? 'tv' : 'movie';
        }

        const isSaved = currentProfile.watchlist.some((w) => w.id === item.id);
        const newWatchlist = isSaved
          ? currentProfile.watchlist.filter((w) => w.id !== item.id)
          : [...currentProfile.watchlist, normalizedItem];

        return {
          ...prev,
          data: {
            ...prev.data,
            profiles: prev.data.profiles.map((p) =>
              p.id === currentProfile.id ? { ...p, watchlist: newWatchlist } : p
            ),
          },
        };
      });
    },
    [updateState]
  );

  const isInWatchlist = useCallback(
    (itemId) => {
      if (!activeProfile) return false;
      return activeProfile.watchlist.some((w) => w.id === itemId);
    },
    [activeProfile]
  );

  const toggleFavorite = useCallback(
    (item) => {
      if (!item?.id) return;
      updateState((prev) => {
        const currentProfile =
          prev.data.profiles.find((p) => p.id === prev.activeProfileId) || prev.data.profiles[0];
        if (!currentProfile) return prev;

        const currentFavs = Array.isArray(currentProfile.favorites) ? currentProfile.favorites : [];
        const isSaved = currentFavs.some((f) => f.id === item.id);

        let newFavorites;
        if (isSaved) {
          newFavorites = currentFavs.filter((f) => f.id !== item.id);
        } else {
          const mediaType =
            item.media_type === 'tv' || item.media_type === 'movie'
              ? item.media_type
              : item.first_air_date && !item.release_date
                ? 'tv'
                : 'movie';
          const genreIds = Array.isArray(item.genre_ids)
            ? item.genre_ids
            : Array.isArray(item.genres)
              ? item.genres.map((g) => g.id).filter(Boolean)
              : [];
          const normalizedFav = {
            id: item.id,
            media_type: mediaType,
            title: item.title || item.name || 'Untitled',
            poster_path: item.poster_path || null,
            backdrop_path: item.backdrop_path || null,
            genre_ids: genreIds,
            ...(item.original_language ? { original_language: item.original_language } : {}),
            vote_average: item.vote_average ?? null,
            ...(item.release_date ? { release_date: item.release_date } : {}),
            ...(item.first_air_date ? { first_air_date: item.first_air_date } : {}),
            addedAt: Date.now(),
          };
          newFavorites = [normalizedFav, ...currentFavs];
        }

        return {
          ...prev,
          data: {
            ...prev.data,
            profiles: prev.data.profiles.map((p) =>
              p.id === currentProfile.id ? { ...p, favorites: newFavorites } : p
            ),
          },
        };
      });
    },
    [updateState]
  );

  const isFavorite = useCallback(
    (itemId) => {
      if (!activeProfile || itemId == null) return false;
      const favs = Array.isArray(activeProfile.favorites) ? activeProfile.favorites : [];
      return favs.some((f) => f.id === itemId);
    },
    [activeProfile]
  );

  const markWatched = useCallback(
    (details, type, season = null, episode = null) => {
      if (!details?.id) return;
      const mediaType = type === 'tv' ? 'tv' : 'movie';
      const normalizedSeason =
        mediaType === 'tv'
          ? Number.isInteger(Number(season)) && Number(season) >= 1
            ? Number(season)
            : 1
          : null;
      const normalizedEpisode =
        mediaType === 'tv'
          ? Number.isInteger(Number(episode)) && Number(episode) >= 1
            ? Number(episode)
            : 1
          : null;

      updateState((prev) => {
        const currentProfile =
          prev.data.profiles.find((p) => p.id === prev.activeProfileId) || prev.data.profiles[0];
        if (!currentProfile) return prev;

        const key = `${details.id}`;
        const current = currentProfile.history?.[key];
        const prevWatched = Array.isArray(current?.watchedEpisodes) ? current.watchedEpisodes : [];
        const epKey =
          mediaType === 'tv' && normalizedSeason != null && normalizedEpisode != null
            ? `${normalizedSeason}-${normalizedEpisode}`
            : null;

        if (
          current &&
          current.season === normalizedSeason &&
          current.episode === normalizedEpisode &&
          (!epKey || prevWatched.includes(epKey)) &&
          Date.now() - (current.timestamp || 0) < 60000
        ) {
          return prev;
        }

        const watchedEpisodes = epKey
          ? prevWatched.includes(epKey)
            ? prevWatched
            : [...prevWatched, epKey]
          : undefined;

        const fallbackDurationSec =
          mediaType === 'tv'
            ? (Number(details.episode_run_time?.[0]) > 0 ? Number(details.episode_run_time[0]) : 42) * 60
            : (Number(details.runtime) > 0 ? Number(details.runtime) : 90) * 60;
        const durationSeconds = current?.durationSeconds || fallbackDurationSec;
        const totalEpisodes =
          Number.isInteger(Number(details.number_of_episodes)) && details.number_of_episodes > 0
            ? Number(details.number_of_episodes)
            : current?.totalEpisodes || null;

        const entry = {
          id: details.id,
          title: details.name || details.title || 'Untitled',
          poster_path: details.poster_path || null,
          backdrop_path: details.backdrop_path || null,
          media_type: mediaType,
          genre_ids: Array.isArray(details.genres)
            ? details.genres.map((g) => g.id).filter(Boolean)
            : Array.isArray(details.genre_ids)
              ? details.genre_ids
              : [],
          original_language: details.original_language || current?.original_language,
          vote_average: details.vote_average ?? null,
          season: normalizedSeason,
          episode: normalizedEpisode,
          ...(watchedEpisodes ? { watchedEpisodes } : {}),
          watchedSeconds: current?.watchedSeconds || 0,
          durationSeconds,
          watchProgress: current?.watchProgress || 0,
          ...(totalEpisodes ? { totalEpisodes } : {}),
          timestamp: Date.now(),
        };

        const newHistory = {
          ...currentProfile.history,
          [key]: entry,
        };

        return {
          ...prev,
          data: {
            ...prev.data,
            profiles: prev.data.profiles.map((p) =>
              p.id === currentProfile.id ? { ...p, history: newHistory } : p
            ),
          },
        };
      });
    },
    [updateState]
  );

  const updateWatchProgress = useCallback(
    (mediaId, { deltaSeconds = 0, currentTime = null, duration = null, totalEpisodes = null } = {}) => {
      if (!mediaId) return;
      updateState((prev) => {
        const currentProfile =
          prev.data.profiles.find((p) => p.id === prev.activeProfileId) || prev.data.profiles[0];
        if (!currentProfile) return prev;

        const key = `${mediaId}`;
        const current = currentProfile.history?.[key];
        if (!current) return prev;

        const prevWatchedSec = Number(current.watchedSeconds) || 0;
        const nextWatchedSec =
          typeof currentTime === 'number' && Number.isFinite(currentTime) && currentTime > 0
            ? Math.max(prevWatchedSec, Math.round(currentTime))
            : prevWatchedSec + Math.max(0, Math.round(deltaSeconds));

        const defaultDur = current.media_type === 'tv' ? 42 * 60 : 90 * 60;
        const effectiveDuration =
          typeof duration === 'number' && Number.isFinite(duration) && duration >= 60
            ? Math.round(duration)
            : current.durationSeconds || defaultDur;

        const effectiveTotalEps = totalEpisodes || current.totalEpisodes || null;
        const watchedEpCount = Array.isArray(current.watchedEpisodes)
          ? current.watchedEpisodes.length
          : 0;
        const seriesEpRatio =
          current.media_type === 'tv' &&
          watchedEpCount >= 2 &&
          effectiveTotalEps &&
          effectiveTotalEps > 0
            ? watchedEpCount / effectiveTotalEps
            : 0;

        const timeRatio = effectiveDuration > 0 ? nextWatchedSec / effectiveDuration : 0;
        const nextProgress = Math.min(
          1,
          Math.max(current.watchProgress || 0, timeRatio, seriesEpRatio)
        );
        const completed =
          current.media_type === 'movie' ? nextProgress >= 0.9 : Boolean(current.completed);

        if (
          nextWatchedSec === prevWatchedSec &&
          nextProgress === (current.watchProgress || 0) &&
          effectiveDuration === current.durationSeconds &&
          completed === Boolean(current.completed)
        ) {
          return prev;
        }

        const updatedEntry = {
          ...current,
          watchedSeconds: nextWatchedSec,
          durationSeconds: effectiveDuration,
          watchProgress: Number(nextProgress.toFixed(4)),
          ...(completed ? { completed: true } : {}),
          ...(effectiveTotalEps ? { totalEpisodes: effectiveTotalEps } : {}),
        };

        return {
          ...prev,
          data: {
            ...prev.data,
            profiles: prev.data.profiles.map((p) =>
              p.id === currentProfile.id
                ? {
                    ...p,
                    history: {
                      ...currentProfile.history,
                      [key]: updatedEntry,
                    },
                  }
                : p
            ),
          },
        };
      });
    },
    [updateState]
  );

  const dismissRecommendation = useCallback(
    (item) => {
      if (!item?.id) return;
      updateState((prev) => {
        const currentProfile =
          prev.data.profiles.find((p) => p.id === prev.activeProfileId) || prev.data.profiles[0];
        if (!currentProfile) return prev;

        const key = `${item.id}`;
        const prevDismissed =
          currentProfile.dismissed && typeof currentProfile.dismissed === 'object'
            ? currentProfile.dismissed
            : {};
        const genreIds = Array.isArray(item.genre_ids)
          ? item.genre_ids
          : Array.isArray(item.genres)
            ? item.genres.map((g) => g.id).filter(Boolean)
            : [];

        const nextDismissed = {
          ...prevDismissed,
          [key]: {
            id: item.id,
            media_type: item.media_type || (item.first_air_date && !item.release_date ? 'tv' : 'movie'),
            genre_ids: genreIds,
            timestamp: Date.now(),
          },
        };

        return {
          ...prev,
          data: {
            ...prev.data,
            profiles: prev.data.profiles.map((p) =>
              p.id === currentProfile.id ? { ...p, dismissed: nextDismissed } : p
            ),
          },
        };
      });
    },
    [updateState]
  );

  const removeFromHistory = useCallback(
    (mediaId) => {
      updateState((prev) => {
        const currentProfile =
          prev.data.profiles.find((p) => p.id === prev.activeProfileId) || prev.data.profiles[0];
        if (!currentProfile) return prev;

        const newHistory = { ...currentProfile.history };
        delete newHistory[`${mediaId}`];

        return {
          ...prev,
          data: {
            ...prev.data,
            profiles: prev.data.profiles.map((p) =>
              p.id === currentProfile.id ? { ...p, history: newHistory } : p
            ),
          },
        };
      });
    },
    [updateState]
  );

  const clearHistory = useCallback(() => {
    updateState((prev) => {
      const currentProfile =
        prev.data.profiles.find((p) => p.id === prev.activeProfileId) || prev.data.profiles[0];
      if (!currentProfile) return prev;

      return {
        ...prev,
        data: {
          ...prev.data,
          profiles: prev.data.profiles.map((p) =>
            p.id === currentProfile.id ? { ...p, history: {} } : p
          ),
        },
      };
    });
  }, [updateState]);

  const getWatchedProgress = useCallback((mediaId) => {
    const profile = activeProfileRef.current;
    if (!profile) return null;
    return profile.history?.[`${mediaId}`] || null;
  }, []);

  const rateTitle = useCallback(
    (item, rating) => {
      if (!item?.id) return;
      const numericRating = Number(rating);

      updateState((prev) => {
        const currentProfile =
          prev.data.profiles.find((p) => p.id === prev.activeProfileId) || prev.data.profiles[0];
        if (!currentProfile) return prev;

        const key = `${item.id}`;
        const newRatings = { ...(currentProfile.ratings || {}) };

        if (!numericRating || Number.isNaN(numericRating) || numericRating < 1 || numericRating > 5) {
          delete newRatings[key];
        } else {
          const mediaType =
            item.media_type === 'tv' || item.media_type === 'movie'
              ? item.media_type
              : item.first_air_date && !item.release_date
                ? 'tv'
                : 'movie';
          const genreIds = Array.isArray(item.genre_ids)
            ? item.genre_ids
            : Array.isArray(item.genres)
              ? item.genres.map((g) => g.id).filter(Boolean)
              : [];
          newRatings[key] = {
            id: item.id,
            media_type: mediaType,
            title: item.title || item.name || 'Untitled',
            poster_path: item.poster_path || null,
            backdrop_path: item.backdrop_path || null,
            genre_ids: genreIds,
            ...(item.original_language ? { original_language: item.original_language } : {}),
            vote_average: item.vote_average ?? null,
            rating: Math.round(numericRating),
            timestamp: Date.now(),
          };
        }

        return {
          ...prev,
          data: {
            ...prev.data,
            profiles: prev.data.profiles.map((p) =>
              p.id === currentProfile.id ? { ...p, ratings: newRatings } : p
            ),
          },
        };
      });
    },
    [updateState]
  );

  const getTitleRating = useCallback(
    (itemId) => {
      if (!activeProfile || itemId == null) return 0;
      const entry = activeProfile.ratings?.[`${itemId}`];
      if (typeof entry === 'number') return entry;
      if (entry && typeof entry.rating === 'number') return entry.rating;
      return 0;
    },
    [activeProfile]
  );

  const importProfiles = useCallback(
    (importedProfiles) => {
      if (!Array.isArray(importedProfiles) || importedProfiles.length === 0) return;
      updateState((prev) => {
        const merged = [...prev.data.profiles];
        const indexById = new Map(merged.map((p, idx) => [p.id, idx]));

        for (const p of importedProfiles) {
          if (!p || !p.id) continue;
          const normalized = {
            ...p,
            watchlist: Array.isArray(p.watchlist) ? p.watchlist : [],
            ...(Array.isArray(p.favorites)
              ? { favorites: p.favorites.filter((f) => f && f.id) }
              : {}),
            history: p.history && typeof p.history === 'object' ? p.history : {},
            ratings: p.ratings && typeof p.ratings === 'object' ? p.ratings : {},
          };
          const existingIdx = indexById.get(normalized.id);
          if (existingIdx !== undefined) {
            merged[existingIdx] = normalized;
          } else {
            indexById.set(normalized.id, merged.length);
            merged.push(normalized);
          }
        }

        const ensured = ensurePersonalProfile({ profiles: merged }, prev.activeProfileId);
        return {
          data: { profiles: ensured.profiles },
          activeProfileId: ensured.activeProfileId,
        };
      });
    },
    [updateState]
  );

  const setWatchRegion = useCallback(
    (regionCode) => {
      if (!WATCH_REGIONS.some((r) => r.code === regionCode)) return;
      setStoredWatchRegion(regionCode);
      updateState((prev) => {
        const currentProfile =
          prev.data.profiles.find((p) => p.id === prev.activeProfileId) || prev.data.profiles[0];
        if (!currentProfile) return prev;
        return {
          ...prev,
          data: {
            ...prev.data,
            profiles: prev.data.profiles.map((p) =>
              p.id === currentProfile.id ? { ...p, region: regionCode } : p
            ),
          },
        };
      });
    },
    [updateState]
  );

  const setOttOnly = useCallback((nextValue) => {
    setOttOnlyState((prev) => {
      const resolved = typeof nextValue === 'function' ? nextValue(prev) : Boolean(nextValue);
      setStoredOttOnlyMode(resolved);
      return resolved;
    });
  }, []);

  return (
    <UserContext.Provider
      value={{
        data,
        activeProfile,
        watchRegion,
        setWatchRegion,
        ottOnly,
        setOttOnly,
        setActiveProfileId,
        createProfile,
        renameProfile,
        deleteProfile,
        toggleWatchlist,
        isInWatchlist,
        toggleFavorite,
        isFavorite,
        markWatched,
        updateWatchProgress,
        dismissRecommendation,
        removeFromHistory,
        clearHistory,
        getWatchedProgress,
        rateTitle,
        getTitleRating,
        importProfiles,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};
