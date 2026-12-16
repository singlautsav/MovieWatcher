import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Navbar from '../../src/components/Navbar';
import Favorites from '../../src/pages/Favorites';
import Library from '../../src/pages/Library';
import {
  analyzeAvailability,
  clearAvailabilityCache,
  enrichAndFilterWatchable,
  getPastDateISO,
  isFutureDate,
} from '../../src/services/availability';
import {
  clearRecommendationCache,
  generateMoodRecommendations,
  generateRecommendations,
  getUserTasteSummary,
} from '../../src/services/recommendations';
import { clearTMDBCache } from '../../src/services/tmdb';
import { clearProviderProbeCache } from '../../src/services/providers';
import { UserProvider } from '../../src/context/UserContext.jsx';
import Player from '../../src/pages/Player';

const formatOffsetISO = (offsetDays) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

describe('availability service', () => {
  beforeEach(() => {
    clearAvailabilityCache();
    clearTMDBCache();
    vi.restoreAllMocks();
    vi.stubEnv('VITE_TMDB_READ_ACCESS_TOKEN', 'test-token');
  });

  afterEach(() => {
    clearAvailabilityCache();
    clearTMDBCache();
    vi.unstubAllEnvs();
  });

  it('classifies upcoming, theatrical-only (no OTT print), and OTT-released movies accurately', () => {
    const futureDate = formatOffsetISO(15);
    const recentTheatricalDate = getPastDateISO(5);

    const upcomingMovie = {
      id: 9001,
      title: 'Avengers: Doomsday (Upcoming)',
      release_date: futureDate,
    };
    expect(isFutureDate(futureDate)).toBe(true);
    expect(analyzeAvailability(upcomingMovie, 'movie')).toMatchObject({
      status: 'upcoming',
      isWatchableOnOTT: false,
    });

    const theatricalOnlyMovie = {
      id: 9002,
      title: 'Avengers: Doomsday',
      release_date: recentTheatricalDate,
      status: 'Released',
      release_dates: {
        results: [
          {
            iso_3166_1: 'US',
            release_dates: [{ type: 3, release_date: `${recentTheatricalDate}T00:00:00.000Z` }],
          },
        ],
      },
      'watch/providers': { results: {} },
    };
    expect(analyzeAvailability(theatricalOnlyMovie, 'movie')).toMatchObject({
      status: 'theatrical_only',
      isWatchableOnOTT: false,
      label: 'In Theaters Only',
    });

    const ottMovie = {
      id: 9003,
      title: 'Digital Hit',
      release_date: recentTheatricalDate,
      status: 'Released',
      release_dates: {
        results: [
          {
            iso_3166_1: 'US',
            release_dates: [
              { type: 3, release_date: `${recentTheatricalDate}T00:00:00.000Z` },
              { type: 4, release_date: `${recentTheatricalDate}T00:00:00.000Z` },
            ],
          },
        ],
      },
      'watch/providers': {
        results: {
          US: {
            flatrate: [{ provider_id: 8, provider_name: 'Netflix', logo_path: '/nf.png' }],
          },
        },
      },
    };
    const ottResult = analyzeAvailability(ottMovie, 'movie', 'US');
    expect(ottResult).toMatchObject({
      status: 'ott_available',
      isWatchableOnOTT: true,
      label: 'Streaming on OTT',
    });
    expect(ottResult.providers.streaming[0].provider_name).toBe('Netflix');
  });

  it('filters out theatrical-only and upcoming titles in enrichAndFilterWatchable when ottOnly is true', async () => {
    const recentDate = getPastDateISO(4);
    const futureDate = formatOffsetISO(10);

    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/movie/1001')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 1001,
            title: 'Cam Print Only Movie',
            release_date: recentDate,
            status: 'Released',
            release_dates: {
              results: [{ iso_3166_1: 'US', release_dates: [{ type: 3, release_date: recentDate }] }],
            },
            'watch/providers': { results: {} },
          }),
        };
      }
      if (url.includes('/movie/1002')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 1002,
            title: 'Fresh OTT Drop',
            release_date: recentDate,
            status: 'Released',
            release_dates: {
              results: [{ iso_3166_1: 'US', release_dates: [{ type: 4, release_date: recentDate }] }],
            },
            'watch/providers': {
              results: {
                IN: {
                  flatrate: [{ provider_id: 119, provider_name: 'Amazon Prime Video' }],
                },
              },
            },
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ results: [] }) };
    });
    vi.stubGlobal('fetch', fetchMock);

    const input = [
      { id: 1000, title: 'Future Movie', release_date: futureDate },
      { id: 1001, title: 'Cam Print Only Movie', release_date: recentDate },
      { id: 1002, title: 'Fresh OTT Drop', release_date: recentDate },
      { id: 1003, title: 'Classic Movie', release_date: '2010-07-16' },
    ];

    const ottFiltered = await enrichAndFilterWatchable(input, {
      fallbackType: 'movie',
      ottOnly: true,
    });
    expect(ottFiltered.map((m) => m.id)).toEqual([1002, 1003]);
    expect(ottFiltered[0]._ottProviderName).toBe('Amazon Prime Video');

    const annotatedAll = await enrichAndFilterWatchable(input, {
      fallbackType: 'movie',
      ottOnly: false,
    });
    expect(annotatedAll.map((m) => m.id)).toEqual([1000, 1001, 1002, 1003]);
    expect(annotatedAll[0]._availabilityStatus).toBe('upcoming');
    expect(annotatedAll[1]._availabilityStatus).toBe('theatrical_only');
    expect(annotatedAll[2]._availabilityStatus).toBe('ott_available');
  });
});

