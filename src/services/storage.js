const USER_DATA_KEY = 'movieWatcherData';
const ACTIVE_PROFILE_KEY = 'activeProfileId';
const FAVORITE_CHANNELS_KEY = 'mw_live_favorites';
const DEFAULT_COLORS = ['#e50914', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6'];

const createDefaultPersonalProfile = () => ({
  id: 'default',
  name: 'Personal',
  color: '#e50914',
  watchlist: [],
  history: {},
  ratings: {},
});

const normalizeProfile = (profile, index = 0) => ({
  ...profile,
  id: typeof profile?.id === 'string' && profile.id.trim() ? profile.id : `profile-${index + 1}`,
  name: typeof profile?.name === 'string' && profile.name.trim() ? profile.name.trim() : 'Personal',
  color:
    typeof profile?.color === 'string' && profile.color.trim()
      ? profile.color
      : DEFAULT_COLORS[index % DEFAULT_COLORS.length],
  watchlist: Array.isArray(profile?.watchlist) ? profile.watchlist : [],
  ...(Array.isArray(profile?.favorites)
    ? { favorites: profile.favorites.filter((f) => f && f.id) }
    : {}),
  ...(profile?.dismissed && typeof profile.dismissed === 'object' && !Array.isArray(profile.dismissed)
    ? { dismissed: profile.dismissed }
    : {}),
  history:
    profile?.history && typeof profile.history === 'object' && !Array.isArray(profile.history)
      ? profile.history
      : {},
  ratings:
    profile?.ratings && typeof profile.ratings === 'object' && !Array.isArray(profile.ratings)
      ? profile.ratings
      : {},
});

export const saveUserData = (data) => {
  try {
    localStorage.setItem(USER_DATA_KEY, JSON.stringify({ profiles: data?.profiles || [] }));
  } catch {
    // Ignore storage quota or disabled localStorage errors
  }
};

export const loadUserData = () => {
  try {
    const raw = localStorage.getItem(USER_DATA_KEY);
    if (!raw) return { profiles: [] };
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.profiles)) {
      return { profiles: [] };
    }
    return {
      ...parsed,
      profiles: parsed.profiles
        .filter((p) => p && typeof p === 'object')
        .map((p, index) => normalizeProfile(p, index)),
    };
  } catch {
    return { profiles: [] };
  }
};

export const ensurePersonalProfile = (data, preferredActiveId = undefined) => {
  const rawProfiles = Array.isArray(data?.profiles)
    ? data.profiles.filter((p) => p && typeof p === 'object').map((p, index) => normalizeProfile(p, index))
    : [];

  const profiles = rawProfiles.length > 0 ? rawProfiles : [createDefaultPersonalProfile()];

  let storedActiveId = null;
  try {
    storedActiveId = localStorage.getItem(ACTIVE_PROFILE_KEY);
  } catch {
    storedActiveId = null;
  }

  const candidateActiveId =
    preferredActiveId !== undefined
      ? preferredActiveId
      : data?.activeProfileId || storedActiveId;

  const activeProfileId = profiles.some((p) => p.id === candidateActiveId)
    ? candidateActiveId
    : profiles[0].id;

  return {
    profiles,
    activeProfileId,
  };
};

export const exportUserData = (data) => {
  const payload = JSON.stringify({ profiles: data?.profiles || [] }, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'moviewatcher-profiles.json';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

export const parseImportedUserData = (jsonText) => {
  const parsed = JSON.parse(jsonText);
  if (!parsed || !Array.isArray(parsed.profiles)) {
    throw new Error('Invalid profile backup file');
  }
  return parsed.profiles
    .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
    .map((p, index) => normalizeProfile(p, index));
};

export const loadFavoriteChannels = () => {
  try {
    const raw = localStorage.getItem(FAVORITE_CHANNELS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((id) => typeof id === 'string' && id.trim()))];
  } catch {
    return [];
  }
};

export const saveFavoriteChannels = (ids) => {
  try {
    const clean = Array.isArray(ids)
      ? [...new Set(ids.filter((id) => typeof id === 'string' && id.trim()))]
      : [];
    localStorage.setItem(FAVORITE_CHANNELS_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota or disabled localStorage errors
  }
};
