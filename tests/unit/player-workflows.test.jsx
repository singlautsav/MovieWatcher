import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Player from '../../src/pages/Player';
import { UserProvider } from '../../src/context/UserContext.jsx';
import { clearTMDBCache } from '../../src/services/tmdb';
import { clearProviderProbeCache } from '../../src/services/providers';

const LocationProbe = () => {
  const location = useLocation();
  return <div data-testid="location-probe">{`${location.pathname}${location.search}`}</div>;
};

const NavTrigger = ({ to, label }) => {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(to)}>
      {label}
    </button>
  );
};

const renderPlayer = (initialEntry, extraRoutes = null) =>
  render(
    <UserProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <LocationProbe />
        {extraRoutes}
        <Routes>
          <Route path="/play/:type/:id" element={<Player />} />
          <Route path="/" element={<div>Home Page</div>} />
        </Routes>
      </MemoryRouter>
    </UserProvider>
  );

const MOVIE_550 = {
  id: 550,
  title: 'Fight Club',
  overview: 'An insomniac office worker and a devil-may-care soap maker form an underground fight club.',
  release_date: '1999-10-15',
  runtime: 139,
  vote_average: 8.4,
  genres: [{ id: 18, name: 'Drama' }],
  external_ids: { imdb_id: 'tt0137523' },
  videos: { results: [{ site: 'YouTube', type: 'Trailer', key: 'qtRKdVHc-cE' }] },
  credits: { cast: [], crew: [] },
  recommendations: { results: [] },
  similar: { results: [] },
};

const TV_1399 = {
  id: 1399,
  name: 'Game of Thrones',
  overview: 'Nine noble families fight for control over the lands of Westeros.',
  first_air_date: '2011-04-17',
  vote_average: 8.4,
  genres: [{ id: 10765, name: 'Sci-Fi & Fantasy' }],
  seasons: [
    { season_number: 1, episode_count: 2 },
    { season_number: 2, episode_count: 2 },
  ],
  videos: { results: [] },
  credits: { cast: [], crew: [] },
  recommendations: { results: [] },
  similar: { results: [] },
};

const TV_1399_SEASONS = {
  1: {
    episodes: [
      { episode_number: 1, name: 'Winter Is Coming', overview: 'Season 1 Ep 1' },
      { episode_number: 2, name: 'The Kingsroad', overview: 'Season 1 Ep 2' },
    ],
  },
  2: {
    episodes: [
      { episode_number: 1, name: 'The North Remembers', overview: 'Season 2 Ep 1' },
      { episode_number: 2, name: 'The Night Lands', overview: 'Season 2 Ep 2' },
    ],
  },
};