describe('enhanced recommendation engine', () => {
  beforeEach(() => {
    clearRecommendationCache();
    clearAvailabilityCache();
    clearTMDBCache();
    vi.restoreAllMocks();
    vi.stubEnv('VITE_TMDB_READ_ACCESS_TOKEN', 'test-token');
  });

  afterEach(() => {
    clearRecommendationCache();
    clearAvailabilityCache();
    clearTMDBCache();
    vi.unstubAllEnvs();
  });

  it('uses 5-star and 1-star ratings, excludes theatrical-only titles, and attaches rec reasons', async () => {
    const recentDate = getPastDateISO(3);
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/movie/27205/recommendations')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                id: 157336,
                title: 'Interstellar',
                poster_path: '/int.jpg',
                genre_ids: [878, 18],
                original_language: 'en',
                release_date: '2014-11-05',
                vote_average: 8.4,
                vote_count: 34000,
                popularity: 110,
              },
              {
                id: 99991,
                title: 'Avengers: Doomsday',
                poster_path: '/av.jpg',
                genre_ids: [878, 28],
                original_language: 'en',
                release_date: recentDate,
                vote_average: 8.2,
                vote_count: 800,
                popularity: 500,
              },
            ],
          }),
        };
      }
      if (url.includes('/movie/99991')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 99991,
            title: 'Avengers: Doomsday',
            release_date: recentDate,
            status: 'Released',
            release_dates: {
              results: [{ iso_3166_1: 'US', release_dates: [{ type: 3, release_date: recentDate }] }],
            },
            'watch/providers': { results: {} },
          }),
        };
      }
      if (url.includes('/movie/666/recommendations')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                id: 777,
                title: 'Bad Sequel',
                poster_path: '/bad.jpg',
                genre_ids: [27],
                release_date: '2018-01-01',
                vote_average: 5.8,
                vote_count: 300,
              },
            ],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ results: [] }) };
    });
    vi.stubGlobal('fetch', fetchMock);

    const profile = {
      id: 'cinephile',
      watchlist: [],
      history: {
        27205: {
          id: 27205,
          title: 'Inception',
          media_type: 'movie',
          genre_ids: [878, 28],
          original_language: 'en',
          vote_average: 8.4,
          timestamp: Date.now() - 86400000,
        },
      },
      ratings: {
        27205: {
          id: 27205,
          title: 'Inception',
          media_type: 'movie',
          genre_ids: [878, 28],
          rating: 5,
        },
        666: {
          id: 666,
          title: 'Terrible Horror',
          media_type: 'movie',
          genre_ids: [27],
          rating: 1,
        },
      },
    };

    const recs = await generateRecommendations(profile, { ottOnly: true });
    const movieIds = recs.movies.map((m) => m.id);

    expect(movieIds).toContain(157336);
    expect(movieIds).not.toContain(99991); // Theatrical-only Avengers: Doomsday excluded!

    const interstellar = recs.movies.find((m) => m.id === 157336);
    expect(interstellar._recReason).toBe('Because you loved Inception');
    expect(interstellar._recMatch).toBeGreaterThanOrEqual(72);

    const summary = getUserTasteSummary(profile);
    expect(summary.topGenres).toContain('Sci-Fi');
    expect(summary.lovedCount).toBe(1);
  });

  it('generateMoodRecommendations uses OTT release filters and excludes theatrical-only titles', async () => {
    const recentDate = getPastDateISO(2);
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/discover/movie')) {
        expect(url).toContain('with_release_type=4%7C5');
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                id: 501,
                title: 'Available Sci-Fi',
                poster_path: '/ok.jpg',
                release_date: '2022-05-01',
                vote_average: 8.0,
              },
              {
                id: 502,
                title: 'Theater Only Sci-Fi',
                poster_path: '/no.jpg',
                release_date: recentDate,
                vote_average: 8.5,
              },
            ],
          }),
        };
      }
      if (url.includes('/movie/502')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 502,
            release_date: recentDate,
            status: 'Released',
            release_dates: {
              results: [{ iso_3166_1: 'US', release_dates: [{ type: 3, release_date: recentDate }] }],
            },
            'watch/providers': { results: {} },
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ results: [] }) };
    });
    vi.stubGlobal('fetch', fetchMock);

    const picks = await generateMoodRecommendations('mind_bending', null, {
      mediaType: 'movie',
      ottOnly: true,
    });
    expect(picks.map((p) => p.id)).toEqual([501]);
  });
});

