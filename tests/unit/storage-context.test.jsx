import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import {
  loadUserData,
  saveUserData,
  ensurePersonalProfile,
  exportUserData,
  parseImportedUserData,
  loadFavoriteChannels,
  saveFavoriteChannels,
} from '../../src/services/storage';
import { UserProvider } from '../../src/context/UserContext.jsx';
import { useUser } from '../../src/context/userContext.js';

const ContextHarness = ({ onContext }) => {
  const ctx = useUser();
  onContext(ctx);
  return (
    <div>
      <span data-testid="active-name">{ctx.activeProfile?.name || 'none'}</span>
      <span data-testid="profile-count">{ctx.data.profiles.length}</span>
    </div>
  );
};

describe('storage service', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('ensurePersonalProfile initializes default Personal profile when empty', () => {
    const ensured = ensurePersonalProfile({ profiles: [] });
    expect(ensured.activeProfileId).toBe('default');
    expect(ensured.profiles).toEqual([
      {
        id: 'default',
        name: 'Personal',
        color: '#e50914',
        watchlist: [],
        history: {},
        ratings: {},
      },
    ]);
  });

  it('normalizes legacy localStorage profiles missing watchlist, history, or ratings', () => {
    localStorage.setItem(
      'movieWatcherData',
      JSON.stringify({
        profiles: [
          { id: 'legacy-1', name: '  Alex  ' },
          null,
          { id: '', name: '', watchlist: 'bad', history: [], ratings: null },
        ],
      })
    );
    localStorage.setItem('activeProfileId', 'legacy-1');

    const loaded = loadUserData();
    expect(loaded.profiles).toHaveLength(2);
    expect(loaded.profiles[0]).toMatchObject({
      id: 'legacy-1',
      name: 'Alex',
      watchlist: [],
      history: {},
      ratings: {},
    });
    expect(loaded.profiles[1]).toMatchObject({
      id: 'profile-2',
      name: 'Personal',
      watchlist: [],
      history: {},
      ratings: {},
    });

    const ensured = ensurePersonalProfile(loaded);
    expect(ensured.activeProfileId).toBe('legacy-1');
  });

  it('exportUserData triggers JSON download and parseImportedUserData validates & normalizes', () => {
    const createObjectURL = vi.fn(() => 'blob:mock-url');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    exportUserData({
      profiles: [{ id: 'p1', name: 'Main', color: '#3b82f6', watchlist: [], history: {}, ratings: {} }],
    });

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');

    const imported = parseImportedUserData(
      JSON.stringify({ profiles: [{ id: 'p2', name: 'Guest' }] })
    );
    expect(imported).toEqual([
      {
        id: 'p2',
        name: 'Guest',
        color: '#e50914',
        watchlist: [],
        history: {},
        ratings: {},
      },
    ]);

    expect(() => parseImportedUserData('{"invalid":true}')).toThrow('Invalid profile backup file');
    expect(() => parseImportedUserData('{bad json')).toThrow();
  });

  it('persists and deduplicates favorite Live TV channel IDs', () => {
    expect(loadFavoriteChannels()).toEqual([]);
    saveFavoriteChannels(['ndtv.in', 'ndtv.in', ' ', 'aajtak.in']);
    expect(loadFavoriteChannels()).toEqual(['ndtv.in', 'aajtak.in']);

    localStorage.setItem('mw_live_favorites', '{corrupt');
    expect(loadFavoriteChannels()).toEqual([]);
  });
});