describe('Player workflows', () => {
  beforeEach(() => {
    localStorage.clear();
    clearTMDBCache();
    clearProviderProbeCache();
    vi.restoreAllMocks();
    vi.stubEnv('VITE_TMDB_READ_ACCESS_TOKEN', 'test-token');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    localStorage.clear();
    clearTMDBCache();
    clearProviderProbeCache();
  });

  it('renders movie player without /api/probe, avoids S1 E1, and supports Watchlist + Personal Rating', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/movie/550')) {
        return { ok: true, status: 200, json: async () => MOVIE_550 };
      }
      return { type: 'opaque', status: 0 };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderPlayer('/play/movie/550');

    expect(await screen.findByRole('heading', { name: 'Fight Club' })).toBeInTheDocument();
    await screen.findByText('21 Reachable');
    expect(screen.queryByText(/S1\s*[: ]?\s*E1/i)).not.toBeInTheDocument();

    // Verify zero /api/ calls were made
    const calledUrls = fetchMock.mock.calls.map(([u]) => String(u));
    expect(calledUrls.some((u) => u.includes('/api/'))).toBe(false);

    // Watchlist toggle
    const watchlistBtn = screen.getByRole('button', { name: 'Add to My List' });
    fireEvent.click(watchlistBtn);
    expect(screen.getByRole('button', { name: 'Remove from My List' })).toHaveTextContent('In List');

    // Personal rating 1-5
    fireEvent.click(screen.getByRole('button', { name: 'Rate 4 out of 5 stars' }));

    const stored = JSON.parse(localStorage.getItem('movieWatcherData'));
    const profile = stored.profiles[0];
    expect(profile.history['550']).toMatchObject({
      id: 550,
      media_type: 'movie',
      season: null,
      episode: null,
    });
    expect(profile.watchlist.some((w) => w.id === 550)).toBe(true);
    expect(profile.ratings['550']).toMatchObject({
      id: 550,
      media_type: 'movie',
      rating: 4,
    });
  });

  it('switches servers, filters ad levels, shows Reachable/Available labels, and triggers slow-load helper', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });

    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/movie/550')) {
        return { ok: true, status: 200, json: async () => MOVIE_550 };
      }
      return { type: 'opaque', status: 0 };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderPlayer('/play/movie/550');
    await screen.findByRole('heading', { name: 'Fight Club' });

    const iframe = screen.getByTitle('Video Player');
    expect(iframe.getAttribute('src')).toContain('https://vidlink.pro/movie/550');

    // Slow-load helper appears after 7000ms if iframe onLoad has not fired
    await act(async () => {
      await vi.advanceTimersByTimeAsync(7100);
    });
    expect(screen.getByText(/Player taking a while\? Try Next Server/i)).toBeInTheDocument();

    // Firing onLoad clears slow-load helper
    fireEvent.load(iframe);
    expect(screen.queryByText(/Player taking a while\? Try Next Server/i)).not.toBeInTheDocument();

    // Open server dropdown and verify Reachable / Available (never "Verified")
    const trigger = screen.getByRole('button', { name: /Server selector/i });
    fireEvent.click(trigger);

    const listbox = screen.getByRole('listbox', { name: 'Available stream servers' });
    expect(listbox).toHaveTextContent(/Reachable|Available/);
    expect(document.body.textContent).not.toMatch(/\bVerified\b/i);

    // Filter by "✨ No Ads" hides "Server 11" (ads) while keeping "Server 2" (clean)
    fireEvent.click(screen.getByRole('button', { name: /No Ads/i }));
    expect(screen.queryByText('Server 11')).not.toBeInTheDocument();
    const server2Btn = screen.getByRole('option', { name: /Server 2/i });
    fireEvent.click(server2Btn);

    await waitFor(() => {
      expect(screen.getByTitle('Video Player').getAttribute('src')).toBe(
        'https://hexa.su/watch/movie/550'
      );
    });
    expect(localStorage.getItem('preferredServer')).toBe('Server 2');
  });

  it('supports TV ?s=&e= sync, Prev/Next Episode, season rollover, watchedEpisodes badges, and Up Next banner', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/tv/1399/season/1')) {
        return { ok: true, status: 200, json: async () => TV_1399_SEASONS[1] };
      }
      if (url.includes('/tv/1399/season/2')) {
        return { ok: true, status: 200, json: async () => TV_1399_SEASONS[2] };
      }
      if (url.includes('/tv/1399')) {
        return { ok: true, status: 200, json: async () => TV_1399 };
      }
      return { type: 'opaque', status: 0 };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderPlayer('/play/tv/1399');

    await screen.findByRole('heading', { name: 'Game of Thrones' });
    expect((await screen.findAllByText('Winter Is Coming')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/play/tv/1399?s=1&e=1');

    // Up Next banner visible on first visit
    expect(screen.getByRole('button', { name: 'Play E2' })).toBeInTheDocument();
    expect(screen.getAllByText('2. The Kingsroad').length).toBeGreaterThanOrEqual(1);

    // Next Episode -> S1 E2
    fireEvent.click(screen.getByRole('button', { name: 'Next Episode' }));
    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/play/tv/1399?s=1&e=2');
    });
    expect(await screen.findByText(/Up Next • Season 2/i)).toBeInTheDocument();
    expect((await screen.findAllByText('Watched')).length).toBeGreaterThanOrEqual(1);

    // Next Episode at season finale rolls over to S2 E1
    fireEvent.click(screen.getByRole('button', { name: 'Next Episode' }));
    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/play/tv/1399?s=2&e=1');
    });
    expect((await screen.findAllByText('The North Remembers')).length).toBeGreaterThanOrEqual(1);

    // Prev Episode at S2 E1 rolls back to S1 E2
    fireEvent.click(screen.getByRole('button', { name: 'Previous Episode' }));
    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/play/tv/1399?s=1&e=2');
    });

    const stored = JSON.parse(localStorage.getItem('movieWatcherData'));
    expect(stored.profiles[0].history['1399'].watchedEpisodes).toEqual(
      expect.arrayContaining(['1-1', '1-2', '2-1'])
    );
  });

  it('resets state cleanly on cross-title navigation (/play/tv/100?s=2&e=3 -> /play/tv/200)', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/tv/100/season/')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            episodes: [{ episode_number: 3, name: 'Show 100 Ep 3', overview: 'Ep 3' }],
          }),
        };
      }
      if (url.includes('/tv/100')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 100,
            name: 'First Series',
            seasons: [
              { season_number: 1, episode_count: 3 },
              { season_number: 2, episode_count: 3 },
            ],
            videos: { results: [] },
            credits: { cast: [], crew: [] },
          }),
        };
      }
      if (url.includes('/tv/200/season/1')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            episodes: [{ episode_number: 1, name: 'Second Show Pilot', overview: 'Pilot' }],
          }),
        };
      }
      if (url.includes('/tv/200')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 200,
            name: 'Second Series',
            seasons: [{ season_number: 1, episode_count: 1 }],
            videos: { results: [] },
            credits: { cast: [], crew: [] },
          }),
        };
      }
      return { type: 'opaque', status: 0 };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderPlayer(
      '/play/tv/100?s=2&e=3',
      <NavTrigger to="/play/tv/200" label="Switch to 200" />
    );

    expect(await screen.findByRole('heading', { name: 'First Series' })).toBeInTheDocument();
    expect(screen.getByText('S2 : E3')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Switch to 200' }));

    expect(await screen.findByRole('heading', { name: 'Second Series' })).toBeInTheDocument();
    expect(screen.getByText('S1 : E1')).toBeInTheDocument();
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/play/tv/200?s=1&e=1');
    expect(screen.queryByText('First Series')).not.toBeInTheDocument();
  });

  it('shows error state and Retry button when getDetails fails, and recovers on Retry', async () => {
    let attempts = 0;
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/movie/550')) {
        attempts += 1;
        if (attempts === 1) {
          return { ok: false, status: 500 };
        }
        return { ok: true, status: 200, json: async () => MOVIE_550 };
      }
      return { type: 'opaque', status: 0 };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderPlayer('/play/movie/550');

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load media details');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('heading', { name: 'Fight Club' })).toBeInTheDocument();
  });

  it('cycles servers on Next Server and keyboard "n" even when only 1 server is reachable', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('api.themoviedb.org') && url.includes('/movie/550')) {
        return { ok: true, status: 200, json: async () => MOVIE_550 };
      }
      if (url.includes('vidlink.pro')) {
        return { type: 'opaque', status: 0 };
      }
      throw new TypeError('Failed to fetch');
    });
    vi.stubGlobal('fetch', fetchMock);

    renderPlayer('/play/movie/550');

    await screen.findByRole('heading', { name: 'Fight Club' });
    await screen.findByText('1 Reachable');

    const initialSrc = screen.getByTitle('Video Player').getAttribute('src');
    expect(initialSrc).toContain('https://vidlink.pro/movie/550');

    fireEvent.click(screen.getByRole('button', { name: 'Next Server' }));
    await waitFor(() => {
      expect(screen.getByTitle('Video Player').getAttribute('src')).toBe(
        'https://hexa.su/watch/movie/550'
      );
    });

    fireEvent.keyDown(window, { key: 'n' });
    await waitFor(() => {
      expect(screen.getByTitle('Video Player').getAttribute('src')).toBe(
        'https://vidprime.top/movie/550'
      );
    });
  });

  it('disables Next Episode and hides S2 E1 Up Next while Season 1 is loading, then resolves to S1 E2', async () => {
    let resolveSeason1;
    const season1Promise = new Promise((resolve) => {
      resolveSeason1 = resolve;
    });

    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/tv/1399/season/1')) {
        return season1Promise;
      }
      if (url.includes('/tv/1399')) {
        return { ok: true, status: 200, json: async () => TV_1399 };
      }
      return { type: 'opaque', status: 0 };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderPlayer('/play/tv/1399');

    await screen.findByRole('heading', { name: 'Game of Thrones' });

    const nextEpBtn = screen.getByRole('button', { name: 'Next Episode' });
    expect(nextEpBtn).toBeDisabled();
    expect(screen.queryByText(/S2 E1 — Season Premiere/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Up Next • Season 2/i)).not.toBeInTheDocument();

    await act(async () => {
      resolveSeason1({
        ok: true,
        status: 200,
        json: async () => ({ season_number: 1, ...TV_1399_SEASONS[1] }),
      });
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Next Episode' })).toBeEnabled();
    });
    expect(screen.getByRole('button', { name: 'Play E2' })).toBeInTheDocument();
    expect(screen.queryByText(/Up Next • Season 2/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next Episode' }));
    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/play/tv/1399?s=1&e=2');
    });
  });

  it('preserves seasonData, enabled episode nav, and single details load across ?s=&e= changes with cached details', async () => {
    let detailsCalls = 0;
    let season1Calls = 0;
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('api.themoviedb.org') && url.includes('/tv/1399/season/1')) {
        season1Calls += 1;
        return {
          ok: true,
          status: 200,
          json: async () => ({ season_number: 1, ...TV_1399_SEASONS[1] }),
        };
      }
      if (url.includes('api.themoviedb.org') && url.includes('/tv/1399/season/2')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ season_number: 2, ...TV_1399_SEASONS[2] }),
        };
      }
      if (url.includes('api.themoviedb.org') && url.includes('/tv/1399')) {
        detailsCalls += 1;
        return { ok: true, status: 200, json: async () => TV_1399 };
      }
      return { type: 'opaque', status: 0 };
    });
    vi.stubGlobal('fetch', fetchMock);

    renderPlayer('/play/tv/1399?s=1&e=1');

    await screen.findByRole('heading', { name: 'Game of Thrones' });
    await screen.findByText('21 Reachable');
    expect(await screen.findByText('1. Winter Is Coming')).toBeInTheDocument();
    expect(screen.getAllByText('2. The Kingsroad').length).toBeGreaterThanOrEqual(1);
    expect(detailsCalls).toBe(1);
    expect(season1Calls).toBe(1);

    fireEvent.click(screen.getByRole('button', { name: 'Next Episode' }));
    await waitFor(() => {
      expect(screen.getByTestId('location-probe')).toHaveTextContent('/play/tv/1399?s=1&e=2');
    });

    expect(screen.getByText('S1 : E2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous Episode' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Next Episode' })).toBeEnabled();
    expect(screen.getByText('1. Winter Is Coming')).toBeInTheDocument();
    expect(screen.getByText('2. The Kingsroad')).toBeInTheDocument();
    expect(screen.getByText('21 Reachable')).toBeInTheDocument();
    expect(detailsCalls).toBe(1);
    expect(season1Calls).toBe(1);
  });
});