describe('Player OTT availability banner', () => {
  beforeEach(() => {
    localStorage.clear();
    clearTMDBCache();
    clearProviderProbeCache();
    clearAvailabilityCache();
    vi.restoreAllMocks();
    vi.stubEnv('VITE_TMDB_READ_ACCESS_TOKEN', 'test-token');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    localStorage.clear();
  });

  it('displays theatrical-only warning on Player when movie has no OTT or digital print yet', async () => {
    const recentDate = getPastDateISO(3);
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/movie/99991')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 99991,
            title: 'Avengers: Doomsday',
            overview: 'Major theatrical event.',
            release_date: recentDate,
            status: 'Released',
            vote_average: 8.1,
            genres: [{ id: 28, name: 'Action' }],
            videos: { results: [{ site: 'YouTube', type: 'Trailer', key: 'abc123' }] },
            credits: { cast: [], crew: [] },
            recommendations: { results: [] },
            similar: { results: [] },
            release_dates: {
              results: [
                {
                  iso_3166_1: 'US',
                  release_dates: [{ type: 3, release_date: `${recentDate}T00:00:00.000Z` }],
                },
              ],
            },
            'watch/providers': { results: {} },
          }),
        };
      }
      return { type: 'opaque', status: 0 };
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <UserProvider>
        <MemoryRouter initialEntries={['/play/movie/99991']}>
          <Routes>
            <Route path="/play/:type/:id" element={<Player />} />
          </Routes>
        </MemoryRouter>
      </UserProvider>
    );

    expect(await screen.findByRole('heading', { name: 'Avengers: Doomsday' })).toBeInTheDocument();
    expect(await screen.findByText(/In Theaters Only — Not on OTT Yet/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Watch Trailer/i }).length).toBeGreaterThanOrEqual(1);
  });
});

describe('Navbar profile region selector', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('opens profile menu from top bar and updates OTT region on the active profile', () => {
    render(
      <UserProvider>
        <MemoryRouter initialEntries={['/']}>
          <Navbar />
        </MemoryRouter>
      </UserProvider>
    );

    const profileBtns = screen.getAllByLabelText(/Active profile: Personal/i);
    fireEvent.click(profileBtns[0]);

    const regionSelect = screen.getByLabelText('Profile OTT region');
    expect(regionSelect).toHaveValue('ALL');

    fireEvent.change(regionSelect, { target: { value: 'IN' } });
    expect(regionSelect).toHaveValue('IN');

    const stored = JSON.parse(localStorage.getItem('movieWatcherData'));
    expect(stored.profiles[0].region).toBe('IN');
    expect(localStorage.getItem('mw_watch_region')).toBe('IN');
    expect(screen.getByRole('link', { name: /Best Favorites & Taste/i })).toHaveAttribute(
      'href',
      '/favorites'
    );
  });
});