describe('UserProvider and useUser', () => {
  let latestCtx;

  const mountProvider = () => {
    latestCtx = null;
    return render(
      <UserProvider>
        <ContextHarness
          onContext={(ctx) => {
            latestCtx = ctx;
          }}
        />
      </UserProvider>
    );
  };

  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('auto-initializes default Personal profile on first run', () => {
    mountProvider();
    expect(screen.getByTestId('active-name')).toHaveTextContent('Personal');
    expect(screen.getByTestId('profile-count')).toHaveTextContent('1');
    expect(latestCtx.activeProfile.id).toBe('default');

    const persisted = loadUserData();
    expect(persisted.profiles).toHaveLength(1);
    expect(localStorage.getItem('activeProfileId')).toBe('default');
  });

  it('manages watchlist toggling and normalizes genres and media_type', () => {
    mountProvider();

    act(() => {
      latestCtx.toggleWatchlist({
        id: 1399,
        name: 'Game of Thrones',
        first_air_date: '2011-04-17',
        genres: [{ id: 10765 }, { id: 18 }],
      });
    });

    expect(latestCtx.isInWatchlist(1399)).toBe(true);
    expect(latestCtx.activeProfile.watchlist[0]).toMatchObject({
      id: 1399,
      media_type: 'tv',
      genre_ids: [10765, 18],
    });

    act(() => {
      latestCtx.toggleWatchlist({ id: 1399 });
    });
    expect(latestCtx.isInWatchlist(1399)).toBe(false);
    expect(latestCtx.activeProfile.watchlist).toHaveLength(0);
  });

  it('records movie history without S1 E1 and tracks TV watchedEpisodes accurately', () => {
    mountProvider();

    act(() => {
      latestCtx.markWatched(
        { id: 550, title: 'Fight Club', genres: [{ id: 18 }], vote_average: 8.4 },
        'movie'
      );
    });

    const movieProgress = latestCtx.getWatchedProgress(550);
    expect(movieProgress).toMatchObject({
      id: 550,
      media_type: 'movie',
      season: null,
      episode: null,
    });
    expect(movieProgress.watchedEpisodes).toBeUndefined();

    act(() => {
      latestCtx.markWatched(
        { id: 1396, name: 'Breaking Bad', genres: [{ id: 18 }], vote_average: 8.9 },
        'tv',
        1,
        1
      );
    });
    act(() => {
      latestCtx.markWatched({ id: 1396, name: 'Breaking Bad' }, 'tv', 1, 2);
    });
    act(() => {
      latestCtx.markWatched({ id: 1396, name: 'Breaking Bad' }, 'tv', 2, 1);
    });

    const tvProgress = latestCtx.getWatchedProgress(1396);
    expect(tvProgress).toMatchObject({
      id: 1396,
      media_type: 'tv',
      season: 2,
      episode: 1,
      watchedEpisodes: ['1-1', '1-2', '2-1'],
    });

    act(() => {
      latestCtx.removeFromHistory(550);
    });
    expect(latestCtx.getWatchedProgress(550)).toBeNull();
    expect(latestCtx.getWatchedProgress(1396)).not.toBeNull();

    act(() => {
      latestCtx.clearHistory();
    });
    expect(latestCtx.activeProfile.history).toEqual({});
  });

  it('stores rich rating metadata, clears rating on 0, and reads legacy numeric ratings', () => {
    saveUserData({
      profiles: [
        {
          id: 'default',
          name: 'Personal',
          color: '#e50914',
          watchlist: [],
          history: {},
          ratings: { 42: 4 },
        },
      ],
    });

    mountProvider();
    expect(latestCtx.getTitleRating(42)).toBe(4);

    act(() => {
      latestCtx.rateTitle(
        { id: 550, title: 'Fight Club', media_type: 'movie', poster_path: '/fc.jpg', vote_average: 8.4 },
        5
      );
    });
    expect(latestCtx.getTitleRating(550)).toBe(5);
    expect(latestCtx.activeProfile.ratings['550']).toMatchObject({
      id: 550,
      media_type: 'movie',
      title: 'Fight Club',
      rating: 5,
    });

    act(() => {
      latestCtx.rateTitle({ id: 550 }, 0);
    });
    expect(latestCtx.getTitleRating(550)).toBe(0);
    expect(latestCtx.activeProfile.ratings['550']).toBeUndefined();
  });

  it('creates up to 5 profiles, renames, switches, deletes safely, and imports backups', () => {
    mountProvider();

    let created;
    act(() => {
      created = latestCtx.createProfile('Cinema', '#3b82f6');
    });
    expect(created).toMatchObject({ name: 'Cinema', color: '#3b82f6' });
    expect(latestCtx.data.profiles).toHaveLength(2);

    act(() => {
      latestCtx.setActiveProfileId(created.id);
    });
    expect(latestCtx.activeProfile.id).toBe(created.id);

    act(() => {
      latestCtx.renameProfile(created.id, 'Cinephile', '#10b981');
    });
    expect(latestCtx.activeProfile).toMatchObject({ name: 'Cinephile', color: '#10b981' });

    // Cap at 5 profiles total
    act(() => {
      latestCtx.createProfile('P3');
      latestCtx.createProfile('P4');
      latestCtx.createProfile('P5');
      latestCtx.createProfile('P6-Overflow');
    });
    expect(latestCtx.data.profiles).toHaveLength(5);

    // Deleting active profile selects another existing profile; deleting all re-initializes Personal
    act(() => {
      latestCtx.deleteProfile(created.id);
    });
    expect(latestCtx.data.profiles).toHaveLength(4);
    expect(latestCtx.activeProfile).not.toBeNull();

    const remainingIds = latestCtx.data.profiles.map((p) => p.id);
    act(() => {
      for (const id of remainingIds) {
        latestCtx.deleteProfile(id);
      }
    });
    expect(latestCtx.data.profiles).toHaveLength(1);
    expect(latestCtx.activeProfile).toMatchObject({ id: 'default', name: 'Personal' });

    act(() => {
      latestCtx.importProfiles([{ id: 'imported-1', name: 'Imported User' }]);
    });
    expect(latestCtx.data.profiles.some((p) => p.id === 'imported-1')).toBe(true);
  });

  it('toggles best favorites cleanly without adding them to history or watchlist', () => {
    mountProvider();

    act(() => {
      latestCtx.toggleFavorite({
        id: 157336,
        title: 'Interstellar',
        release_date: '2014-11-05',
        genres: [{ id: 878 }, { id: 18 }],
        original_language: 'en',
        vote_average: 8.4,
      });
    });

    expect(latestCtx.isFavorite(157336)).toBe(true);
    expect(latestCtx.activeProfile.favorites[0]).toMatchObject({
      id: 157336,
      media_type: 'movie',
      genre_ids: [878, 18],
      original_language: 'en',
    });
    expect(Object.keys(latestCtx.activeProfile.history)).toHaveLength(0);
    expect(latestCtx.activeProfile.watchlist).toHaveLength(0);

    act(() => {
      latestCtx.toggleFavorite({ id: 157336 });
    });
    expect(latestCtx.isFavorite(157336)).toBe(false);
    expect(latestCtx.activeProfile.favorites).toHaveLength(0);
  });

  it('tracks watchProgress via updateWatchProgress and preserves it across markWatched calls', () => {
    mountProvider();

    act(() => {
      latestCtx.markWatched(
        { id: 550, title: 'Fight Club', runtime: 100, genres: [{ id: 18 }] },
        'movie'
      );
    });
    expect(latestCtx.getWatchedProgress(550)).toMatchObject({
      watchedSeconds: 0,
      durationSeconds: 6000,
      watchProgress: 0,
    });

    // Simulate watching 30 minutes (1800 / 6000 = 0.30)
    act(() => {
      latestCtx.updateWatchProgress(550, { deltaSeconds: 1800 });
    });
    expect(latestCtx.getWatchedProgress(550)).toMatchObject({
      watchedSeconds: 1800,
      watchProgress: 0.3,
    });

    // Reopening the title later must preserve accumulated watchProgress
    act(() => {
      latestCtx.markWatched(
        { id: 550, title: 'Fight Club', runtime: 100, genres: [{ id: 18 }] },
        'movie'
      );
    });
    expect(latestCtx.getWatchedProgress(550).watchProgress).toBe(0.3);

    // Reaching >= 90% marks movie completed so Continue Watching can graduate it
    act(() => {
      latestCtx.updateWatchProgress(550, { currentTime: 5500, duration: 6000 });
    });
    expect(latestCtx.getWatchedProgress(550).completed).toBe(true);

    // Dismissing a recommendation stores it cleanly
    act(() => {
      latestCtx.dismissRecommendation({ id: 999, media_type: 'movie', genre_ids: [27] });
    });
    expect(latestCtx.activeProfile.dismissed['999']).toMatchObject({
      id: 999,
      media_type: 'movie',
      genre_ids: [27],
    });
  });
});