describe('Best Favorites & Rating-driven recommendations', () => {
  beforeEach(() => {
    localStorage.clear();
    clearTMDBCache();
    clearRecommendationCache();
    clearAvailabilityCache();
    clearProviderProbeCache();
    vi.restoreAllMocks();
    vi.stubEnv('VITE_TMDB_READ_ACCESS_TOKEN', 'test-token');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    localStorage.clear();
    clearTMDBCache();
    clearRecommendationCache();
  });

  it('generates recommendations from favorites and ratings even with empty history and watchlist', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/movie/157336') && url.includes('credits')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 157336,
            credits: {
              crew: [{ id: 525, job: 'Director', name: 'Christopher Nolan' }],
              cast: [{ id: 10297, name: 'Matthew McConaughey' }],
            },
            keywords: { keywords: [{ id: 4379, name: 'time travel' }] },
          }),
        };
      }
      if (url.includes('/discover/movie') && url.includes('with_people=525')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                id: 1124,
                title: 'The Prestige',
                poster_path: '/prestige.jpg',
                genre_ids: [18, 9648],
                release_date: '2006-10-20',
                vote_average: 8.2,
                vote_count: 15000,
                popularity: 75,
              },
            ],
          }),
        };
      }
      if (url.includes('/movie/157336/recommendations')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                id: 329865,
                title: 'Arrival',
                poster_path: '/arrival.jpg',
                genre_ids: [18, 878],
                release_date: '2016-11-11',
                vote_average: 7.6,
                vote_count: 17000,
                popularity: 80,
              },
            ],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ results: [] }) };
    });
    vi.stubGlobal('fetch', fetchMock);

    const profile = {
      id: 'fav-user',
      watchlist: [],
      history: {},
      favorites: [
        {
          id: 157336,
          title: 'Interstellar',
          media_type: 'movie',
          genre_ids: [878, 18],
          original_language: 'en',
          vote_average: 8.4,
        },
      ],
      ratings: {
        1396: {
          id: 1396,
          name: 'Breaking Bad',
          media_type: 'tv',
          genre_ids: [18, 80],
          original_language: 'en',
          rating: 5,
        },
      },
    };

    const recs = await generateRecommendations(profile, { ottOnly: true });
    const movieIds = recs.movies.map((m) => m.id);

    expect(movieIds).toContain(329865); // Arrival from favorite seed
    expect(movieIds).toContain(1124); // The Prestige from Nolan director match
    expect(movieIds).not.toContain(157336); // Already favorited

    const summary = getUserTasteSummary(profile);
    expect(summary.favoritesCount).toBe(1);
    expect(summary.lovedCount).toBeGreaterThanOrEqual(1);
  });

  it('Favorites page allows searching, toggling favorites, and rating titles without adding history', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/movie/top_rated')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                id: 550,
                title: 'Fight Club',
                poster_path: '/fc.jpg',
                release_date: '1999-10-15',
                vote_average: 8.4,
              },
            ],
          }),
        };
      }
      if (url.includes('/tv/top_rated')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                id: 1396,
                name: 'Breaking Bad',
                poster_path: '/bb.jpg',
                first_air_date: '2008-01-20',
                vote_average: 8.9,
              },
            ],
          }),
        };
      }
      if (url.includes('/search/multi')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                id: 27205,
                title: 'Inception',
                media_type: 'movie',
                poster_path: '/inc.jpg',
                release_date: '2010-07-16',
                vote_average: 8.4,
              },
            ],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ results: [] }) };
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <UserProvider>
        <MemoryRouter initialEntries={['/favorites']}>
          <Routes>
            <Route path="/favorites" element={<Favorites />} />
          </Routes>
        </MemoryRouter>
      </UserProvider>
    );

    expect(await screen.findByText('Fight Club')).toBeInTheDocument();
    expect(screen.getByText('Breaking Bad')).toBeInTheDocument();

    // Search for Inception
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const searchInput = screen.getByLabelText('Search movies or TV series to add to favorites');
    fireEvent.change(searchInput, { target: { value: 'Inception' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350);
    });

    expect(await screen.findByText('Inception')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add Inception to Favorites' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Rate Inception 5 out of 5 stars' })[0]);

    const stored = JSON.parse(localStorage.getItem('movieWatcherData'));
    const profile = stored.profiles[0];
    expect(profile.favorites.some((f) => f.id === 27205)).toBe(true);
    expect(profile.ratings['27205']).toMatchObject({ id: 27205, rating: 5 });
    expect(Object.keys(profile.history)).toHaveLength(0);
  });

  it('Player toggles Favorite heart and Library edits ratings inline', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/movie/550')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 550,
            title: 'Fight Club',
            release_date: '1999-10-15',
            vote_average: 8.4,
            genres: [{ id: 18, name: 'Drama' }],
            videos: { results: [] },
            credits: { cast: [], crew: [] },
            recommendations: { results: [] },
            similar: { results: [] },
          }),
        };
      }
      return { type: 'opaque', status: 0 };
    });
    vi.stubGlobal('fetch', fetchMock);

    const { unmount } = render(
      <UserProvider>
        <MemoryRouter initialEntries={['/play/movie/550']}>
          <Routes>
            <Route path="/play/:type/:id" element={<Player />} />
          </Routes>
        </MemoryRouter>
      </UserProvider>
    );

    expect(await screen.findByRole('heading', { name: 'Fight Club' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add to Favorites' }));
    fireEvent.click(screen.getByRole('button', { name: 'Rate 4 out of 5 stars' }));

    let stored = JSON.parse(localStorage.getItem('movieWatcherData'));
    expect(stored.profiles[0].favorites.some((f) => f.id === 550)).toBe(true);
    expect(stored.profiles[0].ratings['550'].rating).toBe(4);
    unmount();

    // Render Library and change rating inline from 4 to 5
    render(
      <UserProvider>
        <MemoryRouter initialEntries={['/library']}>
          <Routes>
            <Route path="/library" element={<Library />} />
          </Routes>
        </MemoryRouter>
      </UserProvider>
    );

    expect(screen.getByText('1 Favorites')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Rate Fight Club 5 out of 5 stars' }));
    stored = JSON.parse(localStorage.getItem('movieWatcherData'));
    expect(stored.profiles[0].ratings['550'].rating).toBe(5);
  });

  it('ignores history items below 30% watched unless rated/favorited, and activates once >= 30% is watched', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/movie/550/recommendations')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                id: 680,
                title: 'Pulp Fiction',
                poster_path: '/pf.jpg',
                genre_ids: [53, 80],
                release_date: '1994-10-14',
                vote_average: 8.5,
                vote_count: 25000,
                popularity: 85,
              },
            ],
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ results: [] }) };
    });
    vi.stubGlobal('fetch', fetchMock);

    // Just opened (5% watched) -> must NOT trigger recommendations or taste summary
    const shallowProfile = {
      id: 'shallow',
      watchlist: [],
      favorites: [],
      ratings: {},
      history: {
        550: {
          id: 550,
          title: 'Fight Club',
          media_type: 'movie',
          genre_ids: [18],
          watchProgress: 0.05,
          watchedSeconds: 300,
          durationSeconds: 6000,
          timestamp: Date.now(),
        },
      },
    };

    expect(getUserTasteSummary(shallowProfile).signalCount).toBe(0);
    expect(await generateRecommendations(shallowProfile)).toEqual({ movies: [], tv: [] });
    expect(fetchMock).not.toHaveBeenCalled();

    // Watched >= 30% -> now qualifies and drives recommendations
    const qualifiedProfile = {
      ...shallowProfile,
      history: {
        550: {
          ...shallowProfile.history[550],
          watchProgress: 0.35,
          watchedSeconds: 2100,
        },
      },
    };

    expect(getUserTasteSummary(qualifiedProfile).signalCount).toBe(1);
    const recs = await generateRecommendations(qualifiedProfile);
    expect(recs.movies.map((m) => m.id)).toContain(680);

    // Watchlist alone does NOT drive taste signals, and dismissed items are excluded
    const watchlistOnlyProfile = {
      id: 'wl-only',
      watchlist: [{ id: 155, title: 'The Dark Knight', media_type: 'movie', genre_ids: [28] }],
      favorites: [],
      ratings: {},
      history: {},
    };
    expect(getUserTasteSummary(watchlistOnlyProfile).signalCount).toBe(0);
    expect(await generateRecommendations(watchlistOnlyProfile)).toEqual({ movies: [], tv: [] });

    const dismissedProfile = {
      ...qualifiedProfile,
      dismissed: { 680: { id: 680, media_type: 'movie', genre_ids: [53, 80] } },
    };
    const recsAfterDismiss = await generateRecommendations(dismissedProfile);
    expect(recsAfterDismiss.movies.map((m) => m.id)).not.toContain(680);
  });
});
